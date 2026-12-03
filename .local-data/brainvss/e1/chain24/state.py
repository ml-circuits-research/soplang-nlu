"""Chain 24's exact dev stopping rule and explicitly owned checkpoint retention."""
import datetime
import json
from pathlib import Path
import shlex
import sys

ROOT = Path(__file__).resolve().parent
RUNS = ROOT.parent / 'runs'
STATE = ROOT / 'state.json'
ALLOWED = {f'v10-ka2-k{k}' for k in (6, 7, 8)}


def read_dev(name):
    result = json.loads((RUNS / name / 'result.json').read_text())
    dev = result['dev split (teacher forcing)']
    count = dev['messages with every move right']
    assert count['n'] == 5796
    return dict(run=name, right=count['right'], messages=count['n'],
                percent=100 * count['right'] / count['n'],
                loss=dev['loss']['total'], steps=result['steps'],
                train_seconds=result['train seconds'])


def save(data):
    temporary = STATE.with_suffix('.tmp')
    temporary.write_text(json.dumps(data, indent=2) + '\n')
    temporary.replace(STATE)


action, *args = sys.argv[1:]
if action == 'init':
    if not STATE.exists():
        save(dict(chain=24, snapshot='7190d0c', baseline=read_dev('v10-ka2-k5'),
                  created=[], epochs=[], best=None, last=None, stop_reason=None))
    sys.exit(0)

data = json.loads(STATE.read_text())
assert data['chain'] == 24
if action == 'stopped':
    print('yes' if data['stop_reason'] else 'no')
elif action == 'completed':
    sys.exit(0 if any(row['run'] == args[0] for row in data['epochs']) else 1)
elif action == 'best':
    print(data['best'] or '')
elif action == 'stop':
    data['stop_reason'] = args[0]
    save(data)
    print(args[0], flush=True)
elif action == 'claim':
    name, base, available, *command = args
    assert name in ALLOWED and name not in data['created']
    manifest = dict(chain=24, run=name, records='v10', commit=data['snapshot'],
                    init=base, seed=1, budget='1 epoch of v10',
                    differs='--kind-attn-passes 2 (c6: 1)',
                    available_bytes_before_epoch=int(available),
                    command=shlex.join(command),
                    date=datetime.datetime.now().isoformat(timespec='seconds'))
    with (RUNS / name / 'manifest.json').open('x') as handle:
        json.dump(manifest, handle, indent=2)
        handle.write('\n')
    data['created'].append(name)
    save(data)
elif action == 'finish':
    name, = args
    assert name in data['created'] and name in ALLOWED
    assert not any(row['run'] == name for row in data['epochs'])
    row = read_dev(name)
    previous = data['epochs'][-1] if data['epochs'] else data['baseline']
    row['gain_pp'] = 100 * (row['right'] - previous['right']) / row['messages']
    data['epochs'].append(row)
    data['last'] = name
    data['best'] = max(data['epochs'], key=lambda r: r['right'])['run']
    # Compare exact integers: 0.3 pp == 3/1000 of the same dev denominator.
    if 1000 * (row['right'] - previous['right']) < 3 * row['messages']:
        data['stop_reason'] = f"Dev gain {row['gain_pp']:.6f} pp is below 0.3 pp after {name}"
    elif len(data['epochs']) == 3:
        data['stop_reason'] = 'Completed the three-epoch continuation budget'
    save(data)
    keep = {data['last'], data['best']}
    for owned in data['created']:
        assert owned in ALLOWED
        manifest = json.loads((RUNS / owned / 'manifest.json').read_text())
        assert manifest['chain'] == 24 and manifest['run'] == owned
        checkpoint = RUNS / owned / 'model.pt'
        if owned not in keep and checkpoint.exists():
            checkpoint.unlink()
            print(f'Deleted chain24 checkpoint {checkpoint}', flush=True)
    (ROOT / 'dev-summary.json').write_text(json.dumps(data['epochs'], indent=2) + '\n')
    print(f"{name}: {row['right']}/{row['messages']} = {row['percent']:.4f}%; "
          f"gain {row['gain_pp']:+.4f} pp; best {data['best']}", flush=True)
    if data['stop_reason']:
        print(data['stop_reason'], flush=True)
else:
    raise SystemExit(f'Unknown action: {action}')

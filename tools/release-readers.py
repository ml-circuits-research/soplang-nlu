"""Freeze inference files, excluding training data, logs and intermediate models."""
import hashlib
import json
import os
from pathlib import Path
import zipfile
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'lib'))
from local_paths import LOCAL_DATA

root = Path('models/release')
root.mkdir(exist_ok=True, parents=True)
local = Path(LOCAL_DATA)
versions = {}
archives = []


def pack(name, folder, files):
    path = root / (name + '.zip')
    with zipfile.ZipFile(path.with_suffix('.tmp'), 'w') as archive:
        for filename in sorted(files):
            archive.writestr(zipfile.ZipInfo(filename), (folder / filename).read_bytes(),
                             compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    path.with_suffix('.tmp').replace(path)
    archives.append(path)


for reader, settings in [('rvss', ['reading.json']), ('brainvss', ['first-reading.json', 'first-reading-ens.json'])]:
    model = Path(os.getenv('SOP_NLU_' + reader.upper() + '_MODEL', local / reader / 'model/current')).resolve()
    versions[reader] = model.name
    pack(reader, model, ['model.pt', *settings])

lex = json.loads((local / 'lexicon/manifest.json').read_text())
if lex['uncommittedChanges']:
    raise ValueError('Sync a clean lexicon before freezing')
for name, digest in lex['files'].items():
    if hashlib.sha256((local / 'lexicon' / name).read_bytes()).hexdigest() != digest:
        raise ValueError(name)
versions.update(lexicon=lex['commit'], stations='webmeet-2026-11-27')
pack('shared', local, ['lexicon/' + name for name in [*lex['files'], 'manifest.json', 'GENERATED.md']]
     + [f'goal-rules/{name}/model.json' for name in ('refscore', 'goalscore', 'linkscore')]
     + ['syntactic-segmenter/nounkind/n1/nounkind.pt', 'syntactic-segmenter/timekind/t1/timekind.pt'])
(root / 'versions.json').write_text(json.dumps(versions, indent=2) + '\n')
archives.extend([root / 'versions.json', Path('models/stations') / versions['stations'] / 'model.json'])
(root / 'SHA256SUMS').write_text(''.join(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p}\n' for p in archives))

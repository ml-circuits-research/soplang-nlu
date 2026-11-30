"""brainVSS E1S: the teacher-forced dev table of runs (train.py's evaluation on the dev split, whole), one line per run:
close errors (premature = the label stays, missed = the label closes, and the stay after a close at the same word),
open errors (the label places / the label opens), key errors (word placements), and messages with every move right.
Reads <run>/tf-dev.json if present, else <run>/result.json (it must hold the whole dev split: --tf-dev-only, no limit).
  python tftable.py <run dir> [run dir ...]"""
import json, os, sys


def row(path):
    f = os.path.join(path, 'tf-dev.json')
    if not os.path.exists(f): f = os.path.join(path, 'result.json')
    d = json.load(open(f))['dev split (teacher forcing)']; r = d['records']
    wrong = lambda k: r[k]['n'] - r[k]['right'] if k in r else None
    prem = sum(r[k]['right'] for k in r if k.startswith('premature close'))      # these counters hold the errors themselves
    miss = sum(r[k]['right'] for k in r if k.startswith('missed close'))
    return dict(run=os.path.basename(path.rstrip('/')), msgs=d['messages with every move right']['n'], premature=prem, missed=miss,
                stay_after_close=wrong('CLOSE, gold stay after a close at the word'), open_place=wrong('OPEN, gold none'),
                open_opens=wrong('OPEN, gold opens'), key=wrong('PLACE | all'), every_move=d['messages with every move right']['right'])


def main():
    rows = [row(p) for p in sys.argv[1:]]
    print('| Run | Messages | Close: premature | Close: missed | Stay after a close wrong | Open where the label places | Open wrong where the label opens | Key errors | Messages with every move right |')
    print('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |')
    for x in rows:
        print('| %s | %d | %d | %d | %s | %d | %d | %d | %d (%.2f%%) |' % (x['run'], x['msgs'], x['premature'], x['missed'], x['stay_after_close'],
              x['open_place'], x['open_opens'], x['key'], x['every_move'], 100 * x['every_move'] / max(1, x['msgs'])))


if __name__ == '__main__':
    main()

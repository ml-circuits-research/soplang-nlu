"""Turns the earlier holistic DeepSeek verdicts of the long-label calibration (webmeet-dataset
imported/_work/real-segments-v1/long/calibration/<kind>/0001.deepseek[-high].jsonl) into results/holistic-<kind>-deepseek[-high].json.
  python3 -I scripts/import-holistic.py"""
import json, os
here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
cal = os.path.join(here, '../../../webmeet-dataset/imported/_work/real-segments-v1/long/calibration')
for kind in ('written', 'spacy'):
    for suffix in ('', '-high'):
        f = os.path.join(cal, kind, f'0001.deepseek{suffix}.jsonl')
        res = {}
        for l in open(f):
            v = json.loads(l)
            res[v['n']] = {'flags': [] if v['grade'] in ('L8', 'L9', 'L10') else [{'item': 'verdict', 'why': v['grade'] + ' ' + v.get('note', '')}], 'missing': 0, 'asked': 1}
        json.dump(res, open(os.path.join(here, 'results', f'holistic-{kind}-deepseek{suffix}.json'), 'w'), indent=1)

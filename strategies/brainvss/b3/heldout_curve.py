"""The honest a19b's curve: per epoch of the held-out chain (heldout.sh; epoch 2 = control-s1), on fresh f: teacher-
forced decisions right, rVSS-alone exact and the two-reading rule by area (two-readings.mjs), and a19b (which saw the
fresh-f texts) for reference.
  python heldout_curve.py
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import json, os
B = LOCAL_DATA + '/brainvss/b3/'
rows = [('a19b (saw fresh f)', 'a19b', None)] + [('epoch 2 (control-s1)', 'control-s1', 'control-s1')] + [('epoch %d' % k, 'heldout-e%d' % k, 'heldout-e%d' % k) for k in range(3, 13)]
print('| Model | TF decisions right | open 8+ | close 2-3 | area | rVSS exact | label among the readings | single readings wrong | mean readings |')
print('| --- | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: |')
for name, run, dec in rows:
    bd = None
    for f in ('by-decision.json', 'by-decision-d19nf-fresh-f.json'):
        p = B + 'runs/%s/%s' % (run, f)
        if os.path.exists(p): bd = json.load(open(p))
    tr = (json.load(open(B + 'decode/%s-two-readings.json' % dec)) if dec and os.path.exists(B + 'decode/%s-two-readings.json' % dec) else
          json.load(open(B + 'decode/a19b-two-readings.json')) if dec is None and os.path.exists(B + 'decode/a19b-two-readings.json') else None)
    if bd is None and tr is None: continue
    tf = (f"{bd['all | all']['acc']:.4f} | {bd['open | 8+']['acc']:.4f} | {bd['close | 2-3']['acc']:.4f}") if bd else '- | - | -'
    for area in ('webmeet', 'general'):
        if tr:
            x = tr[area]
            print(f"| {name} | {tf} | {area} | {x['rVSS exact %']}% | {x['label among the readings %']}% | {x['single readings wrong %']}% | {x['mean readings']} |")
        else:
            print(f"| {name} | {tf} | {area} | - | - | - | - |")

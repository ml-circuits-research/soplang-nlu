"""E7b: one Markdown row per run of its dev measures (challenge / judged top-1, pair ordering, coverage, mass on
accepted histories, the reader's top circuit, top-1 where covered / not).   python table.py <run dir>..."""
import json, sys
for p in sys.argv[1:]:
    d = json.load(open(p + '/result.json'))
    k = 'dev, after training' if 'dev, after training' in d else 'dev, before training'
    v = d[k]; ch = v['challenge (accepted + rejections + variants)']; ju = v['judged (accepted + rejections)']; c = v['beam coverage']
    top = c.get('top circuit accepted (reader top-1; histories of one circuit summed)', c.get('top history accepted (reader top-1)'))
    cu = c['challenge top-1 where covered / not covered']
    print(f"| {p.rstrip('/').split('/')[-1]} | {100*c['coverage, any accepted circuit (hard-key star = S*)']:.1f} | {100*ch['top-1 accepted']:.1f} | {100*ju['top-1 accepted']:.1f} | "
          f"{ch['per-text pair ordering']:.3f} | {c['beam mass on accepted histories']:.3f} | {100*top:.1f} | {100*cu[0]:.1f} / {100*cu[2]:.1f} |")

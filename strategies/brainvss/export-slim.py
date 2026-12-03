"""brainVSS: a model file without its fixed star tables, for reading only.

An E1 model.pt holds W, the word stars of the training vocabulary (70,384 x 1024 complex numbers, 577 MB), and G, the
gap stars (312 x 1024). Both are fixed: made from the text of each word or gap by stars.py `seeded` (model.word_stars,
gap_stars), never learned. The reader (e1/decode.py prepare) makes them again for every message from the message's own
words, so the saved tables are never read when decoding. This script writes a copy of the model without them; their
shapes stay in ck['slim'] and decode.py Reader stands zero views in their place. Everything else (the learned
parameters, the vocabulary list `words`, the args) is kept as it is. Training cannot start from a slim file.

  python export-slim.py <model dir> <out dir>     # writes <out dir>/model.pt and copies manifest.json, result.json and the matching first-reading.json
"""
import json, os, shutil, sys
from pathlib import Path
import torch

src, dst = sys.argv[1], sys.argv[2]
ck = torch.load(os.path.join(src, 'model.pt'), map_location='cpu', weights_only=False)
st = dict(ck['state'])
slim = {k: list(st.pop(k).shape) for k in ('W', 'G') if k in st}
ck = dict(ck, state=st, slim=slim, slimFrom=os.path.abspath(os.path.join(src, 'model.pt')))
os.makedirs(dst, exist_ok=True)
torch.save(ck, os.path.join(dst, 'model.pt'))
for f in ('manifest.json', 'result.json'):
    if os.path.exists(os.path.join(src, f)): shutil.copy(os.path.join(src, f), os.path.join(dst, f))
# A re-export can replace the checkpoint in an existing destination.
selector = Path(src, 'first-reading.json')
manifest = Path(src, 'manifest.json')
if not selector.is_file() and manifest.is_file() and json.loads(manifest.read_text()).get('run') == 'v10-ka-c7':
    selector = Path(__file__).with_name('selectors') / 'v10-ka-c7.json'
target = Path(dst, 'first-reading.json')
if selector.is_file():
    shutil.copyfile(selector, target)
else:
    target.unlink(missing_ok=True)
print(json.dumps({'from': src, 'to': dst, 'dropped': slim, 'MB': round(os.path.getsize(os.path.join(dst, 'model.pt')) / 1e6, 1)}))

// Convert the trusted research checkpoint at build time. The browser reads only
// a vocabulary, configuration and little-endian numeric tensors.
import {execFileSync} from 'node:child_process'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {localData} from '../../../lib/local-paths.mjs'
const dist = new URL('../../dist/', import.meta.url)
mkdirSync(dist, {recursive:true})
const checkpoint = join(process.env.SOP_NLU_BRAINVSS_MODEL || localData('brainvss','model','current'), 'model.pt')
execFileSync(process.env.SOP_NLU_BRAINVSS_PYTHON || 'python3', ['-c', String.raw`
import io, json, os, struct, sys, zipfile
import torch
torch.set_num_threads(1)
ck = torch.load(sys.argv[1], map_location='cpu', weights_only=False)
args = ck['args']
if not (args['stack'] and args['coord'] and args['starread_lin'] and args['kind_attn'] and not args.get('msg_star') and not args.get('dist_stars') and not args.get('pairlin')):
    raise ValueError('Expected a c24-compatible brainVSS checkpoint')
meta = {'args': args, 'words': ck['words'], 'segment': {k:ck['ctx_role'][k] for k in ['cfg','tags','words','gaps','slots','kinds']}, 'tables':{}}
data = io.BytesIO()
for key, tensor in list(ck['state'].items()) + [('seg.'+k,v) for k,v in ck['ctx_role']['state'].items()]:
    t = tensor.float() if not tensor.is_complex() else tensor.to(torch.complex64)
    if key in ['K','K2','KC','QB','A.V','B.V','Lm.V'] or key.endswith('.Q'):
        t = torch.polar(torch.ones_like(t), t)
    if t.is_complex(): t = torch.view_as_real(t)
    t = t.contiguous()
    meta['tables'][key] = [data.tell() // 4, list(t.shape)]
    data.write(t.numpy().astype('<f4',copy=False).tobytes())
header=json.dumps(meta,separators=(',',':')).encode()
header += b' ' * (-len(header) % 4)
info=zipfile.ZipInfo('brainvss.bin')
info.compress_type=zipfile.ZIP_DEFLATED
with zipfile.ZipFile(sys.argv[2],'w') as archive:
    archive.writestr(info, struct.pack('<I',len(header)) + header + data.getvalue())
`, checkpoint, new URL('brainvss.zip', dist).pathname], {stdio:'inherit'})

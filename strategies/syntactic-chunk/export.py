"""export.py: export a syntacticChunker checkpoint (chunker.pt) to one portable binary file for chunker.mjs (Node and browser).
Format (gzip-compressed by default, or raw with --raw):
  4 bytes magic 'SC01', uint32 LE header length, UTF-8 JSON header {arch, cfg, words, gaps, tensors}, 4-byte aligned payload.
  Each tensor entry: {name, shape, dtype ('f32'|'f16'|'i8'), offset, bytes}.
  'i8' stores rows*float32 per-row scales followed by rows*cols signed int8 values (symmetric per-row quantization).
Usage:
  python export.py CKPT OUT [--mode i8|mixed|f16] [--raw]
  CKPT is either a folder holding chunker.pt or the .pt file itself.
  Modes: i8 (all 2D weights int8, 1D/none f32; default), mixed (embeddings int8, encoder/heads f16, 1D f32), f16 (2D f16, 1D f32)."""
import argparse, gzip, json, struct
from pathlib import Path
import numpy as np, torch

EMB = {'body.word.weight', 'body.shape.weight', 'body.grams.weight', 'body.gb.weight', 'body.ga.weight', 'body.pos.weight'}

def pack_tensor(name, tensor, mode):
    arr = tensor.detach().cpu().float().numpy()
    shape = list(arr.shape)
    if arr.ndim < 2 or name == 'none':
        return 'f32', arr.astype('<f4').tobytes(), shape
    use_i8 = mode == 'i8' or (mode == 'mixed' and name in EMB)
    if use_i8:
        rows = arr.reshape(shape[0], -1)
        scale = np.maximum(np.abs(rows).max(axis=1, keepdims=True), 1e-12) / 127.0
        q = np.rint(rows / scale).clip(-127, 127).astype(np.int8)
        return 'i8', scale.astype('<f4').tobytes() + q.tobytes(), shape
    return 'f16', arr.astype('<f2').tobytes(), shape

def export_model(ckpt, out, mode='i8', raw=False):
    path = Path(ckpt)
    if path.is_dir(): path = path / 'chunker.pt'
    ck = torch.load(path, map_location='cpu', weights_only=False)
    assert ck.get('arch') == 'syntactic-chunker', f"unexpected arch: {ck.get('arch')}"
    meta, body = [], bytearray()
    for name, tensor in ck['state'].items():
        dtype, data, shape = pack_tensor(name, tensor, mode)
        if len(body) % 4: body.extend(b'\x00' * (4 - len(body) % 4))
        meta.append({'name': name, 'shape': shape, 'dtype': dtype, 'offset': len(body), 'bytes': len(data)})
        body.extend(data)
    header = json.dumps({
        'arch': 'syntactic-chunker', 'mode': mode, 'cfg': ck['cfg'],
        'words': ck['words'], 'gaps': ck['gaps'], 'tensors': meta
    }, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    pad = (4 - (8 + len(header)) % 4) % 4
    blob = b'SC01' + struct.pack('<I', len(header)) + header + b'\x00' * pad + bytes(body)
    out = Path(out); out.parent.mkdir(parents=True, exist_ok=True)
    final = blob if raw else gzip.compress(blob, compresslevel=9, mtime=0)
    out.write_bytes(final)
    print(json.dumps({'out': str(out), 'mode': mode, 'gzip': not raw, 'raw_mb': round(len(blob) / 1e6, 2), 'file_mb': round(len(final) / 1e6, 2), 'tensors': len(meta)}))

if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('ckpt'); p.add_argument('out')
    p.add_argument('--mode', choices=('i8', 'mixed', 'f16'), default='i8'); p.add_argument('--raw', action='store_true')
    a = p.parse_args(); export_model(a.ckpt, a.out, a.mode, a.raw)

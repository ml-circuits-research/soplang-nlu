"""Check the v11 arrays and look up the examples selected by check-export.mjs."""
import json
import struct
import sys
from pathlib import Path
from zipfile import ZipFile, ZIP_STORED

import numpy as np

out = Path(__file__).resolve().parent
snap = out.parent / 'snap-f634bbd' / 'strategies'
sys.path.insert(0, str(snap / 'rvss/model'))
import core  # Pin the module prep imports by absolute checkout path.
sys.path.insert(0, str(snap / 'brainvss/e1'))
import prep

def read(name):
    return json.loads((out / name).read_text())

def mapped_array(archive, name):
    """Map an uncompressed NPY member in place, including its ZIP64 extra header."""
    info = archive.getinfo(name + '.npy')
    assert info.compress_type == ZIP_STORED
    with open(archive.filename, 'rb') as f:
        f.seek(info.header_offset + 26)
        name_size, extra_size = struct.unpack('<HH', f.read(4))
        f.seek(name_size + extra_size, 1)
        assert np.lib.format.read_magic(f) == (1, 0)
        shape, fortran, dtype = np.lib.format.read_array_header_1_0(f)
        return np.memmap(f, mode='r', dtype=dtype, offset=f.tell(), shape=shape, order='F' if fortran else 'C')

examples = read('check-export.json')['examples']
for split in ['fresh-f', 'dev', 'train']:
    counts = read(split + '.count.json')
    assert counts['lines'] == counts['kept']
    assert counts['no stations'] == counts['replay error'] == 0
    texts = read(split + '.texts.json')
    assert len(texts) == counts['kept']
    with ZipFile(out / (split + '.npz')) as archive:
        assert archive.testzip() is None
        arrays = {Path(name).stem: mapped_array(archive, Path(name).stem) for name in archive.namelist()}
        for field, name in [('records', 'rec'), ('tokens', 'toks'), ('kept', 'msgs'), ('wires', 'wires'),
                            ('rows', 'rows'), ('terms', 'terms'), ('factors', 'fact'), ('evals', 'evals')]:
            assert len(arrays[name]) == counts[field]
        assert arrays['post'].shape == (counts['tokens'], prep.NST)
        assert arrays['msgs'][:, 8].sum() == counts['dev split']
        assert sum(counts['records by kind'].values()) == counts['records']
        print(split, counts['kept'], 'messages,', counts['records'], 'records, CRCs and counts verified')
        if split != 'train':
            continue
        wires, records = arrays['wires'], arrays['rec']
        assert not np.any(wires[:, 7]), 'A wire carries the attachment flag'
        relation_forms = 0
        for start in range(0, len(records), 250_000):
            block = records[start:start + 250_000]
            forms = block[block[:, prep.C_KIND] == prep.K['FORM']]
            relation = forms[:, prep.C_XT] == prep.XT.index('relation')
            assert not np.any(forms[relation, prep.C_LAB]), 'A relation FORM target is ambiguous'
            relation_forms += int(relation.sum())
        assert relation_forms > 0
        print(f'{relation_forms} relation FORM records and {len(wires)} wires checked, zero ambiguity flags')
        gaps, vocab = read('train.gaps.json'), read('train.vocab.json')
        for name, example in examples.items():
            i = example['index']
            assert texts[i] == example['text']
            msg = arrays['msgs'][i]
            start, length = msg[:2]
            tokens = slice(start, start + length)
            assert [vocab[k] for k in arrays['toks'][tokens]] == example['words'] + ['</s>']
            expected = [g[:3] for g in example['gaps']]
            assert [gaps[k] for k in arrays['gb'][tokens]] == expected
            assert [gaps[k] for k in arrays['ga'][tokens]] == expected[1:] + ['']
            records = arrays['rec'][msg[9]:msg[9] + msg[10]]
            place = records[records[:, prep.C_KIND] == prep.K['PLACE']]
            assert (place[:, prep.C_STOK] == np.arange(start, start + length - 1)).all()
            assert [prep.KEYS[k] for k in place[:, prep.C_LAB]] == example['keys']
            print(name, example['source'], repr(texts[i]))

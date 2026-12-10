"""Convert the default goal annotators and their frozen encoder into a browser archive."""
import hashlib
import io
import json
from pathlib import Path
import struct
import sys
import zipfile

import torch


def checkpoint(path):
    return torch.load(path, map_location="cpu", weights_only=False)


def export(trunk_folder, file, head_paths):
    trunk_path = trunk_folder / "tagger.pt"
    trunk = checkpoint(trunk_path) if trunk_path.exists() else checkpoint(trunk_folder / "model.pt")["ctx_role"]
    trunk_hash = hashlib.sha1(b"".join(value.cpu().numpy().tobytes()
                                       for _, value in sorted(trunk["state"].items()))).hexdigest()
    metadata = {
        "segment": {key: trunk[key] for key in ("cfg", "words", "gaps", "tags", "slots", "kinds")},
        "heads": {},
        "tables": {},
    }
    contents = io.BytesIO()

    def add_tensors(prefix, state):
        for key, tensor in state.items():
            tensor = tensor.float().contiguous()
            metadata["tables"][prefix + key] = [contents.tell() // 4, list(tensor.shape)]
            contents.write(tensor.numpy().astype("<f4", copy=False).tobytes())

    add_tensors("seg.", trunk["state"])
    for name, path in head_paths.items():
        head = checkpoint(path)
        if head["trunk_sha"] != trunk_hash:
            raise ValueError(f"{name} head was trained with a different segmenter encoder")
        metadata["heads"][name] = {**head["cfg"], **{key: head[key] for key in ("acts", "persons") if key in head}}
        add_tensors(name + ".", head["state"])
    header = json.dumps(metadata, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    with zipfile.ZipFile(file, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("goal-heads.bin", struct.pack("<I", len(header)) + header + contents.getvalue())


if __name__ == "__main__":
    trunk_folder, out_file = map(Path, sys.argv[1:3])
    heads = {name: Path(value) for name, value in (item.split("=", 1) for item in sys.argv[3:])}
    export(trunk_folder, out_file, heads)

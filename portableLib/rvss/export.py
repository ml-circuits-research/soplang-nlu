"""Export the rVSS checkpoint and atlas permutation for the browser reader."""

import argparse
import io
import json
import struct
import zipfile
from pathlib import Path

import numpy as np
import torch


def export(model_dir, output):
    checkpoint = torch.load(model_dir / "model.pt", map_location="cpu", weights_only=False)
    config = checkpoint["args"]
    if config["model"] != "vsa" or any(config.get(key) for key in ("sit", "rb", "path")):
        raise ValueError("The portable reader requires a VSA checkpoint without route or situation heads")

    reading_path = model_dir / "reading.json"
    reading = json.loads(reading_path.read_text()) if reading_path.exists() else {}
    if reading.get("fit"):
        raise ValueError("The portable reader does not yet support constellation fitness reranking")

    state = {key: tensor.numpy() for key, tensor in checkpoint["state"].items()}
    for key in ("K", "K2", "Pr", "G"):
        if key in state:
            state[key] = np.exp(1j * state[key]).astype(np.complex64)
    state["atlasPermutation"] = np.random.default_rng(7).permutation(1024).astype(np.uint32)

    segment = None
    if config.get("seg"):
        segment_checkpoint = checkpoint["seg_role"]
        segment = {key: segment_checkpoint[key] for key in ("cfg", "tags", "words", "gaps", "slots", "kinds")}
        state.update({f"seg.{key}": value.numpy() for key, value in segment_checkpoint["state"].items()})

    output.mkdir(parents=True, exist_ok=True)
    layout = {}
    binary = io.BytesIO()
    for key, value in state.items():
        is_index = key in ("rho", "atlasPermutation")
        is_complex = np.iscomplexobj(value)
        value = np.asarray(value, dtype="<u4" if is_index else "<c8" if is_complex else "<f4", order="C")
        layout[key] = {
            "offset": binary.tell(),
            "length": value.size * (2 if is_complex else 1),
            "shape": value.shape,
            "index": is_index,
        }
        binary.write(value.tobytes())

    metadata = {
        "format": "rvss-browser-v1",
        "name": model_dir.resolve().name,
        "config": {key: config.get(key, False) for key in ("D", "view", "lex", "hmm", "k2", "seg")},
        "reading": reading,
        "labels": checkpoint["labels"],
        "allowed": checkpoint["allowed"],
        "segment": segment,
        "tensors": layout,
    }
    metadata["config"]["hmm"] = bool(config.get("hmm"))
    header = json.dumps(metadata, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    with zipfile.ZipFile(output / "rvss.zip", "w") as archive:
        entry = zipfile.ZipInfo("rvss.bin")
        entry.compress_type = zipfile.ZIP_DEFLATED
        archive.writestr(entry, struct.pack("<I", len(header)) + header + binary.getvalue())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    export(args.model, args.output)

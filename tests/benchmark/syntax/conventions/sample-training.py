"""Draw a proportional, fixed-seed stratified sample from the training export."""
import argparse
import collections
import json
from pathlib import Path
import random

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("archive", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
size, seed = 4000, 20261203
rng = random.Random(seed)
strata = collections.defaultdict(list)
with args.archive.open("rb") as archive:
    while True:
        offset = archive.tell()
        line = archive.readline()
        if not line:
            break
        row = json.loads(line)
        if row["split"] != "train":
            continue
        parts = Path(row["file"]).parts
        if parts[0] == "nlu":
            raise ValueError("Held-out file in the training archive")
        corpus = "/".join(parts[:2]) if parts[0] == "general" else parts[0]
        strata[corpus].append(offset)
    total = sum(map(len, strata.values()))
    quotas = {k: divmod(size * len(v), total) for k, v in strata.items()}
    counts = {k: q for k, (q, _) in quotas.items()}
    for k in sorted(quotas, key=lambda k: (-quotas[k][1], k))[:size - sum(counts.values())]:
        counts[k] += 1
    sample = [(offset, k) for k in sorted(strata) for offset in rng.sample(strata[k], counts[k])]
    rng.shuffle(sample)
    with (args.output / "sample.jsonl").open("x") as out:
        for index, (offset, corpus) in enumerate(sample):
            archive.seek(offset)
            row = json.loads(archive.readline())
            record = {key: row[key] for key in ("file", "row", "text", "moves")}
            print(json.dumps(dict(index=index, corpus=corpus, **record)), file=out)
stratum_sizes = {k: [len(v), counts[k]] for k, v in strata.items()}
(args.output / "strata.json").write_text(json.dumps(stratum_sizes, indent=2) + "\n")

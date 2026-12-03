"""Check the active syntax training sources and local model manifests for held-out text."""
import csv
import gzip
import json
import sys
from pathlib import Path

part = Path(__file__).resolve().parent
repo = part.parents[1]
targets = {" ".join(json.loads(line)["text"].split()).casefold() for line in (part / "prompts.jsonl").read_text().splitlines()}
csv.field_size_limit(sys.maxsize)


def check(label, texts):
    count = 0
    for text in texts:
        if " ".join(text.split()).casefold() in targets:
            raise ValueError(f"Public evaluation prompt found in {label}")
        count += 1
    if not count:
        raise ValueError(f"No training rows checked for {label}")
    print(f"{label}: {count} rows, 0 overlapping prompts")


def syntax_texts():
    for path in sorted((Path(sys.argv[1]) / "syntactic").rglob("*.csv")):
        with path.open(newline="") as handle:
            for row in csv.DictReader(handle):
                yield row["text"]


def rvss_texts():
    for name in ["a", "b", "c", "p"]:
        path = repo / ".local-data/rvss/at-d20" / name / "distill.jsonl.gz"
        with gzip.open(path, "rt") as handle:
            for line in handle:
                yield json.loads(line)["text"]


check("webmeet-dataset/syntactic", syntax_texts())
check("rVSS d20 training inputs", rvss_texts())
brain = repo / ".local-data/brainvss/e1"
assert (brain / "v10/train.texts.json").is_file()
for path in sorted(brain.rglob("train.texts.json")):
    check("brainVSS " + str(path.relative_to(brain)), json.loads(path.read_text()))

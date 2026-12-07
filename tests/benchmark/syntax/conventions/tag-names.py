"""Locate independently recognized two-word proper names, using the December 2 CPU tagger."""
import csv
import json
import re
import sys
from pathlib import Path

import spacy

dataset, output = map(Path, sys.argv[1:])
spacy.require_cpu()
nlp = spacy.load("en_core_web_lg", exclude=["parser", "lemmatizer", "attribute_ruler"])
if nlp.meta["version"] != "3.8.0":
    raise ValueError("Expected en_core_web_lg 3.8.0")
pair = re.compile(r"\b[A-Z][^\W\d_]+\s+[A-Z][^\W\d_]+\b")
labels = {"PERSON", "GPE", "LOC", "FAC", "ORG", "PRODUCT", "EVENT", "WORK_OF_ART"}

def candidates(split):
    for path in sorted((dataset / FOLDERS[split]).rglob("*.csv")):
        with path.open(newline="") as source:
            for row in csv.DictReader(source):
                if pair.search(row["text"]):
                    yield row["text"]

FOLDERS = {"syntactic": "syntax/train", "nlu": "syntax/eval/nlu"}  # training messages, held-out messages
for split in ["syntactic", "nlu"]:
    with (output / (split + "-names.jsonl")).open("w") as out:
        for doc in nlp.pipe(candidates(split), batch_size=64):
            spans = []
            for entity in doc.ents:
                if (entity.label_ in labels and len(entity) == 2 and pair.fullmatch(entity.text)
                        and all(t.tag_ in {"NNP", "NNPS"} for t in entity)):
                    offset = lambda pos: len(doc.text[:pos].encode("utf-16-le")) // 2
                    spans.append([offset(entity.start_char), offset(entity.end_char), entity.label_])
            if spans:
                print(json.dumps(dict(text=doc.text, spans=spans)), file=out)

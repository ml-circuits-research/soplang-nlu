"""Tag candidate postpositive adjectives independently of the circuits, on CPU.
Usage: python postpositive.py DATASET OUTPUT_DIRECTORY WORDNET_3_DICT  (en_core_web_lg 3.8.0)
Only the phrase containing 'something' needs a dependency reading. The full
message supplies its context. Offsets in the output use JavaScript UTF-16.
"""
import csv
import json
import re
import sys
from pathlib import Path

import spacy

dataset, output, dictionary = map(Path, sys.argv[1:])
output.mkdir(parents=True, exist_ok=True)
def lemmas(part):
    with (dictionary / ("index." + part)).open() as source:
        return {line.split()[0] for line in source if not line.startswith(" ")}


adjectives, adverbs = lemmas("adj"), lemmas("adv")
spacy.require_cpu()
nlp = spacy.load("en_core_web_lg", exclude=["ner", "lemmatizer"])
if nlp.meta["version"] != "3.8.0":
    raise ValueError("The audit uses en_core_web_lg 3.8.0")


def messages(split):
    for path in sorted((dataset / FOLDERS[split]).rglob("*.csv")):
        with path.open(newline="") as source:
            for row in csv.DictReader(source):
                if re.search(r"\bsomething\b", row["text"], re.I):
                    yield row["text"]


FOLDERS = {"syntactic": "syntax/train", "nlu": "syntax/eval/nlu"}  # training messages, held-out messages
for split in ["syntactic", "nlu"]:
    with (output / f"{split}-adjectives.jsonl").open("w") as dest:
        for doc in nlp.pipe(messages(split), batch_size=32):
            offsets, positive = [], []
            for word in doc:
                if word.lower_ != "something" or word.i + 1 == len(doc):
                    continue
                adj = doc[word.i + 1]
                if adj.tag_ in {"JJ", "JJR", "JJS"} and adj.head == word and adj.dep_ == "amod":
                    position = len(doc.text[:word.idx].encode("utf-16-le")) // 2
                    offsets.append(position)
                    if adj.tag_ == "JJ" and adj.lower_ in adjectives and adj.lower_ not in adverbs:
                        positive.append(position)
            if offsets:
                print(json.dumps({"text": doc.text, "offsets": offsets, "positive": positive}), file=dest)

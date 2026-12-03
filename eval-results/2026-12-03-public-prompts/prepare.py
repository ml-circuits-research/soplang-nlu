"""Rebuild the evaluation manifest from local, read-only sop-to-action inputs."""
import hashlib
import json
import sys
from pathlib import Path

source = Path(sys.argv[1])
cache = source / ".cache/official-a2"
fixtures = source / "eval/fixtures"
output = Path(__file__).parent
notes = {
    "What does kinetic energy mean?": "Keep What in the interrogative headed by mean, with kinetic energy as its subject.",
    "Draft an email to Rowan requesting the cabinet with the glass doors.": "Attach with the glass doors to cabinet.",
    "Write a note to Keira requesting the receipt from the repair shop.": "The fixture expects from the repair shop to modify receipt. A predicate attachment is also grammatically plausible.",
    "Write an email to Ellis requesting the parcel in the side locker.": "Attach in the side locker to parcel and retain locker as the location head.",
    "Could you describe the River Of No Return?": "Keep Of No Return inside the name that is the object of describe.",
    "Could you describe the Shark Tank?": "Keep Shark Tank together as one named complement of describe.",
}
qualified = {r["text"] for r in json.loads((fixtures / "qualified-objects/panel.json").read_text())}
assert len(qualified.intersection(notes)) == 3
labels = json.loads((fixtures / "article-identity/gold.json").read_text())["cases"]
titles = set()
for case in labels:
    words = case["label"].split()
    words[1:] = [word[0].upper() + word[1:] for word in words[1:]]
    titles.add("Could you describe " + " ".join(words) + "?")
assert len(titles.intersection(notes)) == 2
rows = []
misses = set()
for pool, size in [("mtbench", 160), ("arc", 100), ("ifeval", 220), ("ifeval-transfer", 321)]:
    diagnostics = json.loads((cache / f"a1-{pool}-diagnostics.json").read_text())["cases"]
    by_digest = {r["promptDigest"]: r for r in diagnostics}
    turns = []
    for record in json.loads((cache / f"{pool}.json").read_text()):
        for turn, text in enumerate(record["turns"], 1):
            key = hashlib.sha256(text.encode()).hexdigest()
            row = dict(key=key, pool=pool, id=record["id"], turn=turn, text=text)
            if key in by_digest:
                d = by_digest[key]
                row["upstream"] = dict(code=d["code"], errorDigest=d["errorDigest"])
                misses.add(key)
            if pool == "arc" and text.startswith("A student rapidly rubs the palms of both hands together."):
                row["attachment"] = "The opening declarative has student as the subject of rubs and palms as its object. The following question has its own clause."
            turns.append(row)
    assert len(turns) == size and by_digest.keys() <= misses
    rows.extend(turns)
for text, note in notes.items():
    key = hashlib.sha256(text.encode()).hexdigest()
    rows.append(dict(key=key, pool="fixtures", text=text, attachment=note))
assert len({r["key"] for r in rows}) == len(rows) == 807
assert len(misses) == 36 and sum("attachment" in r for r in rows) == 7
(output / "prompts.jsonl").write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows))

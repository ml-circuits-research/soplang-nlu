"""Judge newly available distinct readings once, checkpointing completed packets."""
import csv
import json
import os
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

part = Path(__file__).resolve().parent
repo = part.parents[1]
output = Path(os.environ.get("PUBLIC_REPLAY_DIR", part)).resolve()
work = Path(sys.argv[1]).resolve()
work.mkdir(parents=True, exist_ok=True)
for notice in ["ATTRIBUTION.md", "LICENSE-Apache-2.0", "LICENSE-fixtures"]:
    shutil.copyfile(part / notice, work / notice)
packet = work / "pending.csv"
subprocess.run(["node", part / "pack.mjs", packet], check=True)
with packet.open(newline="") as handle:
    pending = list(csv.DictReader(handle))
batches = []
batch = []
size = 0
for row in pending:
    chars = len(row["text"]) + len(row["sop"])
    if batch and (size + chars > 85000 or len(batch) >= 32):
        batches.append(batch)
        batch, size = [], 0
    batch.append(row)
    size += chars
if batch:
    batches.append(batch)


def evaluate(rows):
    csv_path = work / (rows[0]["n"] + ".csv")
    with csv_path.open("w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=["n", "text", "sop"])
        writer.writeheader()
        writer.writerows(rows)
    verdicts = csv_path.with_suffix(".jsonl")
    ids = {int(r["n"]) for r in rows}
    # The official runner resumes its local verdict file. Retry an incomplete packet in smaller batches.
    for batch_size in ["32", "4"]:
        subprocess.run(["node", repo / "tests/benchmark/syntax/codex/judge-batch.mjs", csv_path,
                        "--mode", "verdict", "--model", "gpt-6.2-sol", "--effort", "medium",
                        "--rows", batch_size, "--out", verdicts], check=True)
        saved = [json.loads(line) for line in verdicts.read_text().splitlines()] if verdicts.exists() else []
        results = {v["n"]: v for v in saved if v["n"] in ids}
        if results.keys() == ids:
            return list(results.values())
    raise RuntimeError(f"Incomplete judgments in {csv_path}")


with ThreadPoolExecutor(max_workers=4) as pool:
    for result in pool.map(evaluate, batches):
        with (output / "verdicts.jsonl").open("a") as handle:
            for verdict in result:
                handle.write(json.dumps(verdict, ensure_ascii=False) + "\n")

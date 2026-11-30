#!/usr/bin/env bash
# d20 for rVSS: the CPU preparation (build, moves, export, prep, station posteriors). CPU only, at most 4 workers.
# Usage (from soplang-nlu/):  eval-results/2026-11-30-rvss-d20/prepare.sh [build|parts|export|stations|all]
# Parts (strategies/rvss/data/build-d20.mjs): a, b, c (every non-pick label, split by a hash of the text), p (25% of
# the pick rows), f (the fresh-f texts, split fresh-f: the dev split of the held-out recipe): moves, export and prep.py
# arrays (d20a, d20b, d20c, d20p, d20f). e (brainVSS E1's dev rule, sha1 = 0 mod 100) and q (the other 75% of the
# picks): moves and export only. Each part is at most about the size of d19s, so moves.mjs and prep.py stay near
# d19s's memory. `export` joins the exports of a b c p e q into distill20.jsonl (distill19s.jsonl's format plus
# accepted_by), the file brainVSS E1's prep.py can read.
set -euo pipefail
cd /home/salboaie/work/sopworlds/soplang-nlu
R=.local-data/rvss; M=$R/model; PY=/home/salboaie/nlp-venv/bin/python; E=eval-results/2026-11-30-rvss-d20
export CUDA_VISIBLE_DEVICES=
PARTS="${PARTS:-a b c p f e q}"

build() { node --max-old-space-size=12000 strategies/rvss/data/build-d20.mjs > $E/build-d20.log; }

parts() {
  for x in $PARTS; do
    [ -s $M/d20$x.meta.json ] && { echo "skip $x"; continue; }
    avail=$(df -BG --output=avail / | tail -1 | tr -dc 0-9); [ "$avail" -ge 14 ] || { echo "disk: only ${avail} GB free, stop before part $x"; exit 1; }
    # moves.mjs reads labels and keeps one part in memory (d19s ran it with 28000)
    node --max-old-space-size=24000 strategies/rvss/data/moves.mjs --in $R/at-d20/$x --threads 4 > $R/at-d20/$x/moves.out 2> $R/at-d20/$x/moves.err
    node strategies/rvss/model/export.mjs --in at-d20/$x --name distill20$x --no-labels > $R/at-d20/$x/export.log
    case $x in e|q) echo "$(date +%T) moves and export only: $x" > $M/d20$x.meta.json ;;   # the marker that the part is done
      *) $PY strategies/rvss/model/prep.py $M/distill20$x.jsonl $M/d20$x --workers 4 --view 2 > $M/prep-d20$x.log ;; esac
    gzip -f $M/distill20$x.jsonl          # prep.py reads it plain: gunzip -k before rollin.py or a new prep
  done
}

export_e1() {
  # one file in distill19s.jsonl's format ({text, file, row, split, origin, words, gaps, moves}) plus accepted_by
  # (= origin here) and area "general" for syntactic/general rows (E1 prep.py reads o.area == "general" for its corpus
  # flag; distill19s marked them by origin general), every split train; the fresh-f texts (part f) are not in it
  for x in a b c p e q; do zcat $M/distill20$x.jsonl.gz; done | node -e '
    const rl = require("readline").createInterface({input: process.stdin, crlfDelay: Infinity}); let n = 0
    rl.on("line", l => { if (!l) return; const o = JSON.parse(l); o.accepted_by = o.origin; if (o.file.startsWith("general/")) o.area = "general"; process.stdout.write(JSON.stringify(o) + "\n"); n++ })
    rl.on("close", () => console.error(n + " lines"))' > $M/distill20.jsonl 2> $R/at-d20/export-e1.log
}

stations() {
  # posteriors of the default station model (webmeet-2026-11-27) for the d20 texts that stations.jsonl and
  # stations-fresh-f.jsonl do not hold (by the key train.py looks up: the words joined by U+0001), 4 processes
  unset SOP_STATIONS
  S=$R/at-d20/stations; mkdir -p $S
  node --max-old-space-size=8000 -e '
    const fs = require("fs"), zlib = require("zlib")
    ;(async () => {
      const {wordsOf} = await import(process.cwd() + "/lib/syntax.mjs")
      const have = new Set()
      for (const f of [".local-data/rvss/model/stations.jsonl", ".local-data/rvss/model/stations-fresh-f.jsonl"])
        for (const l of fs.readFileSync(f, "utf8").split("\n")) if (l) have.add(JSON.parse(l).key)
      const outs = [0, 1, 2, 3].map(i => fs.openSync(`.local-data/rvss/at-d20/stations/in-${i}.jsonl`, "w"))
      let n = 0, known = 0
      for (const x of "a b c p f e q".split(" ")) {
        for (const l of zlib.gunzipSync(fs.readFileSync(`.local-data/rvss/at-d20/${x}/distill.jsonl.gz`)).toString().split("\n")) {
          if (!l) continue
          const {text} = JSON.parse(l), key = wordsOf(text).map(w => w.text).join("\u0001")
          if (have.has(key)) { known++; continue }
          have.add(key); fs.writeSync(outs[n++ % 4], JSON.stringify({text}) + "\n")
        }
      }
      console.log(JSON.stringify({toCompute: n, alreadyInStationFiles: known}))
    })()' > $S/select.log
  for i in 0 1 2 3; do node lib/stations.mjs $S/out-$i.jsonl $S/in-$i.jsonl > $S/out-$i.log & done
  wait
  cat $S/out-0.jsonl $S/out-1.jsonl $S/out-2.jsonl $S/out-3.jsonl > $M/stations-d20.jsonl
  rm -f $S/in-*.jsonl $S/out-*.jsonl
}

case "${1:-all}" in
  build) build ;;
  parts) parts ;;
  export) export_e1 ;;
  stations) stations ;;
  all) build; parts; export_e1; stations ;;
esac

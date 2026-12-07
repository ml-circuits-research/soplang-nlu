# brainVSS E1: how runs are made (clean and traceable)

Rules set by the owner and the coordinator on 2026-11-30, after a night in which several agents edited the same code
and some results could not be tied to an exact code version. They apply to every agent that touches
`strategies/brainvss/e1/`.

## One editor at a time

1. Only one agent edits the E1 code (`prep.py`, `model.py`, `train.py`, `decode.py`, `context.py`) at a time. The
   coordinator names it. Other agents read and run, they do not edit.
2. A new stage gets a new agent with a full brief from `../PLAN.md` ("Self-review and re-prioritised plan"). Old
   plans are not continued.
3. Every change is behind a flag with the old default, committed in small commits with only the agent's own hunks.

## Every run is tied to a commit

1. A run starts only from a committed tree: `git status --short strategies/brainvss/e1 strategies/rvss/model` is
   empty.
2. The code of that commit is copied to `$SOP_NLU_LOCAL_DATA/brainvss/e1/snap-<short hash>/` (`git archive <hash>
   strategies/brainvss/e1 strategies/brainvss/b1 strategies/brainvss/stars.py strategies/rvss/model | tar -x -C <snap>`;
   `model.py` imports `stars.py` and B1's code, as `rootcause/v6.sh` does). Training and decoding of the run use the
   snapshot, not the working tree, so later edits cannot change a running or queued job.
3. Each run folder holds `manifest.json`: the commit hash, the full command line with every flag, the records
   version (v4, v5, v6), the model it starts from, the seed, the steps or epochs, and the date.
4. Each result is added as one row to `RUNS.md` (next to this file): run name, base run, what differs from the
   base (one thing), budget, the checks' numbers, the manifest's commit.

## One difference per comparison

1. A comparison is a pair: the base and the base plus exactly one change, same starting model, same records, same
   budget, same seed, same snapshot except for the flag.
2. Results are read on dev (teacher-forced table on dev records, paired decode on dev500). Fresh f is used only for
   the final model of a stage.
3. A paired decode reports messages fixed and broken, not only percentages.

## The checks, in order

| Check | Run when |
| --- | --- |
| Parity test (training records against reading, 0 differences) | after every change to the E1 code |
| Reachability (labels whose moves replay) | after every change to the move set or legality |
| Teacher-forced table on dev records | after every training run |
| Paired decode on dev500 | when the table improves |
| Full dev and fresh f decode, class table against rVSS | the final model of a stage |

## Machine rules

GPU only through `tools/gpu-run.sh`, one job at a time; CPU processes under about 10 GB; kill only exact PIDs you
started; wait on exact PIDs or files; nothing durable in `/tmp`; never push (the coordinator pushes).

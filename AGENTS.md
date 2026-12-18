# Notes for agents

- Schedule model training with the workspace **pworker** GPU scheduler. Follow [our training instructions](docs/tools/pworker.md#training) and the [Ploinky Workers recovery guide](https://github.com/AssistOS-AI/Ploinky-Worker/blob/main/docs/training.md). Plan the job first, check the launcher and its memory budget, submit it once and retain the job ID. Check the running process and checkpoint before retrying. Use only one host GPU lock per step.

- Use [known-failures.md](known-failures.md) as the single active register for reader failures. Check it before a repair. Record reproducible input, reader and version, observed versus expected behavior, evidence and the regression test. Keep failing examples after a fix. Historical notes in docs/history are archival.

- LLM data processes (write, check, judge, repair, store) run as pworker workflow jobs with batched model phases.
  How to use pworker: [Ploinky-Worker docs/workflows.md](https://github.com/AssistOS-AI/Ploinky-Worker/blob/main/docs/workflows.md).
  This project's specifics (home, workflows, virtual models, safety rules): [docs/tools/pworker.md](docs/tools/pworker.md).

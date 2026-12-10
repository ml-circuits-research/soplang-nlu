# Bounded native and portable reader comparison

The [frozen panel](decision-panel.json) contains 12 unique inputs from WebMeet syntax evaluation at revision `6ac7f6fdffff3da40c217e4377e34a77de55a888`. It excludes the prior 128-row sample by exact text and excludes the authored rVSS timing probes. The four lowest salted SHA-256 values in each length band select the cases. The sample was committed before inference. Source inputs remain in the dataset, and only row IDs, lengths and digests are checked in.

## brainVSS

Native and portable both used revision `e1f8dbc6502ec979cf359510644d7ca64500e323` with beam 8, beam branch limit 4, and up to three public readings. The public strategy includes the installed first-reading selector. The raw comparison supplies identical reader tokens, gaps and station posteriors to both workers. It uses the portable bundle with the existing internal worker exported for inspection. This covers whole-text strategy decisions before public reader segmentation.

- Exact ordered public circuits, errors and decision diagnostics matched on **12/12** cases.
- Exact ordered raw move histories, reported scores and retry diagnostics matched on **12/12** cases. The maximum rounded score difference was **0**.
- Both raw workers filled all eight slots on eight inputs. On the other four, both returned the same 1, 2, 1 and 1 distinct histories. The search settings and candidate limits were unchanged.
- The final run completed every request within its 12-second limit. No rows were cut or skipped. A setup attempt that imported the worker source directly failed to resolve the bundled asset adapter. The comparison below is a full replay using the compiled worker.

The native and portable calls alternated serially on the same pinned NVIDIA GB10 CPU core (CPU 17), with a warmup for each reader and mode. Node was v22.23.2 and Python was 3.12.3. Timings exclude model load. The ratios are medians of per-input paired wall times.

| Mode and input length | Cases | Native median | Portable median | Median paired portable / native |
| --- | ---: | ---: | ---: | ---: |
| Public, 1–12 words | 4 | 397 ms | 669 ms | 1.50× |
| Public, 13–20 words | 4 | 1,115 ms | 1,972 ms | 1.74× |
| Public, 21–32 words | 4 | 1,916 ms | 3,164 ms | 1.66× |
| Public, all | 12 | 838 ms | 1,498 ms | 1.65× |
| Raw worker, all | 12 | 911 ms | 1,443 ms | 1.64× |

The measured brainVSS slowdown remains, and the complete disjoint panel covers inputs up to 32 words. See the [earlier longer-input run](RESULTS.md#brainvss-wide-beam) for its separate settings and timeouts.

The brainVSS archive SHA-256 was `b145a57364fbc378f12bbe2861d62e32f1d75d37da9cd402d70fa0d2cfc8352c`. The ordinary bundle was `1e48ff255baec0a21fdecbd462444eb11d51b5bb15d57734e242b8bf4707e859`, its shared asset ZIP was `03379d7e8750c56d9b1135093dd7cbc2c157ab3fc86ab26da2416b9869d2df80`, and the diagnostic bundle was `4b6b42a77f8bf90644e15b8dff7e1176d8d9ba1d7dd4fa842342dfdfe027cc1c`.

## rVSS segment projection

The retained rVSS change registers its segmenter's frozen linear weights with the existing WebAssembly SIMD matrix kernel. Hosts without SIMD keep scalar projection. Segmentation, legal moves, beam width, candidate selection and readback keep their existing rules. A separate candidate-score cache trial was rejected after it took 0.98× the previous portable time across 54 paired messages.

The comparison used the same `e1f8dbc` native and portable baseline, then the patched portable reader, serialized on CPU 18. All variants used the installed rVSS checkpoint and requested three readings. The nine authored probes ran six times and the 12 frozen cases ran five times. Every variant's ordered public circuits matched native in each paired run.

| Timing panel | Paired messages | Native median | Previous portable median | SIMD segment median | Median paired SIMD / previous | Median paired SIMD / native |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Authored lengths | 54 | 78.2 ms | 94.6 ms | 86.1 ms | 0.94× | 1.04× |
| Disjoint cases | 60 | 176.6 ms | 211.4 ms | 176.0 ms | 0.89× | 1.18× |

A separate native-worker check matched all selected nodes, readbacks, forced moves and ordered beam hypotheses on 20 messages, including the 12 frozen cases. The maximum rounded score difference was 0.0001, within the existing threshold. Comparing scalar and SIMD segment channels across the 29 focused and frozen texts changed 3 of 5,685 half-rounded values by at most `1.1920928955078125e-7`. The observed candidate and circuit parity permits that small internal numerical difference. The rebuilt browser bundle matched all 12 native public decisions and readbacks. Its SHA-256 was `63cb972a52cb2a0a0ec4e075d76a3bbb93a2c710d73a007028008d30459195a8`. The rVSS archive SHA-256 was `96372719faaa5947e0b7ceed1b586066ec0d742c577202f0ff4d08f66c46c978`. The paired timing gap varies with the input mix.

## Reproduce

Set `SOP_NLU_LOCAL_DATA` to the workspace's installed model and lexicon directory for the isolated checkout. Build the portable bundle and archives in that checkout, then run from this checkout.

```sh
git worktree add --detach /tmp/sop-wide-beam-host e1f8dbc6502ec979cf359510644d7ca64500e323
npm ci --prefix /tmp/sop-wide-beam-host/portableLib
node /tmp/sop-wide-beam-host/portableLib/build.mjs
taskset -c 17 node portableLib/evaluation/beam-decisions.mjs --host /tmp/sop-wide-beam-host --output /tmp/beam-decisions.json
taskset -c 18 node portableLib/rvss/benchmark.mjs /tmp/sop-wide-beam-host portableLib/dist/rvss.zip 6 --lengths
taskset -c 18 node portableLib/rvss/benchmark.mjs /tmp/sop-wide-beam-host portableLib/dist/rvss.zip 5 --panel
SOP_NLU_RVSS_PARITY_DATASET=../webmeet-dataset taskset -c 18 node --test portableLib/rvss/parity.test.mjs
```

Set the OpenBLAS, MKL and OpenMP thread counts to one for the rVSS measurements. Choose available CPU indices on other hosts. Keep the raw local benchmark outputs outside the repository because they can include circuit content from the source dataset.

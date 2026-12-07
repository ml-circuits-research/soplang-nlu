"""Calibration step 6: writes docs/results/2026-11-28-calibration/README.md from calibration.json and calibration.md.

  python3 tests/benchmark/syntax/calibrate/report.py
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../../lib'))
from local_paths import RUNS  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import json, os, re

here = os.path.dirname(os.path.abspath(__file__))
res = os.path.join(RUNS, '2026-11-28-calibration')
o = json.load(open(os.path.join(res, 'calibration.json')))
cal = open(os.path.join(res, 'calibration.md')).read()
facts = json.load(open(os.path.join(res, 'facts.json')))
pct = lambda x: f"{100 * x:.1f}%"
iv = lambda u: f"{pct(u['share'])} ({pct(u['lo95'])}-{pct(u['hi95'])})"
num = lambda x: f"{x:,.0f}"

def section(title):
    m = re.search(r'^## ' + re.escape(title) + r'.*?\n(.*?)(?=^## |\Z)', cal, re.S | re.M)
    return m.group(1).strip() if m else ''

g = o['groups']; named = o['named']
A = named['A: agree, label = spaCy, score >= 0.9']; B = named['B: A, or agree, other label, score >= 0.99']
C = named['C: B, or disagree, any agreement label, score >= 0.995']; D = named['D: agree, label = spaCy, score >= 0.97']
F = named['F: agree, unlabelled, score >= 0.99']
N = o['population']
decoded_note = ('rVSS decoded the whole population; the cell sizes are exact.' if o['decodedByRvss'] == N else
                f"rVSS had decoded {num(o['decodedByRvss'])} of the {num(N)} messages when these tables were made (a random subset of every score bin x state group); the cell sizes where spaCy and rVSS agree or disagree are estimated from them, and that uncertainty is inside the intervals.")

md = f"""# Calibration of the circuit verifier (2026-11-28)

How sure can we be that a spaCy circuit is right, from the verifier's score and from rVSS writing the same circuit,
so that the webmeet messages no judge has seen can be labelled safely? A stratified sample of {o['judged']:,} spaCy
circuits was judged by Codex (full mode); the share accepted is estimated for the whole population, by score, by
agreement with rVSS and by the state of the message's label. **No label was written into the dataset.**

## Summary

| Question | Answer |
| --- | --- |
| Population | {num(N)} webmeet messages (`syntactic/` outside `general/`): {num(facts['unlabelled'])} without a label, {num(facts['agreement'])} labelled by agreement (no judge) |
| Agreement labels equal to spaCy's circuit | {num(facts['agreementSame'])} of {num(facts['agreement'])}; the other {num(facts['agreementOther'])} were written by other strategies (mostly `spacy-direct+hmm-rules` and `hmm-rules`) |
| spaCy and rVSS agree (same core) | {num(g['agree']['N'])} messages ({pct(g['agree']['N'] / N)}) |
| spaCy circuits right, whole population | {iv(g['all'])} |
| Right when spaCy and rVSS agree / disagree | {iv(g['agree'])} / {iv(g['disagree'])} |
| Unlabelled / agreement label = spaCy / other agreement label | {iv(g['unlabelled'])} / {iv(g['agreement-same'])} / {iv(g['agreement-other'])} |
| Verifier AUC on the judged sample (weighted) | {o['auc']:.3f} |
| Rule for >= 98% | **spaCy and rVSS agree, and either the agreement label already is spaCy's circuit and the score is >= 0.9, or the label is another circuit and the score is >= 0.99** (rule B) |
| What rule B labels without a judge | {num(B['N'])} messages, estimated right {iv(B)}, one-sided 95% lower bound {pct(B['lower5'])} |
| Left for Codex | {num(N - B['N'])}, among them all {num(facts['unlabelled'])} unlabelled messages |
| Rule for >= 99% | no rule reaches 99% with a 95% lower bound; rule D (agree, label = spaCy, score >= 0.97) estimates {iv(D)} on {num(D['N'])} messages |
| Codex | {facts['codexRows']:,} rows sent in {facts['codexCalls']} calls ({facts['codexRowsSpacy']:,} spaCy circuits + {facts['codexRowsRvss']} rVSS circuits, retries included), about {facts['codexMinutes']} minutes of wall time at 4 parallel |

Unlabelled messages never reach 98%: even where spaCy and rVSS agree and the score is >= 0.99 the estimate is
{iv(F)}. They are the messages the earlier rounds left without a label, harder than the rest; they all go to Codex.

## Population and circuits

| Item | What |
| --- | --- |
| Labels | `readLabels(webmeet-dataset/syntax/train)`, dataset at commit `{facts['datasetCommit']}`; messages found by text. Codex pass 3 (dataset `6e49a6a`, published during this run) has since labelled 154 of the unlabelled messages (137 written, 17 judged) |
| spaCy circuit | the newest spaCy writer: commit `3f13f69` (no change to `strategies/spacy` since) on the `en_core_web_trf` 3.8.0 parses made at `0f20f16` (`$SOP_NLU_LOCAL_DATA/rvss/spacy-run-0f20f16/rewritten-3f13f69.jsonl`, and `spacy-run-new-3f13f69/run.jsonl` for the newer messages); every population message has a valid one |
| rVSS circuit | model `vsa2k2hmm-a19b` (`$SOP_NLU_LOCAL_DATA/rvss/model/current`), beam 4 as its `reading.json` says, decoded on the CPU with `strategies/rvss/model/decode.py` (2-3 workers), chunk by chunk (`decode-chunks.sh`), about 2 h 50 min for all; {num(facts['rvssOutputs'].get('valid', 0))} valid circuits, {facts['rvssOutputs'].get('invalid circuit', 0)} invalid, {facts['rvssOutputs'].get('no circuit', 0)} without a circuit |
| Agree | spaCy's and rVSS's circuits have the same core (`normalForm`); a missing or invalid rVSS circuit disagrees |
| Score | the verifier `$SOP_NLU_LOCAL_DATA/verifier/models/final/` (`tests/benchmark/syntax/verifier/score.py`, GPU through `tools/gpu-run.sh`): {num(N)} spaCy circuits, {num(facts['agreementOther'])} agreement labels that differ from spaCy, {facts['rvssScored']:,} rVSS circuits of the sample |
| Verifier training overlap | {num(facts['inTraining'])} population texts have some judged circuit in the verifier's training data (another circuit of the same text); {facts['inTrainingSample']} of them are in the sample |
| Cell sizes | {decoded_note} |

## Sample

| Item | What |
| --- | --- |
| Strata | 11 score bins (edges 0, 0.5, 0.8, 0.9, 0.95, 0.97, 0.98, 0.985, 0.99, 0.995, 0.998, 1) x agree / disagree x state (unlabelled; agreement label = spaCy's circuit; other agreement label): 66 cells |
| Allocation | per bin a share growing towards the top bins (weights 0.8 to 1.4), split inside a bin by the square root of the cell sizes, at least 15 rows per cell |
| Two phases | `order.mjs` gave every message a random rank (sha256 of seed and text); rVSS first decoded the 600 first of every bin x state group (19,800 messages), and a cell's sample is the first rows by rank that fall into it: a simple random sample of the cell |
| Weights | cell size / rows judged in the cell (`calibrate.py`); the plan with the estimated sizes is `strata.json`, the rows `sample.jsonl` |
| Judge | `node tests/benchmark/syntax/codex/judge-batch.mjs <part> --mode full --rows 150` (gpt-6.2-sol, medium effort), 21 parts of 143 rows, 4 at a time; accepted = L8 |
| Verdicts | `parts/*.verdicts.jsonl` (with corrected circuits for rejections, checked by `validateSyntax`); grades: {facts['grades']} |
| No verdict | {o['noVerdict']} rows got no valid verdict after two tries each (a rejection whose correction failed `validateSyntax`); they count as rejected |

## Estimates

A cell's share accepted has the Jeffreys posterior Beta(a + 1/2, n - a + 1/2); a union of cells (a rule) has the share
sum(N_c p_c) / sum(N_c). Estimates are posterior means; intervals come from 20,000 draws (2.5% and 97.5%); the
one-sided lower bound is the 5% quantile. Rules are unions of whole cells, so their thresholds lie on the bin edges.

### Reliability: all spaCy circuits of the population

{section('Reliability: all spaCy circuits of the population')}

### Reliability: spaCy and rVSS agree

{section('Reliability: spaCy and rVSS agree')}

### Reliability: spaCy and rVSS disagree

{section('Reliability: spaCy and rVSS disagree')}

### Reliability: unlabelled messages

{section('Reliability: unlabelled messages')}

### Reliability: agreement-labelled messages

{section('Reliability: agreement-labelled messages')}

### Groups

{section('Groups (all score bins)')}

### Monotone calibration of the score

Isotonic regression (weighted pool-adjacent-violators):

{section('Isotonic calibration')}

Platt (weighted logistic on logit(score), agree and state):

{section('Platt calibration (weighted logistic)')}

The score helps, but most of the information is in agreement and in the state of the label: at the same score a
circuit both writers agree on and that an earlier agreement already chose is right far more often than an unlabelled
one where spaCy and rVSS disagree.

## Rules

{section('Named rules')}

Best rules found by search: one threshold inside one of the groups of the full rule table below, or a separate threshold
(or none) for each of the six agree x state groups, all 12^6 combinations. Criterion `share`: the estimate reaches the
target; `lower5`: the one-sided 95% lower bound does. "agreement-same" = the agreement label is spaCy's circuit,
"agreement-other" = it is another circuit.

{section('Best rules')}

**Recommended: rule B.** Label with spaCy's circuit, without a judge, the messages where spaCy and rVSS write the same
core and either the agreement label already is spaCy's circuit and the verifier scores it >= 0.9, or the agreement
label is another circuit and the score is >= 0.99. Estimated right {iv(B)}, lower bound {pct(B['lower5'])}, on
{num(B['N'])} messages; everything else ({num(N - B['N'])}) goes to Codex. For the second part the label changes
from the other strategies' circuit to spaCy's (which rVSS also wrote). Rule C adds the disagreeing messages with
an agreement label and a score >= 0.995 ({num(C['N'] - B['N'])} more, {iv(C)} overall); it rests on two small cells
chosen for their high estimates, so B is the safer choice. Before writing labels, a fresh check of about 300 random
messages from the rule's set would guard against the optimism of choosing among many rules on the same sample.

Full rule table (one threshold for a group):

{section('Rules: label without a judge when ...')}

## rVSS circuits, for comparison

{section('rVSS circuits, for comparison')}

## Cells

{section('Cells (score bin x agree x state)')}

## Files

| File | What |
| --- | --- |
| `tests/benchmark/syntax/calibrate/population.mjs` | the population, spaCy's circuit, rVSS inputs |
| `order.mjs`, `decode-chunks.sh` | the random order and the chunked rVSS decode (resumable) |
| `join.mjs` | joins circuits and scores into `$SOP_NLU_LOCAL_DATA/calibrate/messages.jsonl` |
| `sample.mjs`, `sample-rvss.mjs` | the stratified sample and the rVSS comparison rows |
| `judge-all.sh` | Codex on all parts, 4 at a time |
| `calibrate.py`, `report.py` | the estimates (`calibration.md`, `calibration.json`) and this page |
| `parts/`, `parts-rvss/` | the judged parts and Codex's verdicts (not published anywhere) |

Reproduce: `node tests/benchmark/syntax/calibrate/population.mjs`; score `$SOP_NLU_LOCAL_DATA/calibrate/score-in-spacy-label.jsonl`
with the verifier; `node order.mjs`; `decode-chunks.sh 3`; `node join.mjs messages`; `node sample.mjs --parts 21`;
`judge-all.sh`; `node sample-rvss.mjs`; `judge-all.sh <parts-rvss>`; `node join.mjs rvss` and score it;
`calibrate.py`; `report.py`.
"""
open(os.path.join(res, 'README.md'), 'w').write(md)
print('README.md written')

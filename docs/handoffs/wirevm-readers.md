[Home](../README.md) › [Formalizers](../formalizers/README.md) › WireVM feedback

# Where does a dialogue lose information?

This page: WireVM feedback for reader maintainers · 15 December 2026 · Kind: Reference

**Priority.** Check the grammatical role of clock markers, then incomplete readings of questions.
Keep relative calendar arithmetic and assignments to service fields in WireVM.

## What the 42% measures

The first archived toolVSS transfer model chose the right method in 3,076 of 3,678 local calls
and got the whole operation right in 1,556 (42.3%). The model trained with spaCy-direct and used rVSS at inference.
The active service and earlier operations were already observed. The test measures exact agreement with a simulator.

Of 2,122 failures, 39 had even one nonempty message without an accepted reading in the observed prefix.
A valid circuit may still have the wrong subject, verb or attachment. This count only bounds complete reading failures.

## What to test in the readers

**“At 6:05 am the returning flight arrives.”**
rVSS makes an imperative clause with `verb="am"`. Keep the time together and preserve “arrives” as the predicate.

**“No, make that 9:30 am on the 4th of March.”**
spaCy-direct makes “9:30” the subject of “am”. Check the time attachment and preserve the correction.

**“From who and for how much?”**
rVSS links an ellipsis to a clause without a verb. Validate both parallel fragments before accepting that edge.

**“From which city to depart from?”**
rVSS returns a missing `from` and a wrong target type. Check repeated markers with a stranded preposition.

**“Is there anything else I can assist you with today?”**
brainVSS reports `no finished reading`. Record why all candidates terminate. Check a valid alternative before returning empty.

Across 68,481 distinct nonempty test messages, 68 had no accepted rVSS circuit and one had no spaCy-direct circuit.
On 2,625 messages with a single free-standing “am” after a clock-like number, spaCy-direct marked it as a
verb or auxiliary on 337, rVSS on one. This diagnostic flags suspicious parses. It cannot tell whether they changed a call.
On the smaller shared panel of 99 such messages, brainVSS flagged none and failed to finish one reading.

Use “I am leaving at 6:05 am.” as a contrast. The three readers currently keep the auxiliary and time distinct here.
Vary positions, hours, punctuation and verbs on fresh data. Count wrong predicates, rejected circuits and regressions on real auxiliaries separately.
Keep the [alignment and ellipsis checks](../schema/rules.md) and enforce the [syntax boundary](../schema/correctness.md).

## Clock correction, 15 December 2026

The built-in spaCy-direct and spaCy beam readers now reparse a verbal clock suffix
with the time as one token. Source characters and offsets are preserved. The rule
excludes “am I” and does not reinterpret “I am”. It requires a valid 12-hour numeral.
The [before and after audit](wirevm-clocks.json) on the same full spaCy-direct population
found **0 of 2,625** flagged predicates after the change, down from 337.
All 567 changed messages contained a numeric “am” expression. No accepted reading became empty.
Other attachments can still be wrong, including “arrives” read as a noun in the first example.
No trained chat result is attributed to this correction.

With the English large pipeline configured, run
`node --test tests/spacy-clock.test.mjs` for both readers.
For the aggregate check, read the same sorted test texts in an empty cache and
run the audit script’s `literal_audit` on that mapping with the 2019 simulation year.

## What belongs in WireVM

* rVSS retained the words in 6,787 of 6,795 date mentions and 6,603 of 6,609 time mentions
  matched by the existing narrow recognizer. The remaining mentions had no reading.
  This checks the presence of words, without proving attachment or covering relative dates.
* In “the 4th of March” the words and the relation can survive while the downstream converter expects month first.
  “This Sunday” needs an explicit reference date. A reader must never guess the service calendar.
* In 1,453 failures at least one logged value was unavailable to its field. Only 222 lacked exclusively dates or times.
  Of 224 missing time arguments, 217 already existed under another role.
  The receiving fields had no learned time unit. This calls for testing transfer with evidence, including wrong transfers.

## Reproduce

Use this checkout at `162d1cf`, rVSS `vsa2k2hmm-d22seg-e1`, brainVSS `v24-ka-c24-slim`
and spaCy-direct with `en_core_web_lg` 3.8.0. Run each sentence through [createReader](../guides/run-a-formalizer.md#read-one-message-from-code).
Inspect the first candidate, `error` and `rejected[].check.findings`.

After [preparing both caches and the sample](https://github.com/ml-circuits-research/sop-wireVM/blob/7623ff9f/experiments/trajectory/replay-readers.md)
in sop-wireVM, keep the sample cache at `$BASE/sample/cache` and run

```bash
source experiments/trajectory/readers.sh
python "$J/reader_audit.py"
```

[Audit and counts](https://github.com/ml-circuits-research/sop-wireVM/blob/7623ff9f/experiments/trajectory/reader-audit.json) · [Method](https://github.com/ml-circuits-research/sop-wireVM/blob/7623ff9f/experiments/trajectory/reader_audit.py).
Examples and measurements use the [Schema-Guided Dialogue test split by Rastogi et al.](https://github.com/ml-circuits-research/sop-llm-dataset/blob/65efa5d2/dataset/toolVSS/DISCOURSE.md)
under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The contrast is an additional control.
Keep inspected test messages out of training.

---

Up: [Formalizers](../formalizers/README.md) · Next: [Run a formalizer](../guides/run-a-formalizer.md)

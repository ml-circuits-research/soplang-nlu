# REAL · 1,600 complete English turns

Seed 2 gives equal weight to the 1,600-turn NLU sample and this 1,600-turn REAL panel in the headline combined figure. REAL preserves the 807 inputs from the earlier public run byte-for-byte. The other 793 inputs come from held-out IDs. No answer, label, moderation score, attachment note or reader output contributed to sampling.

| Source | Turns | Sampling frame | Why it is here |
| --- | ---: | --- | --- |
| MT-Bench | 160 | Both turns of all 80 original records, read independently | Follow-ups and multi-part requests |
| ARC-Challenge | 100 | Frozen subset of the official test split | Questions with lettered answer choices |
| IFEval | 220 + 321 | Frozen public and transfer pools | Constrained instructions, passages, formatting |
| Public fixtures | 6 | Additional unique texts in the 807-case manifest | Attachment and name structure |
| WildChat-1M | 400 | Seeded 10% conversation reserve from two pinned shards | Real first-turn chat requests, including pasted material |
| OpenAssistant oasst2 | 193 | Official validation, English reviewed prompter turns | Human requests and follow-ups |
| GSM8K main | 200 | Official test split, question only | Multi-sentence narratives and questions |

Within each new source, two thirds of the quota is reserved for rows with a newline, list marker, quotation, multiple sentences or at least 100 words. The remaining slots draw from the whole eligible stratum. Both passes use a seeded SHA-256 ordering of source IDs. The historical 807 have their original weights. The complete panel has 1,175 multi-sentence turns, 393 with newlines, 293 with quotations, 152 with list markers and 117 with at least 100 words. These feature counts overlap. The audit, exact selection code, data-file checksums and training splits are in the adjacent dataset at commit `d3bb869b3`, under `syntactic/general/real-turns-pending` and `tools/real-turns`.

Each source's attribution and license text is in [sources](sources/). MT-Bench uses the pinned FastChat release, IFEval uses Google's card, and the six fixtures use the source project's MIT license. ARC and its adaptations carry CC-BY-SA-4.0 and remain evaluation only. New imports use ODC-BY 1.0 (WildChat), Apache-2.0 (OASST) and MIT (GSM8K). Source text is preserved, including physical newlines. [Earlier public manifest and provenance](../../2026-12-03-public-prompts/ATTRIBUTION.md)

**Owner to decide.** Dolly-15k is CC-BY-SA-3.0 and was excluded from the new imports. ARC is approved only for the existing evaluation cases. No share-alike source contributed to the pending writer pool.

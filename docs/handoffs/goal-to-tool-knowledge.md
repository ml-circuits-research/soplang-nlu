# goal-to-tool: general knowledge before deletion

Knowledge handoff inventory, written 2026-12-11. It lists what general knowledge the goal-to-tool experiment holds, so that sop-knowledge-worlds can import it later. goal-to-tool was a downstream tool planner fed by the semantic-goal reader. The owner closed it and will delete the local checkout.

## Summary

| Field | Value |
|---|---|
| Repository | `/home/salboaie/work/sopworlds/goal-to-tool` (about 760 MB on disk) |
| Commit | `9ea294d` on `main`, identical to `origin/main` (github.com/ml-circuits-research/goal-to-tool) |
| Uncommitted | 2 deletions (`mvp-code.txt`, `mvp-tests-docs.txt`), left as they are |
| Import into sop-knowledge-worlds | 4 items, about 125 MB of source data in `external-data/wikidata-schema` plus small tracked files |
| Register as a large local source | 4 items, about 53 GB (YAGO 48 GB, Wikidata5M 5.0 GB, two passage indexes 105 MB) |
| Leave: already in sop-knowledge-worlds | 9 items (copies built from sop-knowledge-worlds) |
| Leave: application-specific, experiments or built output | 14 items |
| Checked in sop-knowledge-worlds | `d60d7e18`, read only: `docs/worlds/index.json` (46 worlds), `sources/`, `PLAN.md`, `CHANGELOG.md`, `docs/worlds/LICENSES.md` |

Terms used below:

- **tracked**: listed by `git ls-files`, so it is on GitHub in commit `9ea294d`.
- **ignored**: matched by `.gitignore` (`/dist/`, `/tmp/`, `/node_modules/` and skill-level `dist/`, `work/`, `__pycache__/`). Ignored content exists only on this disk.
- **untracked**: neither tracked nor ignored. goal-to-tool has no untracked files.
- **SKW**: sop-knowledge-worlds.

## Deletion risk

| Field | Value |
|---|---|
| Tracked content | Safe while the GitHub repository exists: `main` is pushed. |
| Ignored content | Lost on deletion: `dist/` 159 MB, `tmp/` 51 MB, `node_modules/` 44 MB, skill `dist/` folders 33 MB. All of it is rebuildable build output or scratch; nothing general is held only there. |
| Local branches | 35 local branches are not on the remote, with 67 commits in total. 56 extra worktrees are registered, all under `/tmp`. They hold code experiments. The data files they add (`determiners.sop`, `prepositions.sop`, `verb-forms.sop`, `member-roles.sop`) are copies of SKW `w.lang.en` rows or Wikidata5M property IDs, so no general knowledge is lost with them. Push them first if the code matters. |
| External data | `external-data/` and `local-data/` are outside the repository and survive the deletion (see the last sections). |
| SKW references | SKW does not mention goal-to-tool, YAGO, Wikidata5M, `local-data` or `external-data`. SKW has no convention yet for registering a large local source. Every SKW `sources/<name>/SOURCE.md` describes a source that is vendored or fetched by an import script. |

## Recommendations at a glance

| Item | Recommendation |
|---|---|
| 1. Wikidata property vocabulary | Import |
| 2. PubChem chemical elements table | Import |
| 3. Source import guide (RDF, SKOS, OWL, SQL) | Import |
| 4. Importers for YAGO, Wikidata5M, Wikidata properties | Import |
| 5. YAGO 4.6 | Register as a large local source |
| 6. Wikidata5M graph | Register as a large local source |
| 7. Simple English Wikipedia lead passages | Register as a large local source |
| 8. English Wikipedia passages (Natural Questions) | Register as a large local source |
| 9. world-catalog, world-facts, lexicon | Leave: built from SKW |
| 10. catalog-read (Pantheon, GeoNames cities) | Leave: built from SKW |
| 11. schema-vocabulary (Schema.org 30.1) | Leave: SKW has `k.schema-vocabulary` |
| 12. source-dialogue-grammar shards | Leave: copies of SKW `w.lang.en` |
| 13. factual: GeoNames `countryInfo` | Leave: SKW has the same snapshot |
| 14. Month names and arithmetic words | Leave: SKW `w.lang.en` has them |
| 15. Comparison dimensions | Leave: SKW `k.values.comparative` holds the general part |
| 16. Tool catalog (100 reasoning tools) | Leave: application-specific |
| 17. Intuition data and models | Leave: synthetic and planner-specific |
| 18. Proof and obligation experiments | Leave: application-specific |
| 19. Property interpretation and YAGO profiles | Leave: application-specific |
| 20. QA reader models | Leave: models, rebuildable |
| 21. NQ-open questions | Leave: benchmark data |
| 22. Authoring skills and engine docs | Leave: tied to the goal-to-tool engine |
| 23. `dist/` | Leave: built output |
| 24. `tmp/`, `runs/`, `examples/` | Leave: scratch, traces, demos |

## Import

### 1. Wikidata property vocabulary

| Field | Value |
|---|---|
| Path (code, tracked) | `goal-to-tool/knowledge/wikidata-property/` (68 KB), `docs/knowledge/wikidata-property.md` |
| Path (data) | `external-data/wikidata-schema/` (283 MB): `2026-12-11/` raw query exports (53 MB), `property-pack-v1/` and `property-pack-checked-v1/` (115 MB each, same SQLite bytes) |
| What | All 14,127 Wikidata properties with English labels, aliases, descriptions, datatypes, property classes, subproperties, inverses, related properties, stated equivalents and `wikibase:directClaim` links. Released as 452,521 SOP wires in 148 gzip shards (4.7 MB) plus a 110 MB SQLite index. The constraints query did not complete, so there are no constraints. |
| Source | Three Wikidata Query Service exports, 2026-12-11. The queries (`*.rq`) and digests are in `source-intake.sop` and the intake JSON. |
| Licence | CC0-1.0 (recorded in the intake) |
| In SKW? | No. SKW has three small Wikidata selections (`sources/wikidata-islands`, `wikidata-thing-attributes`, `wikidata-typical`), but no property vocabulary. |
| Recommendation | Import the canonical SOP shards as a schema-vocabulary world, as was done for Schema.org; leave the SQLite as a built index. A general, CC0 schema vocabulary for relation names, and small (4.7 MB). |

### 2. PubChem chemical elements table

| Field | Value |
|---|---|
| Path | `goal-to-tool/skills/factual/source/elements.csv` (5.2 KB, tracked) |
| What | The periodic table: atomic number, symbol, name, tabulated atomic weight, standard state and group block for every element. Predicted-state labels and weight precision are kept as in the source. |
| Source | NLM/NCBI PubChem PUG REST periodic-table export, downloaded 2026-12-10. The build is `skills/factual/build.mjs`. |
| Licence | No licence identifier is stated. The README links the NLM copyright policy and calls the columns "publicly reusable factual data". Check that policy on import. |
| In SKW? | No. There is no elements world; "atomic number" appears only in WordNet glosses in `k.words`. |
| Recommendation | Import as a small facts world. A general, closed-domain table of 118 rows that is not in SKW. |

### 3. Source import guide (RDF, SKOS, OWL, SQL)

| Field | Value |
|---|---|
| Path | `goal-to-tool/docs/knowledge/sources.md` (10.6 KB), `docs/knowledge/rdf-import.md` (13.2 KB), tracked |
| What | A procedure for turning external sources into SOP facts. It covers SQL keys and NULL handling, RDF identity (IRIs and blank nodes), SKOS labels and `broader`/`exactMatch` and why they are not identity, an axiom-by-axiom OWL projection, batch publication, and acceptance evidence. `rdf-import.md` documents the streaming Turtle-star import used for YAGO. |
| Source | Written in goal-to-tool, citing the W3C RDF 1.1, SKOS Reference and OWL 2 Primer. |
| Licence | MIT (goal-to-tool `LICENSE`) |
| In SKW? | No equivalent page. SKW import practice is spread across `sources/*/SOURCE.md` and `docs/lessons.md`. |
| Recommendation | Import as a how-to page under SKW `docs/`, without the goal-to-tool engine API parts. The rules are general and apply to every future SKW import. |

### 4. Importers for YAGO, Wikidata5M and Wikidata properties

| Field | Value |
|---|---|
| Path | `goal-to-tool/tools/knowledge-import/` (84 KB: `import-rdf.mjs`, `census-rdf.mjs`, `full-release-runner.mjs`, `rdf-sqlite.mjs`, `rdf-wires.mjs`, `prepare-yago-positive-scope.mjs`, `build-yago-property-hypotheses.mjs`); `skills/knowledge-graph/build.mjs`, `export.mjs`; `knowledge/wikidata-property/build.mjs`. All tracked. |
| What | Hash-checked builders: Turtle-star to SOP shards plus SQLite (YAGO), Wikidata5M triples and aliases to SQLite and SOP, and Wikidata property exports to SOP plus SQLite. |
| Source | Written in goal-to-tool. A frozen copy of the whole toolkit at importer commit `4162d991` (an ancestor of `origin/main`) is kept in `external-data/yago-4.6/full-sop-sqlite-v3/builder/` (270 MB). |
| Licence | MIT |
| In SKW? | No. SKW `tools/import/` has importers for GeoNames, Pantheon, PSys2 and others, but none for RDF or these sources. |
| Recommendation | Import together with items 5 and 6, adapted to SKW `tools/import/`. Without them the large sources cannot be rebuilt from SKW. |

## Register as a large local source

### 5. YAGO 4.6

| Field | Value |
|---|---|
| Path | `/home/salboaie/work/sopworlds/external-data/yago-4.6` (48 GB; was `local-data/yago-4.6`) |
| Raw | `yago-4.6-{facts,labels,meta,schema,taxonomy}.zip` (3.0 GB), `intake.json` (URLs, MD5 and SHA-256, verified), `zenodo-record.json` |
| Built | `full-sop-sqlite-v3/` (42 GB, status `complete`, 2026-12-11): five components as SOP shards plus SQLite. Facts: 74.5 million quads, 143 million wires. Labels: 31 GB. |
| Pilots | `pilot-sop-sqlite-v1` (1.1 GB), `pilot-compact-sqlite-v2` (512 MB), `pilot-index-paired-v3` (1.1 GB): superseded prefix builds |
| Small derived | `complete-census-v1` (80 KB), `positive-scope-v1` (792 KB), `vocabulary-bridge-review-v1` (1.7 MB: 2,147 candidate YAGO-to-Wikidata property alias bindings, a mechanical join, explicitly not equivalence) |
| What | The YAGO knowledge base: English-Wikipedia entities, facts, labels, full taxonomy and schema, fact annotations |
| Source | YAGO team, Télécom Paris; Zenodo record 10949648 (DOI 10.5281/zenodo.10949648), release 4.6.0 |
| Licence | CC BY 4.0 |
| Referenced by | `goal-to-tool/docs/knowledge/rdf-import.md` (old `../local-data/yago-4.6` path), `tools/knowledge-import/*`, `skills/rdf-source/` (reads the built SQLite through a release manifest digest) |
| Survives deletion? | Yes, it is outside the repository. Rebuildable from the raw zips with the frozen `builder/` copy, which takes hours (facts ingest alone took about 65 minutes). |
| In SKW? | No reference. |
| Recommendation | Register the raw zips and intake in SKW as a large local source. Keep `full-sop-sqlite-v3` as the built release. The three pilot folders (2.7 GB) can be deleted. A complete, licensed, general encyclopedic knowledge base that is far too large for a git repository. |

### 6. Wikidata5M graph

| Field | Value |
|---|---|
| Path | `/home/salboaie/work/sopworlds/external-data/wikidata5m` (5.0 GB; was `local-data/wikidata5m`) |
| Raw | `graph.txt.gz` (169 MB, 21,354,359 triples, 828 relations), `aliases.tar.gz` (189 MB), `wikidata5m_entity.txt` (527 MB), `wikidata5m_relation.txt`, `intake.json` (URLs, SHA-256, row and relation counts) |
| Built | `graph.sqlite` (4.1 GB), `members-positive-64-v1/` (14 MB, 513 shards; not referenced by goal-to-tool `main`) |
| What | Wikidata entity-relation-entity triples with entity and relation aliases, without qualifiers, ranks or dates. A historical snapshot. |
| Source | Wikidata5M project, deepgraphlearning.github.io/project/wikidata5m, acquired 2026-12-10 |
| Licence | Unknown: not recorded in the intake or README. The underlying Wikidata data is CC0. |
| Referenced by | `goal-to-tool/skills/knowledge-graph/` (`build.mjs`, `store.mjs`, `relational.test.mjs` via `SOP_WIKIDATA5M_SQLITE`), `skills/rdf-source/yago-wikidata-identity.sop` (YAGO `owl:sameAs` bridge). Raw copies also exist in `sop-to-action/.cache/knowledge-inputs/`. |
| Survives deletion? | Yes, it is outside the repository. `graph.sqlite` is rebuildable from the raw files with `skills/knowledge-graph/build.mjs` (item 4). |
| In SKW? | No reference. |
| Recommendation | Register as a large local source. Settle the licence first. A large general relation graph, too big to vendor. |

### 7. Simple English Wikipedia lead passages

| Field | Value |
|---|---|
| Path | `goal-to-tool/skills/passage-search/assets/` (81 MB, 1,459 files, tracked); built copy in `dist/passage-search/` (ignored) |
| What | The first 1,250 characters of 241,787 Simple English Wikipedia articles, as a lexical search index in 1,457 compressed shards. Each passage keeps its page ID, URL, history URL and contributor credit. |
| Source | Hugging Face `wikimedia/wikipedia`, snapshot `20231101.simple`, dataset revision `3e1f92c3`. The builder is `build.py`; the raw parquet is not kept locally. |
| Licence | CC BY-SA 3.0; the dataset also lists GFDL. `assets/ATTRIBUTION.txt` must stay with the shards. |
| Related | `local-data/passage-title-index-v1/` (3.4 MB), a title index built by `build-title-index.mjs` |
| In SKW? | No. |
| Recommendation | Register as a large local source, and copy the assets to `external-data/simple-wikipedia-leads/` before the GitHub repository goes away. Short general encyclopedic text. Rebuilding needs a network download. |

### 8. English Wikipedia passages from Natural Questions

| Field | Value |
|---|---|
| Path | `goal-to-tool/skills/english-passages/assets/english-passages.zip` (24 MB, tracked) |
| What | One annotated prose excerpt from each of 47,463 English Wikipedia pages, as 883 search shards. Each excerpt keeps its exact revision, contributor history and token offsets. No questions or answers are included. |
| Source | Natural Questions v1.0 simplified training release, from the Hugging Face mirror `artefactory/natural-questions` at `749c02da` (SHA-256 pinned in the README) |
| Licence | CC BY-SA 3.0 |
| In SKW? | No. |
| Recommendation | Register as a large local source (copy to `external-data/`). General encyclopedic text, but chosen by a QA benchmark, so it has lower priority than item 7. |

## Leave: already in sop-knowledge-worlds

### 9. world-catalog, world-facts, lexicon

| Field | Value |
|---|---|
| Path | `skills/world-catalog/` (4.4 MB, 523 tracked files), `skills/world-facts/` (132 KB), `skills/lexicon/lexicon.zip` (880 KB); built copies in `dist/world-catalog/`, `dist/world-facts.zip`, `dist/lexicon.zip` |
| What | Lookup packs built from SKW revision `3b2deebd`: 32,331 entities and 154,030 values from the CC0 and public-domain shards; 398 entities from animals, shapes and colours; 29,520 WordNet glosses for 11,619 headwords from `k.words` |
| Licence | As in SKW (CC0-1.0; WordNet licence for the lexicon) |
| In SKW? | Yes, these are its own worlds. |
| Recommendation | Leave. Derived copies, rebuildable from SKW. |

### 10. catalog-read (Pantheon, GeoNames cities)

| Field | Value |
|---|---|
| Path | `skills/catalog-read/` (232 KB); `dist/catalog-facts/` (26 MB, ignored) |
| What | Indexed SQLite of Pantheon 1.0 people (11,341 entities) and GeoNames `cities15000` with `countryInfo` (34,272 cities) |
| Licence | CC BY-SA 4.0 (Pantheon), CC BY 4.0 (GeoNames) |
| In SKW? | Yes: `sources/pantheon-1`, `sources/geonames-cities-2026-12-10`, worlds `k.biographies` and `k.city-records` |
| Recommendation | Leave. Built from SKW shards. |

### 11. schema-vocabulary (Schema.org 30.1)

| Field | Value |
|---|---|
| Path | `skills/schema-vocabulary/` (84 KB); `dist/schema-vocabulary.sqlite` (11 MB), `.sqlite.gz`, `.zip` (ignored) |
| What | Reader and SQLite build of the full Schema.org 30.1 vocabulary (1,017 classes, 1,696 properties) |
| Licence | CC BY-SA 3.0 |
| In SKW? | Yes: `k.schema-vocabulary` and `sources/schema-org`. The canonical importer already lives there. |
| Recommendation | Leave. |

### 12. source-dialogue-grammar shards

| Field | Value |
|---|---|
| Path | `skills/source-dialogue-grammar/grammar/` (9 shards and a schema) |
| What | Unmodified copies of SKW `w.lang.en` shards (clauses, pronouns, ellipsis, time frames, question frames and others) at revision `3b2deebd` |
| Licence | CC0-1.0 |
| In SKW? | Yes. |
| Recommendation | Leave. |

### 13. factual: GeoNames country table

| Field | Value |
|---|---|
| Path | `skills/factual/source/countryInfo.tsv` (31 KB, tracked) |
| What | GeoNames `countryInfo.txt` (capital, population, area, currency, calling code), downloaded 2026-12-10, trailing whitespace removed |
| Licence | CC BY 4.0 |
| In SKW? | Yes: `sources/geonames-cities-2026-12-10` imports the 2026-12-10 `countryInfo.txt` (digest recorded there). |
| Recommendation | Leave. The elements table from the same skill is item 2. |

### 14. Month names and arithmetic words

| Field | Value |
|---|---|
| Path | `skills/calendar-day/months.sop` (12 lines), `skills/arithmetic/grammar.sop` (20 lines) |
| What | The 12 month names with ordinals; operator words ("plus", "divided by") and request frames ("what is", "calculate") |
| Licence | MIT (goal-to-tool) |
| In SKW? | Yes: `w.lang.en` has `time-frames.sop`, `number-words.sop` and `arithmetic.sop`. |
| Recommendation | Leave. |

### 15. Comparison dimensions

| Field | Value |
|---|---|
| Path | `skills/typed-comparison/dimensions.sop` (128 lines) |
| What | Maps comparison words to measurable fields: large/small to country area, population, high/low to city elevation, oldest/youngest to birth year; also units and circuit patterns |
| Licence | MIT (goal-to-tool) |
| In SKW? | The general part, yes: `k.values.comparative` holds comparative and superlative words with their scale and direction. The rest binds scales to goal-to-tool source fields. |
| Recommendation | Leave. The new part is application binding. |

## Leave: application-specific, experiments or built output

### 16. Tool catalog (100 reasoning tools)

| Field | Value |
|---|---|
| Path | `catalog/` (788 KB, tracked; `default/tools.sop` 500 KB), `knowledge/*.sop` (2 KB) |
| What | Typed contracts for goal-to-tool's 100 built-in tools: Horn logic, abduction, CSP, graph algorithms, decision rules, intervals, conversation history |
| Licence | MIT |
| In SKW? | No. The SKW world `k.procedures` holds hierarchical task network (HTN) methods, which are a different kind of knowledge. |
| Recommendation | Leave. The contracts describe goal-to-tool's JavaScript implementations and mean nothing without them. |

### 17. Intuition data and models

| Field | Value |
|---|---|
| Path | `data/intuition/` (11 MB, tracked; `problems.sop` 55,090 lines), `models/intuition-relevance/` (344 KB), `skills/intuition-graph/` (308 KB), `skills/sop-train-intuition/`; `tmp/intuition-corpus-v2.sop`, `-v3.sop`, `tmp/pworker-v3-*` (ignored) |
| What | Synthetic Horn-chain and path problems from a local generator, used to train premise rankers for the planner |
| Licence | "project-generated" (`data/intuition/sources.sop`) |
| In SKW? | No. |
| Recommendation | Leave. Synthetic and planner-specific, with no facts about the world. |

### 18. Proof and obligation experiments

| Field | Value |
|---|---|
| Path | `skills/proof-schemata/`, `typed-obligations/`, `learned-obligations/` (17 MB, mostly `outcomes.sop` run records), `relational-proof/`, `proof-query/`, `planning-arena/`, `wikisql-intuition/`, `skill-selection/` |
| What | Experiment code, vocabularies and recorded outcomes. learned-obligations verified 0 of 40 held-out requests. |
| Licence | MIT |
| In SKW? | No. |
| Recommendation | Leave. Application experiments, not general knowledge. |

### 19. Property interpretation and YAGO profiles

| Field | Value |
|---|---|
| Path | `skills/property-goal/patterns.sop`, `property-hypotheses/`, `property-semantic-study/`, `schema-intuition-study/`, `rdf-source/*.sop` (11 KB: YAGO birth-year and property profiles, YAGO-to-Wikidata identity bridge) |
| What | Patterns that map semantic-goal circuits to source properties, plus read profiles for the YAGO release |
| Licence | MIT |
| In SKW? | No. |
| Recommendation | Leave. They bind to goal-to-tool's planner. If YAGO is registered (item 5), `rdf-source/schema.sop` is a useful reference for a release manifest. |

### 20. QA reader models

| Field | Value |
|---|---|
| Path | `skills/passage-qa/source/passage-qa-assets.zip` (30 MB, tracked), `skills/open-qa-reader/release/open-qa-reader-assets.zip` (30 MB, tracked), `skills/qa-retrieval/dist/`, `skills/passage-qa/dist/` (ignored) |
| What | deepset MiniLM SQuAD 2 converted to ONNX int8, and a variant fine-tuned on Natural Questions spans |
| Licence | CC BY 4.0 (deepset model), MIT (Microsoft MiniLM, ONNX Runtime) |
| In SKW? | No. |
| Recommendation | Leave. These are models, not knowledge, and rebuildable from Hugging Face. |

### 21. NQ-open questions

| Field | Value |
|---|---|
| Path | `skills/qa-retrieval/source/NQ-open.train.jsonl.gz` (2.5 MB, tracked); `skills/question-equivalence/` |
| What | 87,925 Natural Questions Open training questions with answer aliases |
| Licence | CC BY-SA 3.0 |
| In SKW? | No. |
| Recommendation | Leave. Benchmark training data, available again from the pinned Google Research URL. |

### 22. Authoring skills and engine docs

| Field | Value |
|---|---|
| Path | `skills/sop-add-knowledge/` (60 KB), `docs/knowledge/` apart from item 3 (workflow, package schema, semantics, facility register, walkthrough, weighted mean), `docs/legal/soplang-nlu-LICENSE.txt` (a copy of soplang-nlu's MIT licence) |
| What | How to add facts, rules and tool contracts to the goal-to-tool engine |
| Licence | MIT |
| In SKW? | No. |
| Recommendation | Leave. They depend on the goal-to-tool engine API (`lib/engine.mjs`, `knowledge-package.mjs`). |

### 23. dist/

| Field | Value |
|---|---|
| Path | `dist/` (159 MB, ignored, 2,000+ files) |
| What | Build output: runtime and tool bundles, knowledge ZIPs (`default-`, `conversation-`, `factual-knowledge.zip`), the items 7, 9, 10 and 11 above, and intuition models |
| Recommendation | Leave. Everything is rebuilt by `npm run build` from tracked sources and pinned SKW revisions. |

### 24. tmp/, runs/, examples/

| Field | Value |
|---|---|
| Path | `tmp/` (51 MB, ignored), `runs/` (33 MB, tracked traces), `examples/` (1.8 MB) |
| What | Scratch files (synthetic intuition corpora, pworker job outputs, a smoke-test page, withheld acceptance notes), planner run traces, demos |
| Recommendation | Leave. |

## Outside the repository

All folders below are outside the goal-to-tool repository and survive its deletion. On 2026-12-11 the coordinator moved the four external datasets from `local-data/` to `/home/salboaie/work/sopworlds/external-data/`. Under the owner's rule, external datasets live there, outside every repository, and are never committed. goal-to-tool docs still give the old `../local-data/...` paths.

| Folder | Size |
|---|---|
| `external-data/yago-4.6` | 48 GB |
| `external-data/wikidata5m` | 5.0 GB |
| `external-data/wikidata-schema` | 283 MB |
| `external-data/wikidata-labels` | 211 MB |
| `local-data/goal-to-tool` | 140 MB |
| `local-data/experiments/property-semantic-v1`, `-v2` | 2.0 GB, 258 MB |
| `local-data/learning/finqa` | 75 MB |
| `local-data/passage-title-index-v1` | 3.4 MB |

### external-data/yago-4.6, wikidata5m, wikidata-schema

These are described under items 5, 6 and 1. Recommendations: register YAGO and Wikidata5M, import the Wikidata property vocabulary, and delete the YAGO pilot folders.

### external-data/wikidata-labels

| Field | Value |
|---|---|
| What | 5 million Wikidata entity labels and descriptions (`entities.jsonl.gz`) from Hugging Face `dhruv-anand-aintech/en_wikidata_5M_entities` at `e9fa22e3` |
| Licence | Unknown: not recorded in `intake.json` |
| Referenced by | Not goal-to-tool. It is used by sop-to-action (`knowledge/sources/label-releases.json`). |
| Recommendation | Outside this handoff; keep it with Wikidata5M (item 6) if both are registered. |

### local-data/goal-to-tool

| Field | Value |
|---|---|
| Path | `local-data/goal-to-tool/models/` (140 MB) |
| What | `answer-evidence-compatibility/research-checkpoint.zip` (117 MB) and `evidence-polar-transfer/evidence-polar-transfer.zip` (23 MB): research model checkpoints trained on SQuAD and QuAC. The README records that the compatibility model did not pass its transfer criterion. |
| Referenced by | `skills/answer-evidence-compatibility/README.md`; the branch `research/evidence-polar-transfer`, which is not on the remote |
| In SKW? | No. |
| Recommendation | Leave, and delete with the experiment. Failed or offline research models, not knowledge. |

### local-data/experiments/property-semantic-v1, -v2

| Field | Value |
|---|---|
| What | Outputs of `skills/property-semantic-study`: sentence-embedding vectors of the Wikidata property vocabulary (`full-vocabulary-vectors.npz` 79 MB), generated questions, audits, logs |
| Recommendation | Leave. Study output, rebuildable from item 1 and a public encoder. |

### local-data/learning/finqa

| Field | Value |
|---|---|
| What | FinQA training split (6,251 rows) at revision `0f16e286`, with intake and audit; used by `tools/learning/audit-finqa.py` |
| Licence | MIT (FinQA `LICENSE`) |
| Recommendation | Leave. Benchmark data, re-downloadable from the pinned revision. |

### local-data/passage-title-index-v1

| Field | Value |
|---|---|
| What | 129 gzip title shards built by `skills/passage-search/build-title-index.mjs` from item 7 |
| Recommendation | Keep with item 7 if it is registered; otherwise delete. |

[Home](../README.md) › [Semantic-goal layer](README.md) › Corpus role labels

# Role labels from the public corpora: the mapping (2026-12-08)

This page: how the human slot and argument labels of the public corpora become the labels of the role hint head
(`strategies/syntactic-segmenter/rolehint-data.mjs`, `rolehint.py`), and how the goal rules use the head
(`strategies/goal-rules/rolehint.mjs`). Kind: Reference. Results: [2026-12-08-corpus-labels-hints](../results/2026-12-08-corpus-labels-hints/README.md).

## What the head says

Per word, the kind of value the word belongs to. The rules ask it at the head word of the thing after a linking word,
and only where the linking table (`webmeet-dataset/lexicon/en.goal/linking.sop`) leaves several roles open (`may=`).

| Class | Meaning |
| --- | --- |
| time | a point or span in time ("friday", "nine am", "this week") |
| duration | how long ("two hours", "3 nights") |
| frequency | how often ("every minute", "daily") |
| location | a place ("chicago", "the office", a street) |
| source | a place something leaves from |
| destination | a place something goes to, or a list something is added to |
| topic | what something is about (MASSIVE `news_topic`; our `topic`) |
| theme | a thing acted on or named (a song, a restaurant, a reminder text) |
| person | a person or group taking part (agent, recipient, accompanier, beneficiary, possessor) |
| instrument | a means: an app, a provider, a way of travel |
| quantity | an amount or count |
| cause | a reason |
| exception | a thing to avoid or leave out |

Words outside every span get **no label**, not "no role": the corpora mark only the slots of their own domain. Linking
words, determiners and possessive words inside a span get no label either.

## Label sources

### 1. corpus-annotations `roles` (training side only)

`webmeet-dataset/corpus-annotations/train/<source>/`, column `roles`, already mapped to our role keys by the tables in
`corpus-annotations/mappings/`. One more step maps the role key to the class:

| corpus-annotations role | Class | Why |
| --- | --- | --- |
| time, duration, frequency, location, source, destination, theme, instrument, quantity, cause, exception | the same | one to one |
| agent, recipient, accompanier, beneficiary, possessor | person | In these corpora they are people (contacts, attendees, callees, organisers). Which of the roles a person takes is decided by the linking word ("to" recipient, "with" accompanier, "for" beneficiary), which the rules keep; the head only says "a person" |
| property | no label | A describing value ("italian", "cheap"), a key of a wire, not a role |
| most | no label | A superlative, not a role |

Source slots whose role key differs from what the value is, matched by the slot name:

| Slot name (lower case) | Class | Why |
| --- | --- | --- |
| `…person`, `real_person`, `name.person`, `contact`, `attendee…` | person | Taskmaster `name.person` and TOPv2 `CONTACT` are mapped to theme (the thing looked up), but the value is a person |
| `news_topic`, `…topic` | topic | the value is what the news is about |

Ambiguous lines kept as the corpus-annotations tables give them (each checked on the slot counts):

| Slot | Class | Justification |
| --- | --- | --- |
| SNIPS `playlist` (destination) | destination | "add this song to my playlist X": the list is where the thing goes; the same as our "into"/"to" destination |
| PRESTO `provider`, `app`, `device`, `medium` (instrument) | instrument | the means by which the action is done ("on Spotify", "with my phone") |
| Taskmaster `name.theater`, `name.restaurant` (theme) | theme | the named place is the thing chosen, not where the action happens; kept as theme, so "at the Regal theater" is not taught as location |
| MultiWOZ `Area` (location) | location | "in the centre" is a place |
| Taskmaster `auto_repair.reason.appt` (cause) | cause | the reason for the appointment |
| TOPv2 `DATE_TIME_RECURRING` (frequency) | frequency | "every minute" |

### 2. MASSIVE 1.0 en-US, partition train

MASSIVE is not in corpus-annotations; its `annot_utt` spans (`[date : friday]`) are read from
`1.0/data/en-US.jsonl` of the downloaded archive (CC BY 4.0, as in `syntax/train/general/massive-train/README.md`).
The test and dev partitions (held out in `syntax/eval/nlu/massive/`) are never read.

| MASSIVE slot | Class | Note |
| --- | --- | --- |
| date, time, timeofday | time | |
| general_frequency | frequency | |
| place_name, house_place | location | |
| email_folder | location | "in my inbox": where the mail is |
| person, relation, audiobook_author | person | "relation" is "mom", "boss" |
| news_topic | topic | |
| transport_type, transport_name, transport_agency, app_name | instrument | |
| change_amount | quantity | |
| business_name, business_type, event_name, media_type, food_type, artist_name, device_type, definition_word, list_name, radio_name, song_name, game_name, audiobook_name, playlist_name, podcast_name, coffee_type, ingredient, movie_name, drink_type, music_album | theme | a thing named or acted on |
| time_zone, weather_descriptor, currency_name, music_genre, player_setting, order_type, color_type, personal_info, podcast_descriptor, meal_type, music_descriptor, joke_type, email_address, cooking_type, movie_type, alarm_type, transport_descriptor, sport_type, game_type | no label | a describing value or a setting, not a role |

Banking77 has intents only (no spans): no role label. Its intents do not map cleanly to our goal types (a complaint
"my card still hasn't arrived" is info or query depending on the turn), so it gives no act label either.

### 3. Our judged semantic-goal training rows

`webmeet-dataset/semantic-goal/train/`, only goals the DeepSeek filter accepted (`lib/train-filter.mjs usableGoalsOf`
and an `accepted` entry in `ds_verdicts`). A role value labels the input word that says it when exactly one word of the
input says it (base forms); a role marked `inferred` labels nothing; a word given two different roles gets no label.

| Our role key | Class |
| --- | --- |
| time, duration, frequency, location, source, destination, topic, theme, instrument, cause, exception | the same |
| recipient, beneficiary, accompanier | person |
| agent | no label (the doer is said as a subject, not after a linking word) |
| purpose, condition, manner, standard, concession, property, quantity | no label (no corpus class, or no role) |

## How the rules use the head (`SOP_GOAL_ROLEHINT=on`, default off)

| Part | Decision | What the head changes |
| --- | --- | --- |
| `link` | The role of a linking word whose row in `linking.sop` leaves several roles open (`may=`; e.g. "on": location, time, topic) | The candidate with the highest support, if at least 0.6, instead of the first candidate. The candidates stay the table's |
| `time` | A complement of a verb that is not its first ("call me next Friday") | It becomes the time when the head reads its head word as a time with p ≥ 0.8 |

Support of a candidate role = the sum of the head's probabilities of the classes that support it:

| Candidate role | Supported by |
| --- | --- |
| time / duration / frequency | time / duration / frequency |
| location | location, source, destination |
| destination / source | destination / source |
| topic | topic, theme (a named or described thing after a word that allows topic: what is talked about) |
| beneficiary, accompanier, recipient, agent | person |
| instrument / cause / exception | instrument / cause / exception |
| manner, purpose, standard | nothing: the head never chooses them |

The `topic ← theme` line is the one judgement call: in the corpora, a thing after "on" or "about" that is neither a
time, a place nor a person is a named thing (theme); after a linking word whose row allows `topic`, such a thing is what
something is said or done about ("feedback on the portfolio").

---

Up: [Semantic-goal layer](README.md)

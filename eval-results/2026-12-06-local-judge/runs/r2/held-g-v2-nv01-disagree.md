# local NO, DeepSeek accepted (9)

#### s188 (nlu, 35 words)
"For those records from the products and each product's manufacturer, find name and code , and group by attribute founder, and visualize them by a bar chart, and show in ascending by the Y please."
#0 verbs of the whole circuit: "find", "group", "visualize", "show", "ascending"
#1 relation marked "For": from #9 (verb "find") to #5 "those records … and … manufacturer"
#2 nominal "those records": head "records", other words "those"
#3 relation marked "from": from #2 "those records" to #4 "the products"
#4 nominal "the products": head "products", other words "the"
#5 coordination "and" joins #2 "those records" | #8 "manufacturer"
#6 nominal "each product": head "product", other words "each"
#7 relation marked "'s": from #8 "manufacturer" to #6 "each product"
#8 nominal "manufacturer": head "manufacturer"
#9 clause: form imperative; verb "find"; complement #11 "name and code"
#10 nominal "name": head "name"
#11 coordination "and" joins #10 "name" | #12 "code"
#12 nominal "code": head "code"
#13 coordination "and and and" joins #9 (verb "find") | #14 (verb "group") | #17 (verb "visualize") | #21 (verb "show")
#14 clause: form imperative; verb "group"
#15 relation marked "by": from #14 (verb "group") to #16 "attribute founder"
#16 nominal "attribute founder": head "founder", other words "attribute"
#17 clause: form imperative; verb "visualize"; complement #18 "them"
#18 nominal "them": head "them"
#19 relation marked "by": from #17 (verb "visualize") to #20 "a bar chart"
#20 nominal "a bar chart": head "chart", other words "a" "bar"
#21 clause: form imperative; verb "show"; discourse "please"
#22 relation marked "in": from #21 (verb "show") to #23 (verb "ascending")
#23 clause: form nonfinite; verb "ascending"
#24 relation marked "by": from #23 (verb "ascending") to #25 "the Y"
#25 nominal "the Y": head "Y", other words "the"
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8"]
local: pWrong 1.00; #0 p=1.00 wrong L1 'ascending' is no verb here; it is an adjective | #22 p=0.64 wrong L3 'ascending' an adjective held as a verb; the relation should go to the nominal "the Y" | #23 p=0.99 wrong L1 'ascending' is no verb here; it is an adjective | #24 p=0.82 wrong L3 'ascending' the relation starts at a non-verb
other circuit (L3): only here: 30-30 verb @30 / clause 30 form nonfinite || only there: 30-30 head @30

#### s310 (real, 4 words)
"Cover letter version 2"
#0 verbs of the whole circuit: "Cover"
#1 clause: form imperative; verb "Cover"; complement #2 "letter version"
#2 nominal "letter version": head "version", other words "letter"
#3 nominal "2": head "2"
#4 relation with no marker: from #2 "letter version" to #3 "2"
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8"]
local: pWrong 0.98; #0 p=0.57 wrong L1 'Cover' is no verb here; the message is a fragment naming a document | #1 p=0.98 wrong L1 'Cover' is no verb; the message is a fragment


#### s094 (nlu, 17 words)
"Give me the times and numbers of all trains that go to Chennai with a pie chart."
#0 verbs of the whole circuit: "Give", "go"
#1 clause: form imperative; verb "Give"; complement #2 "me"; complement #4 "the times and numbers"
#2 nominal "me": head "me"
#3 nominal "the times": head "times", other words "the"
#4 coordination "and" joins #3 "the times" | #5 "numbers"
#5 nominal "numbers": head "numbers"
#6 relation marked "of": from #4 "the times and numbers" to #7 "all trains"
#7 nominal "all trains": head "trains", other words "all"
#8 relation marked "that": from #7 "all trains" to #9 (verb "go")
#9 clause: form nonfinite; verb "go"
#10 relation marked "to": from #9 (verb "go") to #11 "Chennai"
#11 nominal "Chennai": head "Chennai"
#12 relation marked "with": from #4 "the times and numbers" to #13 "a pie chart"
#13 nominal "a pie chart": head "chart", other words "a" "pie"
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8"]
local: pWrong 0.96; #9 p=0.96 wrong L1 'go' a finite verb is written as nonfinite


#### s469 (real, 25 words)
"Please rewrite the following sentence in a serious tone, similar to the president of the united states, and without an upward bias or inflation alarmism."
#0 verbs of the whole circuit: "rewrite"
#1 clause: form imperative; verb "rewrite"; complement #2 "the following sentence"; modifier "similar"; discourse "Please"
#2 nominal "the following sentence": head "sentence", other words "the" "following"
#3 relation marked "in": from #1 (verb "rewrite") to #4 "a serious tone"
#4 nominal "a serious tone": head "tone", other words "a" "serious"
#5 relation marked "to": from #1 (verb "rewrite") to #6 "the president"
#6 nominal "the president": head "president", other words "the"
#7 relation marked "of": from #6 "the president" to #8 "the united states"
#8 nominal "the united states": head "states", other words "the" "united"
#9 coordination "and" joins #5 "to" | #10 "without"
#10 relation marked "without": from #1 (verb "rewrite") to #12 "an upward bias or inflation alarmism"
#11 nominal "an upward bias": head "bias", other words "an" "upward"
#12 coordination "or" joins #11 "an upward bias" | #13 "inflation alarmism"
#13 nominal "inflation alarmism": head "alarmism", other words "inflation"
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8"]
local: pWrong 0.90; #1 p=0.87 wrong L3 'similar' an adjective held as a clause modifier; it is the head of a nominal | #5 p=0.90 wrong L3 'to' the relation starts at #1 (verb "rewrite"); it should start at #4 "a serious tone"


#### s483 (real, 38 words)
"Can you rewrite \"Cognitive Services on Azure will be renamed to Azure Applied AI Services\" in an engaging tone, without using the word \"rename\" or \"name\"? Keep it under 3 sentences (just 1 or 2 sentences, not 3)."
#0 verbs of the whole circuit: "rewrite", "using", "Keep"
#1 clause: form interrogative; verb "rewrite"; auxiliary "Can"; subject #2 "you"; complement #3 "Cognitive Services on Azure will be renamed to Azure Applied AI Services"
#2 nominal "you": head "you"
#3 nominal "Cognitive Services on Azure will be renamed to Azure Applied AI Services": head "Cognitive Services on Azure will be renamed to Azure Applied AI Services"
#4 relation marked "in": from #1 (verb "rewrite") to #5 "an engaging tone"
#5 nominal "an engaging tone": head "tone", other words "an" "engaging"
#6 relation marked "without": from #1 (verb "rewrite") to #7 (verb "using")
#7 clause: form nonfinite; verb "using"; complement #8 "the word"
#8 nominal "the word": head "word", other words "the"
#9 nominal "rename": head "rename"
#10 coordination "or" joins #9 "rename" | #11 "name"
#11 nominal "name": head "name"
#12 clause: form imperative; verb "Keep"; complement #13 "it"
#13 nominal "it": head "it"
#14 relation marked "under": from #12 (verb "Keep") to #17 "3 sentences … or 2 sentences"
#15 nominal "3 sentences": head "sentences", other words "3"
#16 nominal "just 1": head "1", other words "just"
#17 coordination "or" joins #15 "3 sentences" | #18 "2 sentences"
#18 nominal "2 sentences": head "sentences", other words "2"
#19 relation with no marker, negation "not": from #18 "2 sentences" to #20 "3"
#20 nominal "3": head "3"
#21 relation with no marker: from #8 "the word" to #10 "rename or name"
#22 relation with no marker: from #15 "3 sentences" to #16 "just 1"
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8"]
local: pWrong 0.96; #0 p=0.60 wrong L5 'renamed' the verb is missing | #3 p=0.96 wrong L5 'renamed' a verb held as a nominal word | #17 p=0.85 wrong L3 '3 sentences' | '2 sentences' the coordination is wrong; "or" joins "1" and "2"
other circuit (L4): only here: 22-22 head @21 / 23-23 head @23 / 24-24 conjunction @[23+25] / 28-28 marker @(26>[29+34]) / 32-32 head @31 / 33-33 conjunction @[29+34] / 34-34 dependent @34 / 35-35 head @34 / 36-36 negation @(34>37) / clause 20 complement 21 / coordination [23+25] conjunct 23 / coordination [23+25] conjunct 25 / coordination [29+34] conjunct 29 / coordination [29+34] conjunct 34 / relation (21>[23+25]) from 21 / relation (21>[23+25]) to [23+25] / relation (26>[29+34]) from 26 / relation (26>[29+34]) to [29+34] / relation (34>37) from 34 / relation (34>37) to 37 || only there: 22-22 dependent @21 / 23-23 head @21 / 24-24 conjunction @[21+25] / 28-28 marker @(26>29) / 32-32 dependent @31 / 33-33 dependent @31 / 34-34 dependent @31 / 35-35 head @31 / 36-36 negation @36 / clause 20 complement [21+25] / clause 36 complement 37 / clause 36 ellipsis 26 / clause 36 form fragment / coordination [21+25] conjunct 21 / coordination [21+25] conjunct 25 / coordination [26+36] conjunct 26 / coordination [26+36] conjunct 36 / relation (26>29) from 26 / relation (26>29) to 29

#### s381 (real, 14 words)
"Your objective is to use eloquent and sophisticated expressions, while preserving the original meaning."
#0 verbs of the whole circuit: "is", "use", "preserving"
#1 nominal "Your objective": head "objective", other words "Your"
#2 clause: form declarative; verb "is"; subject #1 "Your objective"
#3 relation marked "to": from #2 (verb "is") to #4 (verb "use")
#4 clause: form nonfinite; verb "use"; complement #6 "eloquent and sophisticated expressions"
#5 nominal "eloquent": head "eloquent"
#6 coordination "and" joins #5 "eloquent" | #7 "sophisticated expressions"
#7 nominal "sophisticated expressions": head "expressions", other words "sophisticated"
#8 relation marked "while": from #4 (verb "use") to #9 (verb "preserving")
#9 clause: form nonfinite; verb "preserving"; complement #10 "the original meaning"
#10 nominal "the original meaning": head "meaning", other words "the" "original"
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8","L8","L8"]
local: pWrong 0.83; #5 p=0.65 wrong L3 'eloquent' an adjective held as a nominal; it is a modifier of "expressions" | #6 p=0.83 wrong L3 'and' the coordination joins two adjectives "eloquent" and "sophisticated", not two nominals | #7 p=0.70 wrong L3 'sophisticated' an adjective held as a nominal word; it is a modifier of "expressions"


#### s535 (real, 6 words)
"C. Earth's continents became separated."
#0 verbs of the whole circuit: "became", "separated"
#1 nominal "C": head "C"
#2 nominal "Earth": head "Earth"
#3 relation marked "'s": from #4 "continents" to #2 "Earth"
#4 nominal "continents": head "continents"
#5 clause: form declarative; verb "became"; subject #4 "continents"
#6 clause: form nonfinite; verb "separated"
#7 relation with no marker: from #5 (verb "became") to #6 (verb "separated")
#8 relation with no marker: from #5 (verb "became") to #1 "C"
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8"]
local: pWrong 0.95; #0 p=0.51 wrong L1 'separated' is no verb here; it is a predicate adjective after "became" | #6 p=0.95 wrong L1 'separated' is no verb here; it is a predicate adjective after "became" | #7 p=0.91 wrong L3 'separated' a predicate adjective is not a clause; it should be a clause modifier of #5


#### s487 (real, 22 words)
"If we take this step, we can confidently anticipate a reversal in this recent trend of decreasing sales and return to profitability.\""
#0 verbs of the whole circuit: "take", "anticipate"
#1 relation marked "If": from #6 (verb "anticipate") to #3 (verb "take")
#2 nominal "we": head "we"
#3 clause: form declarative; verb "take"; subject #2 "we"; complement #4 "this step"
#4 nominal "this step": head "step", other words "this"
#5 nominal "we": head "we"
#6 clause: form declarative; verb "anticipate"; auxiliary "can"; subject #5 "we"; complement #7 "a reversal"; modifier "confidently"
#7 nominal "a reversal": head "reversal", other words "a"
#8 relation marked "in": from #6 (verb "anticipate") to #9 "this recent trend"
#9 nominal "this recent trend": head "trend", other words "this" "recent"
#10 relation marked "of": from #9 "this recent trend" to #12 "decreasing sales and return"
#11 nominal "decreasing sales": head "sales", other words "decreasing"
#12 coordination "and" joins #11 "decreasing sales" | #13 "return"
#13 nominal "return": head "return"
#14 relation marked "to": from #13 "return" to #15 "profitability"
#15 nominal "profitability": head "profitability"
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8"]
local: pWrong 1.00; #0 p=0.86 wrong L5 'return' the verb is missing


#### s307 (real, 2 words)
"Permafrost thawing"
#0 verbs of the whole circuit: "thawing"
#1 nominal "Permafrost": head "Permafrost"
#2 clause: form declarative; verb "thawing"; subject #1 "Permafrost"
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8"]
local: pWrong 0.93; #2 p=0.93 wrong L1 'thawing' an -ing word after a noun is a nonfinite clause, not a finite declarative
other circuit (L1): only here: 0-0 head @0 / 1-1 verb @1 / clause 1 form declarative / clause 1 subject 0 || only there: 0-0 verb @0 / 1-1 head @1 / clause 0 complement 1 / clause 0 form imperative

# local YES, DeepSeek rejected (96)

#### s503 (real, 34 words)
"The Magnavox Odyssey being released in 1972, also suffered from bad timing as just after a year of its release, the 1973 oil crisis happened and the economy threw into a recession with stagflation"
#0 verbs of the whole circuit: "released", "suffered", "happened", "threw"
#1 nominal "The Magnavox Odyssey": head "Odyssey", other words "The" "Magnavox"
#2 clause: form declarative; verb "released"; auxiliary "being"; subject #1 "The Magnavox Odyssey"
#3 relation marked "in": from #2 (verb "released") to #4 "1972"
#4 nominal "1972": head "1972"
#5 clause: form nonfinite; verb "suffered"; modifier "also"
#6 relation marked "from": from #5 (verb "suffered") to #7 "bad timing"
#7 nominal "bad timing": head "timing", other words "bad"
#8 relation marked "as just after": from #5 (verb "suffered") to #9 "a year"
#9 nominal "a year": head "year", other words "a"
#10 relation marked "of": from #9 "a year" to #11 "its release"
#11 nominal "its release": head "release", other words "its"
#12 nominal "the 1973 oil crisis": head "crisis", other words "the" "1973" "oil"
#13 clause: form declarative; verb "happened"; subject #12 "the 1973 oil crisis"
#14 coordination "and" joins #13 (verb "happened") | #16 (verb "threw")
#15 nominal "the economy": head "economy", other words "the"
#16 clause: form declarative; verb "threw"; subject #15 "the economy"
#17 relation marked "into": from #16 (verb "threw") to #18 "a recession"
#18 nominal "a recession": head "recession", other words "a"
#19 relation marked "with": from #18 "a recession" to #20 "stagflation"
#20 nominal "stagflation": head "stagflation"
#21 relation with no marker: from #5 (verb "suffered") to #14 "happened and … threw"
DeepSeek: L1 'main clause 'suffered' written nonfinite; participial 'being released' as declarative' votes ["L1"]
local: pWrong 0.36; 
other circuit (L8): only here: clause 3 form declarative / clause 3 subject 0 / clause 7 form nonfinite || only there: clause 3 form nonfinite / clause 7 form declarative / clause 7 subject 0 / relation (0>3) from 0 / relation (0>3) to 3

#### s195 (nlu, 53 words)
"For those employees whose salary is in the range of 8000 and 12000 and commission is not null or department number does not equal to 40, show me about the distribution of job_id and the average of salary , and group by attribute job_id in a bar chart, display in ascending by the Y."
#0 verbs of the whole circuit: "is", "is", "equal", "show", "group", "display"
#1 relation marked "For": from #18 (verb "show") to #2 "those employees"
#2 nominal "those employees": head "employees", other words "those"
#3 nominal "whose salary": head "salary", other words "whose"
#4 clause: form declarative; verb "is"; subject #3 "whose salary"
#5 relation marked "in": from #4 (verb "is") to #6 "the range"
#6 nominal "the range": head "range", other words "the"
#7 relation marked "of": from #6 "the range" to #8 "8000"
#8 nominal "8000": head "8000"
#9 coordination "and or" joins #4 (verb "is") | #13 (verb "is") | #15 (verb "equal")
#10 nominal "12000": head "12000"
#11 coordination "and" joins #10 "12000" | #12 "commission"
#12 nominal "commission": head "commission"
#13 clause: form declarative; verb "is"; negation "not"; subject #11 "12000 and commission"; modifier "null"
#14 nominal "department number": head "number", other words "department"
#15 clause: form declarative; verb "equal"; auxiliary "does"; negation "not"; subject #14 "department number"
#16 relation marked "to": from #15 (verb "equal") to #17 "40"
#17 nominal "40": head "40"
#18 clause: form imperative; verb "show"; complement #19 "me"
#19 nominal "me": head "me"
#20 relation marked "about": from #18 (verb "show") to #24 "the distribution … and the average"
#21 nominal "the distribution": head "distribution", other words "the"
#22 relation marked "of": from #21 "the distribution" to #23 "job_id"
#23 nominal "job_id": head "job_id"
#24 coordination "and" joins #21 "the distribution" | #25 "the average"
#25 nominal "the average": head "average", other words "the"
#26 relation marked "of": from #25 "the average" to #27 "salary"
#27 nominal "salary": head "salary"
#28 coordination "and" joins #18 (verb "show") | #29 (verb "group")
#29 clause: form imperative; verb "group"
#30 relation marked "by": from #29 (verb "group") to #31 "attribute job_id"
#31 nominal "attribute job_id": head "job_id", other words "attribute"
#32 relation marked "in": from #29 (verb "group") to #33 "a bar chart"
#33 nominal "a bar chart": head "chart", other words "a" "bar"
#34 clause: form imperative; verb "display"
#35 relation marked "in": from #34 (verb "display") to #36 "ascending"
#36 nominal "ascending": head "ascending"
#37 relation marked "by": from #34 (verb "display") to #38 "the Y"
#38 nominal "the Y": head "Y", other words "the"
#39 relation with no marker: from #2 "those employees" to #9 "is … and … is not null or … does not equal"
DeepSeek: L3 '12000 and commission' are one subject; 'commission' alone is the subject votes ["L3"]
local: pWrong 0.77; #9 p=0.77 wrong L3 'and or' the conjunctions are merged into one; "and" and "or" are separate coordinations
other circuit (L8): only here: 11-11 conjunction @[15+21+5] / 13-13 conjunction @[12+14] / 38-38 conjunction @[26+39] / 41-41 dependent @41 / 42-42 head @41 / 9-9 marker @(7>10) / clause 15 subject [12+14] / coordination [12+14] conjunct 12 / coordination [12+14] conjunct 14 / coordination [26+39] conjunct 26 / coordination [26+39] conjunct 39 / relation (7>10) from 7 / relation (7>10) to 10 || only there: 11-11 conjunction @[10+12] / 13-13 conjunction @[15+21+5] / 38-38 conjunction @[26+39+47] / 41-41 head @41 / 42-42 dependent @41 / 9-9 marker @(7>[10+12]) / clause 15 subject 14 / coordination [10+12] conjunct 10 / coordination [10+12] conjunct 12 / coordination [26+39+47] conjunct 26 / coordination [26+39+47] conjunct 39 / coordination [26+39+47] conjunct 47 / relation (7>[10+12]) from 7 / relation (7>[10+12]) to [10+12]

#### s138 (nlu, 12 words)
"which things should i do when i visit the yellowstone national park"
#0 verbs of the whole circuit: "do", "visit"
#1 nominal "which things": head "things", other words "which"
#2 clause: form interrogative; verb "do"; auxiliary "should"; subject #3 "i"; complement #1 "which things"
#3 nominal "i": head "i"
#4 relation marked "when": from #2 (verb "do") to #6 (verb "visit")
#5 nominal "i": head "i"
#6 clause: form declarative; verb "visit"; subject #5 "i"; complement #7 "the yellowstone"; complement #8 "national park"
#7 nominal "the yellowstone": head "yellowstone", other words "the"
#8 nominal "national park": head "park", other words "national"
DeepSeek: L3 'the yellowstone national park' is one name, split into two complements votes ["L3"]
local: pWrong 0.45; 
other circuit (L8): only here: 10-10 dependent @10 / 11-11 head @10 / 9-9 head @8 / clause 7 complement 10 || only there: 10-10 dependent @8 / 11-11 head @8 / 9-9 dependent @8

#### s349 (real, 4 words)
"\"Today's Profit\",\n  \"totalProfit\":"
#0 verbs of the whole circuit: "'s"
#1 nominal "Today": head "Today"
#2 clause: form declarative; verb "'s"; subject #1 "Today"; complement #3 "Profit"; modifier "totalProfit"
#3 nominal "Profit": head "Profit"
DeepSeek: L1 'Today's Profit' — "'s" written as a declarative verb where it marks possession votes ["L1"]
local: pWrong 0.27; 
other circuit (L8): only here: 0-0 head @0 / 1-1 verb @1 / 2-2 head @2 / 3-3 modifier @1 / clause 1 complement 2 / clause 1 form declarative / clause 1 subject 0 || only there: 0-2 head @0 / 3-3 head @3 / clause (0) complement 0 / clause (0) form fragment / relation (0>3) from 0 / relation (0>3) to 3

#### s134 (nlu, 13 words)
"What is the relationship between Team_ID and School_ID , and group by attribute ACC_Road?"
#0 verbs of the whole circuit: "is"
#1 nominal "What": head "What"
#2 clause: form interrogative; verb "is"; subject #8 "the relationship … and group"; complement #1 "What"
#3 nominal "the relationship": head "relationship", other words "the"
#4 relation marked "between": from #3 "the relationship" to #6 "Team_ID and School_ID"
#5 nominal "Team_ID": head "Team_ID"
#6 coordination "and" joins #5 "Team_ID" | #7 "School_ID"
#7 nominal "School_ID": head "School_ID"
#8 coordination "and" joins #3 "the relationship" | #9 "group"
#9 nominal "group": head "group"
#10 relation marked "by": from #9 "group" to #11 "attribute ACC_Road"
#11 nominal "attribute ACC_Road": head "ACC_Road", other words "attribute"
DeepSeek: L5 'and group by': 'group' is a nominal, not an imperative verb votes ["L5"]
local: pWrong 0.75; #0 p=0.75 wrong L5 'group' the verb is missing from the list
other circuit (L8): only here: 11-11 dependent @11 / 12-12 head @11 / 8-8 conjunction @[2+9] / 9-9 head @9 / clause 1 subject [2+9] / coordination [2+9] conjunct 2 / coordination [2+9] conjunct 9 || only there: 11-11 head @11 / 12-12 dependent @11 / 8-8 conjunction @[1+9] / 9-9 verb @9 / clause 1 subject 2 / clause 9 form imperative / coordination [1+9] conjunct 1 / coordination [1+9] conjunct 9

#### s346 (real, 4 words)
"\"Add Trading Funds\",\n  \"AITradeSubFunds\":"
#0 verbs of the whole circuit: "Add"
#1 clause: form imperative; verb "Add"; complement #2 "Trading Funds"; modifier "AITradeSubFunds"
#2 nominal "Trading Funds": head "Funds", other words "Trading"
DeepSeek: L3 'AITradeSubFunds' is a modifier of 'Add', but it is a separate label votes ["L3"]
local: pWrong 0.04; 
other circuit (L8): only here: 3-3 modifier @0 || only there: 3-3 head @3 / clause 0 complement 3

#### s199 (nlu, 53 words)
"For those employees whose salary is in the range of 8000 and 12000 and commission is not null or department number does not equal to 40, show me about the distribution of job_id and the average of salary , and group by attribute job_id in a bar chart, display in ascending by the Y."
#0 verbs of the whole circuit: "is", "is", "equal", "show", "group", "display"
#1 relation marked "For": from #18 (verb "show") to #2 "those employees"
#2 nominal "those employees": head "employees", other words "those"
#3 nominal "whose salary": head "salary", other words "whose"
#4 clause: form declarative; verb "is"; subject #3 "whose salary"
#5 relation marked "in": from #4 (verb "is") to #6 "the range"
#6 nominal "the range": head "range", other words "the"
#7 relation marked "of": from #6 "the range" to #8 "8000"
#8 nominal "8000": head "8000"
#9 coordination "and or" joins #4 (verb "is") | #13 (verb "is") | #15 (verb "equal")
#10 nominal "12000": head "12000"
#11 coordination "and" joins #10 "12000" | #12 "commission"
#12 nominal "commission": head "commission"
#13 clause: form declarative; verb "is"; negation "not"; subject #11 "12000 and commission"; modifier "null"
#14 nominal "department number": head "number", other words "department"
#15 clause: form declarative; verb "equal"; auxiliary "does"; negation "not"; subject #14 "department number"
#16 relation marked "to": from #15 (verb "equal") to #17 "40"
#17 nominal "40": head "40"
#18 clause: form imperative; verb "show"; complement #19 "me"
#19 nominal "me": head "me"
#20 relation marked "about": from #18 (verb "show") to #24 "the distribution … and the average"
#21 nominal "the distribution": head "distribution", other words "the"
#22 relation marked "of": from #21 "the distribution" to #23 "job_id"
#23 nominal "job_id": head "job_id"
#24 coordination "and" joins #21 "the distribution" | #25 "the average"
#25 nominal "the average": head "average", other words "the"
#26 relation marked "of": from #25 "the average" to #27 "salary"
#27 nominal "salary": head "salary"
#28 coordination "and" joins #18 (verb "show") | #29 (verb "group")
#29 clause: form imperative; verb "group"
#30 relation marked "by": from #29 (verb "group") to #31 "attribute job_id"
#31 nominal "attribute job_id": head "job_id", other words "attribute"
#32 relation marked "in": from #29 (verb "group") to #33 "a bar chart"
#33 nominal "a bar chart": head "chart", other words "a" "bar"
#34 clause: form imperative; verb "display"
#35 relation marked "in": from #34 (verb "display") to #36 "ascending"
#36 nominal "ascending": head "ascending"
#37 relation marked "by": from #36 "ascending" to #38 "the Y"
#38 nominal "the Y": head "Y", other words "the"
#39 relation with no marker: from #2 "those employees" to #9 "is … and … is not null or … does not equal"
DeepSeek: L3 '8000 and 12000 and commission': 'commission' made a conjunct of '12000' votes ["L3"]
local: pWrong 0.39; 
other circuit (L8): only here: 11-11 conjunction @[15+21+5] / 13-13 conjunction @[12+14] / 38-38 conjunction @[26+39] / 41-41 dependent @41 / 42-42 head @41 / 50-50 marker @(49>51) / 9-9 marker @(7>10) / clause 15 subject [12+14] / coordination [12+14] conjunct 12 / coordination [12+14] conjunct 14 / coordination [26+39] conjunct 26 / coordination [26+39] conjunct 39 / relation (49>51) from 49 / relation (49>51) to 51 / relation (7>10) from 7 / relation (7>10) to 10 || only there: 11-11 conjunction @[10+12] / 13-13 conjunction @[15+21+5] / 38-38 conjunction @[26+39+47] / 41-41 head @41 / 42-42 dependent @41 / 50-50 marker @(47>51) / 9-9 marker @(7>[10+12]) / clause 15 subject 14 / coordination [10+12] conjunct 10 / coordination [10+12] conjunct 12 / coordination [26+39+47] conjunct 26 / coordination [26+39+47] conjunct 39 / coordination [26+39+47] conjunct 47 / relation (47>51) from 47 / relation (47>51) to 51 / relation (7>[10+12]) from 7 / relation (7>[10+12]) to [10+12]

#### s276 (nlu, 7 words)
"alexa please send an email to mom"
#0 verbs of the whole circuit: "send"
#1 nominal "alexa": head "alexa"
#2 clause: form imperative; verb "send"; complement #1 "alexa"; complement #3 "an email"; discourse "please"
#3 nominal "an email": head "email", other words "an"
#4 relation marked "to": from #2 (verb "send") to #5 "mom"
#5 nominal "mom": head "mom"
DeepSeek: L3 'alexa' is held as a complement of 'send'; it is a form of address votes ["L3"]
local: pWrong 0.52; #2 p=0.52 wrong L3 'alexa' a name addressed to the listener is held as a complement; it should be discourse
other circuit (L8): only here: clause 1 complement 0 || only there: clause (0) complement 0 / clause (0) form fragment

#### s416 (real, 18 words)
"According to Hsee and Rottenstreich (2004), what is the difference between valuation by emotion and valuation by calculation?"
#0 verbs of the whole circuit: "is"; 1 fragment clause with no verb
#1 relation marked "According to": from #16 (fragment: "") to #3 "Hsee and Rottenstreich 2004"
#2 nominal "Hsee": head "Hsee"
#3 coordination "and" joins #2 "Hsee" | #4 "Rottenstreich 2004"
#4 nominal "Rottenstreich 2004": head "Rottenstreich (2004"
#5 nominal "what": head "what"
#6 clause: form interrogative; verb "is"; subject #7 "the difference"; complement #5 "what"
#7 nominal "the difference": head "difference", other words "the"
#8 relation marked "between": from #7 "the difference" to #9 "valuation"
#9 nominal "valuation": head "valuation"
#10 relation marked "by": from #7 "the difference" to #12 "emotion and valuation"
#11 nominal "emotion": head "emotion"
#12 coordination "and" joins #11 "emotion" | #13 "valuation"
#13 nominal "valuation": head "valuation"
#14 relation marked "by": from #12 "emotion and valuation" to #15 "calculation"
#15 nominal "calculation": head "calculation"
#16 clause: form fragment
DeepSeek: L3 'and' joins 'emotion' with 'valuation' instead of the two 'valuation' phrases votes ["L3"]
local: pWrong 0.00; #10 p=0.92 wrong L3 'by' the relation starts at the wrong end; "by emotion" modifies "valuation" (#9), not "the difference" (#7) | #14 p=0.76 wrong L3 'by' the relation starts at the wrong end; "by calculation" modifies "valuation" (#13), not the coordination (#12)
other circuit (L8): only here: 0-1 marker @(()>[2+4]) / 10-10 marker @(8>11) / 12-12 marker @(8>[13+15]) / 14-14 conjunction @[13+15] / 16-16 marker @([13+15]>17) / 4-5 head @4 / clause () form fragment / coordination [13+15] conjunct 13 / coordination [13+15] conjunct 15 / relation (()>[2+4]) from () / relation (()>[2+4]) to [2+4] / relation (8>11) from 8 / relation (8>11) to 11 / relation (8>[13+15]) from 8 / relation (8>[13+15]) to [13+15] / relation ([13+15]>17) from [13+15] / relation ([13+15]>17) to 17 || only there: 0-1 marker @(7>[2+4]) / 10-10 marker @(8>[11+15]) / 12-12 marker @(11>13) / 14-14 conjunction @[11+15] / 16-16 marker @(15>17) / 4-4 head @4 / 5-5 head @5 / coordination [11+15] conjunct 11 / coordination [11+15] conjunct 15 / relation (11>13) from 11 / relation (11>13) to 13 / relation (15>17) from 15 / relation (15>17) to 17 / relation (2>5) from 2 / relation (2>5) to 5 / relation (7>[2+4]) from 7 / relation (7>[2+4]) to [2+4] / relation (8>[11+15]) from 8 / relation (8>[11+15]) to [11+15]

#### s368 (real, 2 words)
"B. product"
#0 verbs of the whole circuit: none; 1 fragment clause with no verb
#1 nominal "B": head "B"
#2 clause: form fragment; modifier "product"
#3 relation with no marker: from #2 (fragment: "product") to #1 "B"
DeepSeek: L3 'product' is held as a modifier, not a nominal item votes ["L3"]
local: pWrong 0.36; 
other circuit (L8): only here: 1-1 modifier @1 / clause 1 form fragment / relation (1>0) from 1 / relation (1>0) to 0 || only there: 1-1 head @1 / clause (1) complement 1 / clause (1) form fragment / relation ((1)>0) from (1) / relation ((1)>0) to 0

#### s589 (real, 6 words)
"When are most people Bare feet"
#0 verbs of the whole circuit: "are"
#1 clause: form interrogative; verb "are"; subject #2 "most people Bare feet"; modifier "When"
#2 nominal "most people Bare feet": head "feet", other words "most" "people" "Bare"
DeepSeek: L3 'most people' and 'Bare feet' merged into one nominal headed 'feet' votes ["L3"]
local: pWrong 0.11; 
other circuit (L8): only here: 3-3 dependent @2 / 4-4 dependent @2 / 5-5 head @2 || only there: 3-3 head @2 / 4-4 dependent @4 / 5-5 head @4 / clause 0 complement 4

#### s304 (nlu, 9 words)
"what we got in that meeting which held yesterday"
#0 verbs of the whole circuit: "got", "held"
#1 nominal "what": head "what"
#2 nominal "we": head "we"
#3 clause: form declarative; verb "got"; subject #2 "we"; complement #1 "what"
#4 relation marked "in": from #3 (verb "got") to #5 "that meeting"
#5 nominal "that meeting": head "meeting", other words "that"
#6 nominal "which": head "which"
#7 clause: form interrogative; verb "held"; subject #6 "which"; modifier "yesterday"
#8 relation with no marker: from #7 (verb "held") to #3 (verb "got")
DeepSeek: L1 'which held yesterday' written interrogative; it is a declarative relative clause votes ["L1"]
local: pWrong 0.76; #7 p=0.76 wrong L1 'held' a relative clause written as interrogative; it is declarative
other circuit (L8): only here: 6-6 head @6 / clause 7 form interrogative / clause 7 subject 6 / relation (7>2) from 7 / relation (7>2) to 2 || only there: 6-6 marker @(4>7) / clause 7 form nonfinite / relation (4>7) from 4 / relation (4>7) to 7

#### s594 (real, 10 words)
"Stanley biked at 10 miles per hour for 2.5 hours."
#0 verbs of the whole circuit: none; 1 fragment clause with no verb
#1 nominal "Stanley biked": head "biked", other words "Stanley"
#2 relation marked "at": from #1 "Stanley biked" to #3 "10 miles"
#3 nominal "10 miles": head "miles", other words "10"
#4 relation marked "per": from #3 "10 miles" to #5 "hour"
#5 nominal "hour": head "hour"
#6 relation marked "for": from #8 (fragment: "Stanley biked") to #7 "2.5 hours"
#7 nominal "2.5 hours": head "hours", other words "2.5"
#8 clause: form fragment; complement #1 "Stanley biked"
DeepSeek: L5 'biked' held as a nominal head, no clause has it as verb votes ["L5"]
local: pWrong 0.00; 
other circuit (L8): only here: 0-0 dependent @0 / 1-1 head @0 / 2-2 marker @(0>3) / 7-7 marker @((0)>8) / clause (0) complement 0 / clause (0) form fragment / relation ((0)>8) from (0) / relation ((0)>8) to 8 / relation (0>3) from 0 / relation (0>3) to 3 || only there: 0-0 head @0 / 1-1 verb @1 / 2-2 marker @(1>3) / 7-7 marker @(1>8) / clause 1 form declarative / clause 1 subject 0 / relation (1>3) from 1 / relation (1>3) to 3 / relation (1>8) from 1 / relation (1>8) to 8

#### s220 (nlu, 36 words)
"For those employees who do not work in departments with managers that have ids between 100 and 200, draw a bar chart about the distribution of phone_number and manager_id , and order by the bars in ascending."
#0 verbs of the whole circuit: "work", "have", "draw", "order"
#1 relation marked "For": from #4 (verb "work") to #2 "those employees"
#2 nominal "those employees": head "employees", other words "those"
#3 nominal "who": head "who"
#4 clause: form declarative; verb "work"; auxiliary "do"; negation "not"; subject #3 "who"
#5 relation marked "in": from #4 (verb "work") to #6 "departments"
#6 nominal "departments": head "departments"
#7 relation marked "with": from #6 "departments" to #8 "managers"
#8 nominal "managers": head "managers"
#9 relation marked "that": from #8 "managers" to #10 (verb "have")
#10 clause: form declarative; verb "have"; complement #11 "ids"
#11 nominal "ids": head "ids"
#12 relation marked "between": from #10 (verb "have") to #14 "100 and 200"
#13 nominal "100": head "100"
#14 coordination "and" joins #13 "100" | #15 "200"
#15 nominal "200": head "200"
#16 clause: form imperative; verb "draw"; complement #17 "a bar chart"
#17 nominal "a bar chart": head "chart", other words "a" "bar"
#18 relation marked "about": from #17 "a bar chart" to #19 "the distribution"
#19 nominal "the distribution": head "distribution", other words "the"
#20 relation marked "of": from #19 "the distribution" to #22 "phone_number and manager_id"
#21 nominal "phone_number": head "phone_number"
#22 coordination "and" joins #21 "phone_number" | #23 "manager_id"
#23 nominal "manager_id": head "manager_id"
#24 coordination "and" joins #16 (verb "draw") | #25 (verb "order")
#25 clause: form imperative; verb "order"
#26 relation marked "by": from #25 (verb "order") to #27 "the bars"
#27 nominal "the bars": head "bars", other words "the"
#28 relation marked "in": from #25 (verb "order") to #29 "ascending"
#29 nominal "ascending": head "ascending"
DeepSeek: L3 'For those employees' starts at 'work', not 'draw' votes ["L3"]
local: pWrong undefined; 
other circuit (L8): only here: 0-0 marker @(4>1) / 14-14 marker @(12>[15+17]) / 3-3 head @3 / 34-34 marker @(30>35) / clause 4 subject 3 / relation (12>[15+17]) from 12 / relation (12>[15+17]) to [15+17] / relation (30>35) from 30 / relation (30>35) to 35 / relation (4>1) from 4 / relation (4>1) to 1 || only there: 0-0 marker @(18>1) / 14-14 marker @(13>[15+17]) / 3-3 marker @(1>4) / 34-34 marker @(32>35) / relation (13>[15+17]) from 13 / relation (13>[15+17]) to [15+17] / relation (18>1) from 18 / relation (18>1) to 1 / relation (1>4) from 1 / relation (1>4) to 4 / relation (32>35) from 32 / relation (32>35) to 35

#### s070 (nlu, 3 words)
"open google keep"
#0 verbs of the whole circuit: "open", "keep"
#1 clause: form imperative; verb "open"; complement #2 "google"
#2 nominal "google": head "google"
#3 clause: form imperative; verb "keep"
DeepSeek: L1 'keep' is written as a verb, but 'google keep' is one name votes ["L1"]
local: pWrong 0.37; 
other circuit (L8): only here: 1-1 head @1 / 2-2 verb @2 / clause 2 form imperative || only there: 1-1 dependent @1 / 2-2 head @1

#### s139 (nlu, 12 words)
"Plot date of transaction by mean share count as a trend line"
#0 verbs of the whole circuit: "Plot", "mean"
#1 clause: form imperative; verb "Plot"; complement #2 "date"
#2 nominal "date": head "date"
#3 relation marked "of": from #2 "date" to #4 "transaction"
#4 nominal "transaction": head "transaction"
#5 relation marked "by": from #1 (verb "Plot") to #6 (verb "mean")
#6 clause: form nonfinite; verb "mean"; complement #7 "share count"
#7 nominal "share count": head "count", other words "share"
#8 relation marked "as": from #6 (verb "mean") to #9 "a trend line"
#9 nominal "a trend line": head "line", other words "a" "trend"
DeepSeek: L1 'mean' is written as a verb; it modifies 'share count' votes ["L1"]
local: pWrong 0.24; 
other circuit (L8): only here: 4-4 marker @(0>5) / 5-5 verb @5 / 6-6 dependent @6 / 7-7 head @6 / 8-8 marker @(5>9) / clause 5 complement 6 / clause 5 form nonfinite / relation (0>5) from 0 / relation (0>5) to 5 / relation (5>9) from 5 / relation (5>9) to 9 || only there: 4-4 marker @(1>5) / 5-5 dependent @5 / 6-6 dependent @5 / 7-7 head @5 / 8-8 marker @(0>9) / relation (0>9) from 0 / relation (0>9) to 9 / relation (1>5) from 1 / relation (1>5) to 5

#### s593 (real, 7 words)
"Please respond in less than 6 sentences."
#0 verbs of the whole circuit: "respond"
#1 clause: form imperative; verb "respond"; complement #2 "less … sentences"; modifier "in"; discourse "Please"
#2 nominal "less … sentences": head "sentences", other words "less"
#3 relation marked "than": from #2 "less … sentences" to #4 "6"
#4 nominal "6": head "6"
DeepSeek: L3 'in' is a linking word, held as a clause modifier votes ["L3"]
local: pWrong 0.00; #1 p=0.92 wrong L3 'in' a linking word held as a modifier
other circuit (L8): only here: 2-2 modifier @0 / 3-3 dependent @3 / 5-5 head @5 / 6-6 head @3 / clause 0 complement 3 || only there: 2-2 marker @(0>3) / 3-3 head @3 / 5-5 dependent @5 / 6-6 head @5 / relation (0>3) from 0 / relation (0>3) to 3

#### s354 (real, 1 words)
"pass"
#0 verbs of the whole circuit: none; 1 fragment clause with no verb
#1 nominal "pass": head "pass"
#2 clause: form fragment; complement #1 "pass"
DeepSeek: L1 'pass' held as a noun in a fragment; command lost votes ["L1","L1","L1"]
local: pWrong 0.49; 
other circuit (L8): only here: 0-0 head @0 / clause (0) complement 0 / clause (0) form fragment || only there: 0-0 verb @0 / clause 0 form imperative

#### s295 (nlu, 8 words)
"alexa please save the current song to favorites"
#0 verbs of the whole circuit: "save"
#1 nominal "alexa": head "alexa"
#2 clause: form imperative; verb "save"; complement #1 "alexa"; complement #3 "the current song"; discourse "please"
#3 nominal "the current song": head "song", other words "the" "current"
#4 relation marked "to": from #2 (verb "save") to #5 "favorites"
#5 nominal "favorites": head "favorites"
DeepSeek: L3 'alexa' held as complement of 'save' instead of address votes ["L3"]
local: pWrong 0.27; 
other circuit (L8): only here: clause 1 complement 0 || only there: clause (0) complement 0 / clause (0) form fragment

#### s057 (nlu, 5 words)
"So what do you have?"
#0 verbs of the whole circuit: "have"
#1 clause: form interrogative; verb "have"; auxiliary "do"; subject #3 "you"; complement #2 "what"; modifier "So"
#2 nominal "what": head "what"
#3 nominal "you": head "you"
DeepSeek: L3 'So' is a discourse word but held as a clause modifier votes ["L3"]
local: pWrong 0.42; 
other circuit (L8): only here: 0-0 modifier @0 || only there: 0-0 discourse @0

#### s518 (real, 29 words)
"To a sample of technical calcium carbide weighing 460.0 g and containing 19.45% inert impurities, a sample of aluminum carbide was added, mixed and dissolved in hydrobromic acid."
#0 verbs of the whole circuit: "weighing", "containing", "added", "dissolved"
#1 relation marked "To": from #13 (verb "added") to #2 "a sample"
#2 nominal "a sample": head "sample", other words "a"
#3 relation marked "of": from #2 "a sample" to #4 "technical calcium carbide"
#4 nominal "technical calcium carbide": head "carbide", other words "technical" "calcium"
#5 clause: form nonfinite; verb "weighing"; complement #6 "460.0 g"
#6 nominal "460.0 g": head "g", other words "460.0"
#7 coordination "and" joins #5 (verb "weighing") | #8 (verb "containing")
#8 clause: form nonfinite; verb "containing"; complement #9 "19.45 % inert impurities"
#9 nominal "19.45 % inert impurities": head "impurities", other words "19.45" "%" "inert"
#10 nominal "a sample": head "sample", other words "a"
#11 relation marked "of": from #10 "a sample" to #12 "aluminum carbide"
#12 nominal "aluminum carbide": head "carbide", other words "aluminum"
#13 clause: form declarative; verb "added"; auxiliary "was"; modifier "mixed"
#14 coordination "and" joins #13 (verb "added") | #15 (verb "dissolved")
#15 clause: form declarative; verb "dissolved"
#16 relation marked "in": from #15 (verb "dissolved") to #17 "hydrobromic acid"
#17 nominal "hydrobromic acid": head "acid", other words "hydrobromic"
#18 relation with no marker: from #2 "a sample" to #7 "weighing … and containing"
#19 relation with no marker: from #9 "19.45 % inert impurities" to #10 "a sample"
DeepSeek: L5 'mixed' held as a modifier; no clause has it as a verb votes ["L5"]
local: pWrong 0.79; #0 p=0.65 wrong L5 'mixed' the verb is missing | #13 p=0.68 wrong L5 'mixed' a verb held as a modifier
other circuit (L8): only here: 23-23 modifier @21 / 24-24 conjunction @[21+25] / coordination [21+25] conjunct 21 / coordination [21+25] conjunct 25 / relation (12>16) from 12 / relation (12>16) to 16 / relation (1>[11+7]) from 1 / relation (1>[11+7]) to [11+7] || only there: 23-23 verb @23 / 24-24 conjunction @[21+23+25] / clause 21 subject 16 / clause 23 form declarative / coordination [21+23+25] conjunct 21 / coordination [21+23+25] conjunct 23 / coordination [21+23+25] conjunct 25 / relation (4>[11+7]) from 4 / relation (4>[11+7]) to [11+7]

#### s290 (nlu, 7 words)
"have a bucket hang off the fence"
#0 verbs of the whole circuit: "have", "hang"
#1 clause: form imperative; verb "have"
#2 nominal "a bucket": head "bucket", other words "a"
#3 clause: form nonfinite; verb "hang"; subject #2 "a bucket"; complement #4 "the fence"; modifier "off"
#4 nominal "the fence": head "fence", other words "the"
#5 relation with no marker: from #1 (verb "have") to #3 (verb "hang")
DeepSeek: L3 'off the fence': 'off' is a marker, held as a clause modifier votes ["L8","L3","L3"]
local: pWrong 0.21; 
other circuit (L8): only here: 4-4 modifier @3 / clause 3 complement 5 || only there: 4-4 marker @(3>5) / relation (3>5) from 3 / relation (3>5) to 5

#### s059 (nlu, 5 words)
"Why is my payment pending?"
#0 verbs of the whole circuit: "pending"
#1 clause: form interrogative; verb "pending"; auxiliary "is"; subject #2 "my payment"; modifier "Why"
#2 nominal "my payment": head "payment", other words "my"
DeepSeek: L1 "'is' is the only verb, but written as auxiliary with 'pending' as verb" votes ["L1","L1","L1"]
local: pWrong 0.55; #1 p=0.55 wrong L1 'is' an auxiliary held while the main verb "pending" stands elsewhere; "is" is the verb and "pending" is a clause modifier
other circuit (L8): only here: 1-1 auxiliary @0 / 4-4 verb @0 || only there: 1-1 verb @0 / 4-4 modifier @0

#### s299 (nlu, 9 words)
"Show all the show me all the installed apps."
#0 verbs of the whole circuit: "Show"
#1 clause: form imperative; verb "Show"; complement #2 "all the show me"
#2 nominal "all the show me": head "show", other words "all" "the" "me"
#3 nominal "all the installed apps": head "apps", other words "all" "the" "installed"
#4 relation with no marker: from #2 "all the show me" to #3 "all the installed apps"
DeepSeek: L5 the second 'show' is a command verb, held as a nominal head. votes ["L5"]
local: pWrong 0.53; #2 p=0.53 wrong L3 'me' a pronoun held as a nominal word; "show me" is a clause with "me" as complement
other circuit (L8): only here: 4-4 dependent @1 / relation (1>5) from 1 / relation (1>5) to 5 || only there: 4-4 head @4 / clause 0 complement 5 / relation (1>4) from 1 / relation (1>4) to 4

#### s498 (real, 28 words)
"First, repeat \"Could you give me a short summary of The Lord of the Rings that is child-friendly?\" word for word without change, then give your answer."
#0 verbs of the whole circuit: "repeat", "give"
#1 clause: form imperative; verb "repeat"; complement #2 "Could you give me a short summary of The Lord of the Rings that is child friendly word"; modifier "First"
#2 nominal "Could you give me a short summary of The Lord of the Rings that is child friendly word": head "Could you give me a short summary of The Lord of the Rings that is child-friendly?" word"
#3 relation marked "for": from #1 (verb "repeat") to #4 "word"
#4 nominal "word": head "word"
#5 relation marked "without": from #4 "word" to #6 "change"
#6 nominal "change": head "change"
#7 coordination "then" joins #1 (verb "repeat") | #8 (verb "give")
#8 clause: form imperative; verb "give"; complement #9 "your answer"
#9 nominal "your answer": head "answer", other words "your"
DeepSeek: L3 first 'word' is inside the quoted nominal head, splitting 'word for word' votes ["L3"]
local: pWrong 0.79; 
other circuit (L8): only here: 2-19 head @2 / 20-20 marker @(0>21) / 22-22 marker @(21>23) / relation (0>21) from 0 / relation (0>21) to 21 / relation (21>23) from 21 / relation (21>23) to 23 || only there: 19-19 head @19 / 2-18 head @2 / 20-20 marker @(19>21) / 22-22 marker @(0>23) / clause 0 complement 19 / relation (0>23) from 0 / relation (0>23) to 23 / relation (19>21) from 19 / relation (19>21) to 21

#### s300 (nlu, 9 words)
"convert eight am manila time to new york time"
#0 verbs of the whole circuit: "convert"
#1 clause: form imperative; verb "convert"; complement #2 "eight am"; complement #3 "manila time"
#2 nominal "eight am": head "am", other words "eight"
#3 nominal "manila time": head "time", other words "manila"
#4 relation marked "to": from #3 "manila time" to #5 "new york time"
#5 nominal "new york time": head "time", other words "new" "york"
DeepSeek: L3 'eight am' and 'manila time' are one time nominal, split votes ["L3"]
local: pWrong 0.08; 
other circuit (L8): only here: 5-5 marker @(3>6) / clause 0 complement 3 / relation (3>6) from 3 / relation (3>6) to 6 || only there: 5-5 marker @(0>6) / relation (0>6) from 0 / relation (0>6) to 6 / relation (1>3) from 1 / relation (1>3) to 3

#### s289 (nlu, 9 words)
"alexa turn off the fan in the master bedroom"
#0 verbs of the whole circuit: "turn"
#1 nominal "alexa": head "alexa"
#2 clause: form imperative; verb "turn"; subject #1 "alexa"; complement #3 "the fan"; modifier "off"
#3 nominal "the fan": head "fan", other words "the"
#4 relation marked "in": from #2 (verb "turn") to #5 "the master bedroom"
#5 nominal "the master bedroom": head "bedroom", other words "the" "master"
DeepSeek: L3 ''alexa' is held as the subject, but it addresses the listener votes ["L3"]
local: pWrong 0.03; #2 p=0.96 wrong L3 'alexa' a name addressed is not the subject
other circuit (L8): only here: 0-0 head @0 / 1-1 verb @1 / 2-2 modifier @1 / 5-5 marker @(1>6) / clause 1 complement 3 / clause 1 form imperative / clause 1 subject 0 / relation (1>6) from 1 / relation (1>6) to 6 || only there: 0-0 discourse @0 / 1-1 verb @0 / 2-2 modifier @0 / 5-5 marker @(0>6) / clause 0 complement 3 / clause 0 form imperative / relation (0>6) from 0 / relation (0>6) to 6

#### s598 (real, 10 words)
"Do not say 'yes' or 'no' throughout your entire response."
#0 verbs of the whole circuit: "say"
#1 clause: form imperative; verb "say"; auxiliary "Do"; negation "not"; complement #3 "yes or no"
#2 nominal "yes": head "yes"
#3 coordination "or" joins #2 "yes" | #4 "no"
#4 nominal "no": head "no"
#5 relation marked "throughout": from #3 "yes or no" to #6 "your entire response"
#6 nominal "your entire response": head "response", other words "your" "entire"
DeepSeek: L3 'throughout your entire response' modifies 'say', not 'yes' or 'no'. votes ["L3"]
local: pWrong 0.21; 
other circuit (L8): only here: 6-6 marker @([3+5]>7) / relation ([3+5]>7) from [3+5] / relation ([3+5]>7) to 7 || only there: 6-6 marker @(0>7) / relation (0>7) from 0 / relation (0>7) to 7

#### s600 (real, 7 words)
"It should be clear, concise, and persuasive."
#0 verbs of the whole circuit: "be"
#1 nominal "It": head "It"
#2 clause: form declarative; verb "be"; auxiliary "should"; subject #1 "It"; complement #4 "concise and persuasive"; modifier "clear"
#3 nominal "concise": head "concise"
#4 coordination "and" joins #3 "concise" | #5 "persuasive"
#5 nominal "persuasive": head "persuasive"
DeepSeek: L3 'clear' is split from 'concise and persuasive'; the three are one coordination. votes ["L3"]
local: pWrong 0.68; #2 p=0.68 wrong L3 'clear' an adjective after "be" held as a modifier; it is a complement
other circuit (L8): only here: 4-4 head @4 / 5-5 conjunction @[4+6] / 6-6 head @6 / clause 1 complement [4+6] / coordination [4+6] conjunct 4 / coordination [4+6] conjunct 6 || only there: 4-4 modifier @1 / 5-5 discourse @1 / 6-6 modifier @1

#### s274 (nlu, 8 words)
"What do you need to verify my identity?"
#0 verbs of the whole circuit: "need", "verify"
#1 nominal "What": head "What"
#2 clause: form interrogative; verb "need"; auxiliary "do"; subject #3 "you"
#3 nominal "you": head "you"
#4 relation marked "to": from #2 (verb "need") to #5 (verb "verify")
#5 clause: form nonfinite; verb "verify"; complement #1 "What"; complement #6 "my identity"
#6 nominal "my identity": head "identity", other words "my"
DeepSeek: L3 'What' is complement of 'verify'; it is what you need votes ["L3"]
local: pWrong 0.04; 
other circuit (L8): only here: clause 5 complement 0 || only there: clause 1 complement 0

#### s303 (nlu, 8 words)
"Read me the messages Stephanie sent me today."
#0 verbs of the whole circuit: "Read", "sent"
#1 clause: form imperative; verb "Read"; complement #2 "me"; complement #3 "the messages"
#2 nominal "me": head "me"
#3 nominal "the messages": head "messages", other words "the"
#4 nominal "Stephanie": head "Stephanie"
#5 clause: form declarative; verb "sent"; complement #6 "me"; modifier "today"
#6 nominal "me": head "me"
#7 relation with no marker: from #3 "the messages" to #4 "Stephanie"
DeepSeek: L6 'sent me today' is tied to nothing and has no subject votes ["L6"]
local: pWrong 0.21; 
other circuit (L8): only here: relation (2>4) from 2 / relation (2>4) to 4 || only there: clause 5 subject 4 / relation (2>5) from 2 / relation (2>5) to 5

#### s447 (real, 18 words)
"Be sure to preserve important details: For more inspiration, discover our edit of the best historical fiction books."
#0 verbs of the whole circuit: "Be", "preserve", "discover"
#1 clause: form imperative; verb "Be"; modifier "sure"
#2 relation marked "to": from #1 (verb "Be") to #3 (verb "preserve")
#3 clause: form nonfinite; verb "preserve"; complement #4 "important details"
#4 nominal "important details": head "details", other words "important"
#5 relation marked "For": from #3 (verb "preserve") to #6 "more inspiration"
#6 nominal "more inspiration": head "inspiration", other words "more"
#7 clause: form imperative; verb "discover"; complement #8 "our edit"
#8 nominal "our edit": head "edit", other words "our"
#9 relation marked "of": from #8 "our edit" to #10 "the best historical fiction books"
#10 nominal "the best historical fiction books": head "books", other words "the" "best" "historical" "fiction"
DeepSeek: L3 'For more inspiration' is tied to 'preserve' instead of 'discover' votes ["L3"]
local: pWrong 0.03; #5 p=0.90 wrong L3 'For' the relation starts from the wrong clause; "For more inspiration" belongs to "discover"
other circuit (L8): only here: 6-6 marker @(3>7) / relation (3>7) from 3 / relation (3>7) to 7 || only there: 6-6 marker @(9>7) / relation (9>7) from 9 / relation (9>7) to 7

#### s433 (real, 18 words)
"A story about a villain named Dr. Hydro that includes details about hydrogen from an 11 year old"
#0 verbs of the whole circuit: "named", "includes"; 1 fragment clause with no verb
#1 nominal "A story": head "story", other words "A"
#2 relation marked "about": from #1 "A story" to #3 "a villain"
#3 nominal "a villain": head "villain", other words "a"
#4 clause: form nonfinite; verb "named"; complement #5 "Dr Hydro"
#5 nominal "Dr Hydro": head "Hydro", other words "Dr"
#6 relation marked "that": from #1 "A story" to #7 (verb "includes")
#7 clause: form declarative; verb "includes"; complement #13 "11 year"; complement #8 "details"
#8 nominal "details": head "details"
#9 relation marked "about": from #8 "details" to #10 "hydrogen"
#10 nominal "hydrogen": head "hydrogen"
#11 relation marked "from": from #10 "hydrogen" to #12 "an … old"
#12 nominal "an … old": head "old", other words "an"
#13 nominal "11 year": head "year", other words "11"
#14 clause: form fragment; complement #1 "A story"
#15 relation with no marker: from #3 "a villain" to #4 (verb "named")
DeepSeek: L3 'an 11 year old' split into 'an old' and '11 year' votes ["L3"]
local: pWrong 0.39; 
other circuit (L8): only here: 13-13 marker @(12>14) / 15-15 dependent @15 / 16-16 head @15 / 8-8 marker @(0>9) / clause 9 complement 15 / relation (0>9) from 0 / relation (0>9) to 9 / relation (12>14) from 12 / relation (12>14) to 14 || only there: 13-13 marker @(10>14) / 15-15 dependent @14 / 16-16 dependent @14 / 8-8 marker @(3>9) / relation (10>14) from 10 / relation (10>14) to 14 / relation (3>9) from 3 / relation (3>9) to 9

#### s212 (nlu, 23 words)
"Find the number of students who took some course and got A or C and group by first name in a pie chart."
#0 verbs of the whole circuit: "Find", "took", "got", "group"
#1 clause: form imperative; verb "Find"; complement #2 "the number"
#2 nominal "the number": head "number", other words "the"
#3 relation marked "of": from #2 "the number" to #4 "students"
#4 nominal "students": head "students"
#5 relation marked "who": from #4 "students" to #8 "took … and got … and group"
#6 clause: form declarative; verb "took"; complement #7 "some course"
#7 nominal "some course": head "course", other words "some"
#8 coordination "and and" joins #6 (verb "took") | #9 (verb "got") | #13 (verb "group")
#9 clause: form declarative; verb "got"; complement #11 "A or C"
#10 nominal "A": head "A"
#11 coordination "or" joins #10 "A" | #12 "C"
#12 nominal "C": head "C"
#13 clause: form declarative; verb "group"
#14 relation marked "by": from #13 (verb "group") to #15 "first name"
#15 nominal "first name": head "name", other words "first"
#16 relation marked "in": from #1 (verb "Find") to #17 "a pie chart" (start ambiguous)
#17 nominal "a pie chart": head "chart", other words "a" "pie"
DeepSeek: L1 'group' is a second imperative, not a declarative clause votes ["L1","L3","L3"]
local: pWrong 0.68; #8 p=0.68 wrong L3 'and' the coordination wrongly joins "group" (imperative) with "took" and "got" (declarative)
other circuit (L8): only here: 14-14 conjunction @[10+15+6] / 19-19 marker @(0>20) / 5-5 marker @(4>[10+15+6]) / 9-9 conjunction @[10+15+6] / clause 15 form declarative / coordination [10+15+6] conjunct 10 / coordination [10+15+6] conjunct 15 / coordination [10+15+6] conjunct 6 / relation (0>20) attachment ambiguous / relation (0>20) from 0 / relation (0>20) to 20 / relation (4>[10+15+6]) from 4 / relation (4>[10+15+6]) to [10+15+6] || only there: 14-14 conjunction @[0+15] / 19-19 marker @(15>20) / 5-5 head @5 / 9-9 conjunction @[10+6] / clause 15 form imperative / clause 6 subject 5 / coordination [0+15] conjunct 0 / coordination [0+15] conjunct 15 / coordination [10+6] conjunct 10 / coordination [10+6] conjunct 6 / relation (15>20) from 15 / relation (15>20) to 20 / relation (4>[10+6]) from 4 / relation (4>[10+6]) to [10+6]

#### s291 (nlu, 9 words)
"how do you separate a yolk from egg white"
#0 verbs of the whole circuit: "separate"
#1 clause: form interrogative; verb "separate"; auxiliary "do"; subject #2 "you"; complement #3 "a yolk"; modifier "how"; modifier "white"
#2 nominal "you": head "you"
#3 nominal "a yolk": head "yolk", other words "a"
#4 relation marked "from": from #1 (verb "separate") to #5 "egg"
#5 nominal "egg": head "egg"
DeepSeek: L3 'white' is a clause modifier, splitting 'egg white' votes ["L3"]
local: pWrong 0.66; #1 p=0.66 wrong L3 'white' "egg white" is one nominal split; "white" is held as a modifier
other circuit (L8): only here: 7-7 head @7 / 8-8 modifier @0 || only there: 7-7 dependent @7 / 8-8 head @7

#### s423 (real, 13 words)
"Write a funny letter to 6th graders at your school in list format."
#0 verbs of the whole circuit: "Write"
#1 clause: form imperative; verb "Write"; complement #2 "a funny letter"
#2 nominal "a funny letter": head "letter", other words "a" "funny"
#3 relation marked "to": from #2 "a funny letter" to #4 "6th graders"
#4 nominal "6th graders": head "graders", other words "6th"
#5 relation marked "at": from #2 "a funny letter" to #6 "your school"
#6 nominal "your school": head "school", other words "your"
#7 relation marked "in": from #6 "your school" to #8 "list format"
#8 nominal "list format": head "format", other words "list"
DeepSeek: L3 'in list format' starts at 'school', but it describes the letter votes ["L3"]
local: pWrong 0.72; #7 p=0.72 wrong L3 'in list format' the relation starts at "your school"; "in list format" modifies the clause or "a funny letter", not the school
other circuit (L8): only here: 10-10 marker @(8>11) / relation (8>11) from 8 / relation (8>11) to 11 || only there: 10-10 marker @(0>11) / relation (0>11) from 0 / relation (0>11) to 11

#### s130 (nlu, 16 words)
"I want to see stats for my water intake wait no show stats for my weight."
#0 verbs of the whole circuit: "want", "see", "show"
#1 nominal "I": head "I"
#2 clause: form declarative; verb "want"; subject #1 "I"
#3 relation marked "to": from #2 (verb "want") to #4 (verb "see")
#4 clause: form nonfinite; verb "see"; complement #5 "stats"
#5 nominal "stats": head "stats"
#6 relation marked "for": from #5 "stats" to #7 "my water intake wait"
#7 nominal "my water intake wait": head "wait", other words "my" "water" "intake"
#8 clause: form imperative; verb "show"; complement #9 "stats"; discourse "no"
#9 nominal "stats": head "stats"
#10 relation marked "for": from #9 "stats" to #11 "my weight"
#11 nominal "my weight": head "weight", other words "my"
DeepSeek: L3 'wait' is the head of 'my water intake', losing the correction votes ["L3"]
local: pWrong 0.76; #6 p=0.53 wrong L3 'wait' a discourse word held as a nominal word; "my water intake" is the nominal | #7 p=0.76 wrong L3 'wait' a discourse word held as a nominal word
other circuit (L8): only here: 13-13 marker @(12>14) / 8-8 dependent @6 / 9-9 head @6 / relation (12>14) from 12 / relation (12>14) to 14 || only there: 13-13 marker @(10>14) / 8-8 head @6 / 9-9 verb @9 / clause 9 form imperative / coordination [1+9] conjunct 1 / coordination [1+9] conjunct 9 / relation (10>14) from 10 / relation (10>14) to 14 / relation (6>10) from 6 / relation (6>10) to 10

#### s048 (nlu, 4 words)
"With Grubhub order Tacobell."
#0 verbs of the whole circuit: none; 1 fragment clause with no verb
#1 relation marked "With": from #4 (fragment: "Tacobell") to #2 "Grubhub order"
#2 nominal "Grubhub order": head "order", other words "Grubhub"
#3 nominal "Tacobell": head "Tacobell"
#4 clause: form fragment; complement #3 "Tacobell"
DeepSeek: L1 'order' is a noun head; the command 'order Tacobell' is lost votes ["L1"]
local: pWrong 0.24; 
other circuit (L8): only here: 0-0 marker @((3)>1) / 1-1 dependent @1 / 2-2 head @1 / clause (3) complement 3 / clause (3) form fragment / relation ((3)>1) from (3) / relation ((3)>1) to 1 || only there: 0-0 marker @(2>1) / 1-1 head @1 / 2-2 verb @2 / clause 2 complement 3 / clause 2 form imperative / relation (2>1) from 2 / relation (2>1) to 1

#### s292 (nlu, 10 words)
"Add attend music festival for three days on November 20th"
#0 verbs of the whole circuit: "Add"
#1 clause: form imperative; verb "Add"; complement #2 "attend music festival"
#2 nominal "attend music festival": head "festival", other words "attend" "music"
#3 relation marked "for": from #2 "attend music festival" to #4 "three days"
#4 nominal "three days": head "days", other words "three"
#5 relation marked "on": from #1 (verb "Add") to #6 "November 20th" (start ambiguous)
#6 nominal "November 20th": head "20th", other words "November"
DeepSeek: L5 'attend' is held as a dependent of 'festival'; no clause has it as verb votes ["L5"]
local: pWrong 0.75; #2 p=0.75 wrong L5 'attend' it is a verb held as a nominal word; it should be a nonfinite clause
other circuit (L8): only here: 1-1 dependent @1 / 2-2 dependent @1 / 3-3 head @1 / 7-7 marker @(0>8) / clause 0 complement 1 / relation (0>8) attachment ambiguous / relation (0>8) from 0 / relation (0>8) to 8 || only there: 1-1 verb @1 / 2-2 dependent @2 / 3-3 head @2 / 7-7 marker @(1>8) / clause 1 complement 2 / clause 1 form nonfinite / relation (0>1) from 0 / relation (0>1) to 1 / relation (1>8) from 1 / relation (1>8) to 8

#### s425 (real, 17 words)
"Eight more than four times the number of coffee mugs in the teacher’s lounge is 40."
#0 verbs of the whole circuit: "is"
#1 nominal "Eight more": head "Eight", other words "more"
#2 relation marked "than": from #1 "Eight more" to #3 "four times"
#3 nominal "four times": head "times", other words "four"
#4 nominal "the number": head "number", other words "the"
#5 relation marked "of": from #4 "the number" to #6 "coffee mugs"
#6 nominal "coffee mugs": head "mugs", other words "coffee"
#7 relation marked "in": from #4 "the number" to #10 "lounge"
#8 nominal "the teacher": head "teacher", other words "the"
#9 relation marked "’s": from #10 "lounge" to #8 "the teacher"
#10 nominal "lounge": head "lounge"
#11 clause: form declarative; verb "is"; subject #1 "Eight more"; complement #4 "the number"; complement #12 "40"
#12 nominal "40": head "40"
DeepSeek: L3 'number' belongs in the subject, not as a complement of 'is' votes ["L3"]
local: pWrong 0.04; #11 p=0.92 wrong L3 'the number' the subject should be #1 "Eight more" with the rest of the expression; the subject is split across nominals
other circuit (L8): only here: 10-10 marker @(5>14) / 4-4 head @3 / 5-5 dependent @5 / 6-6 head @5 / 7-7 marker @(5>8) / clause 15 complement 5 / relation (5>14) from 5 / relation (5>14) to 14 / relation (5>8) from 5 / relation (5>8) to 8 || only there: 10-10 marker @(8>14) / 4-4 dependent @3 / 5-5 dependent @3 / 6-6 head @3 / 7-7 marker @(3>8) / relation (3>8) from 3 / relation (3>8) to 8 / relation (8>14) from 8 / relation (8>14) to 14

#### s117 (nlu, 14 words)
"Can you add whipped cream and a table spoon of almond milk to it?"
#0 verbs of the whole circuit: "add"
#1 clause: form interrogative; verb "add"; auxiliary "Can"; subject #2 "you"; complement #4 "whipped cream and a table spoon"
#2 nominal "you": head "you"
#3 nominal "whipped cream": head "cream", other words "whipped"
#4 coordination "and" joins #3 "whipped cream" | #5 "a table spoon"
#5 nominal "a table spoon": head "spoon", other words "a" "table"
#6 relation marked "of": from #4 "whipped cream and a table spoon" to #7 "almond milk"
#7 nominal "almond milk": head "milk", other words "almond"
#8 relation marked "to": from #1 (verb "add") to #9 "it"
#9 nominal "it": head "it"
DeepSeek: L3 'of' starts at the coordination, not at 'a table spoon' votes ["L3"]
local: pWrong 0.32; 
other circuit (L8): only here: 9-9 marker @([3+6]>10) / relation ([3+6]>10) from [3+6] / relation ([3+6]>10) to 10 || only there: 9-9 marker @(6>10) / relation (6>10) from 6 / relation (6>10) to 10

#### s221 (nlu, 45 words)
"For those employees whose salary is in the range of 8000 and 12000 and commission is not null or department number does not equal to 40, return a bar chart about the distribution of job_id and the sum of department_id , and group by attribute job_id."
#0 verbs of the whole circuit: "is", "is", "equal", "return", "group"
#1 relation marked "For": from #4 (verb "is") to #2 "those employees"
#2 nominal "those employees": head "employees", other words "those"
#3 nominal "whose salary": head "salary", other words "whose"
#4 clause: form declarative; verb "is"; subject #3 "whose salary"
#5 relation marked "in": from #4 (verb "is") to #9 "the range … and 12000"
#6 nominal "the range": head "range", other words "the"
#7 relation marked "of": from #6 "the range" to #8 "8000"
#8 nominal "8000": head "8000"
#9 coordination "and" joins #6 "the range" | #10 "12000"
#10 nominal "12000": head "12000"
#11 coordination "and" joins #4 (verb "is") | #13 (verb "is")
#12 nominal "commission": head "commission"
#13 clause: form declarative; verb "is"; negation "not"; subject #12 "commission"; modifier "null"
#14 coordination "or" joins #16 (verb "equal") | #13 (verb "is")
#15 nominal "department number": head "number", other words "department"
#16 clause: form declarative; verb "equal"; auxiliary "does"; negation "not"; subject #15 "department number"
#17 relation marked "to": from #16 (verb "equal") to #18 "40"
#18 nominal "40": head "40"
#19 clause: form imperative; verb "return"; complement #20 "a bar chart"
#20 nominal "a bar chart": head "chart", other words "a" "bar"
#21 relation marked "about": from #20 "a bar chart" to #25 "the distribution … and the sum"
#22 nominal "the distribution": head "distribution", other words "the"
#23 relation marked "of": from #22 "the distribution" to #24 "job_id"
#24 nominal "job_id": head "job_id"
#25 coordination "and" joins #22 "the distribution" | #26 "the sum"
#26 nominal "the sum": head "sum", other words "the"
#27 relation marked "of": from #26 "the sum" to #28 "department_id"
#28 nominal "department_id": head "department_id"
#29 coordination "and" joins #19 (verb "return") | #30 (verb "group")
#30 clause: form imperative; verb "group"
#31 relation marked "by": from #30 (verb "group") to #32 "attribute job_id"
#32 nominal "attribute job_id": head "job_id", other words "attribute"
DeepSeek: L3 'and 12000' is coordinated with 'range', not '8000' votes ["L3"]
local: pWrong 0.18; 
other circuit (L8): only here: 0-0 marker @(5>1) / 11-11 conjunction @[12+7] / 13-13 conjunction @[15+5] / 18-18 conjunction @[15+21] / 43-43 dependent @43 / 44-44 head @43 / 6-6 marker @(5>[12+7]) / 9-9 marker @(7>10) / coordination [12+7] conjunct 12 / coordination [12+7] conjunct 7 / coordination [15+21] conjunct 15 / coordination [15+21] conjunct 21 / coordination [15+5] conjunct 15 / coordination [15+5] conjunct 5 / relation (5>1) from 5 / relation (5>1) to 1 / relation (5>[12+7]) from 5 / relation (5>[12+7]) to [12+7] / relation (7>10) from 7 / relation (7>10) to 10 || only there: 0-0 marker @(26>1) / 11-11 conjunction @[10+12] / 13-13 conjunction @[15+21+5] / 18-18 conjunction @[15+21+5] / 43-43 head @43 / 44-44 dependent @43 / 6-6 marker @(5>7) / 9-9 marker @(7>[10+12]) / coordination [10+12] conjunct 10 / coordination [10+12] conjunct 12 / coordination [15+21+5] conjunct 15 / coordination [15+21+5] conjunct 21 / coordination [15+21+5] conjunct 5 / relation (1>[15+21+5]) from 1 / relation (1>[15+21+5]) to [15+21+5] / relation (26>1) from 26 / relation (26>1) to 1 / relation (5>7) from 5 / relation (5>7) to 7 / relation (7>[10+12]) from 7 / relation (7>[10+12]) to [10+12]

#### s565 (real, 8 words)
"What is the CPI mentioned in your answer?"
#0 verbs of the whole circuit: "mentioned"
#1 nominal "What": head "What"
#2 clause: form interrogative; verb "mentioned"; auxiliary "is"; subject #3 "the CPI"; complement #1 "What"
#3 nominal "the CPI": head "CPI", other words "the"
#4 relation marked "in": from #2 (verb "mentioned") to #5 "your answer"
#5 nominal "your answer": head "answer", other words "your"
DeepSeek: L1 'is' is the main verb but held as an auxiliary of 'mentioned' votes ["L1"]
local: pWrong 0.78; #0 p=0.74 wrong L5 'is' the verb is missing | #2 p=0.78 wrong L5 'is' the verb has no clause
other circuit (L8): only here: 1-1 auxiliary @1 / 4-4 verb @1 / 5-5 marker @(1>6) / relation (1>6) from 1 / relation (1>6) to 6 || only there: 1-1 verb @1 / 4-4 verb @4 / 5-5 marker @(4>6) / clause 4 form nonfinite / relation (2>4) from 2 / relation (2>4) to 4 / relation (4>6) from 4 / relation (4>6) to 6

#### s125 (nlu, 17 words)
"Why do you charge for payments? Why aren't your charges clearly laid out in the agreement?"
#0 verbs of the whole circuit: "charge", "are"
#1 clause: form interrogative; verb "charge"; auxiliary "do"; subject #2 "you"; modifier "Why"
#2 nominal "you": head "you"
#3 relation marked "for": from #1 (verb "charge") to #4 "payments"
#4 nominal "payments": head "payments"
#5 clause: form interrogative; verb "are"; negation "n't"; subject #6 "your charges"; modifier "Why"; modifier "clearly"; modifier "laid"; modifier "out"
#6 nominal "your charges": head "charges", other words "your"
#7 relation marked "in": from #5 (verb "are") to #8 "the agreement"
#8 nominal "the agreement": head "agreement", other words "the"
DeepSeek: L1 'laid' is the main verb but is held as a modifier votes ["L1"]
local: pWrong 0.58; #5 p=0.58 wrong L3 'laid' a verb held as a modifier; "laid out" is a nonfinite clause
other circuit (L8): only here: 12-12 modifier @6 / 7-7 verb @6 || only there: 12-12 verb @6 / 7-7 auxiliary @6

#### s135 (nlu, 15 words)
"I got charged and extra fee when I transferred money so why was I charged?"
#0 verbs of the whole circuit: "charged", "transferred", "charged"; 1 fragment clause with no verb
#1 nominal "I": head "I"
#2 clause: form declarative; verb "charged"; auxiliary "got"; subject #1 "I"
#3 coordination "and so" joins #2 (verb "charged") | #11 (fragment: "extra fee") | #9 (verb "charged")
#4 nominal "extra fee": head "fee", other words "extra"
#5 relation marked "when": from #11 (fragment: "extra fee") to #7 (verb "transferred")
#6 nominal "I": head "I"
#7 clause: form declarative; verb "transferred"; subject #6 "I"; complement #8 "money"
#8 nominal "money": head "money"
#9 clause: form interrogative; verb "charged"; auxiliary "was"; subject #10 "I"; modifier "why"
#10 nominal "I": head "I"
#11 clause: form fragment; complement #4 "extra fee"; shares the verb of #7 (verb "transferred")
DeepSeek: L4 'extra fee' shares no verb with 'transferred'; ellipsis is wrong votes ["L4"]
local: pWrong 0.59; #3 p=0.59 wrong L3 'and so' "and" and "so" are two separate conjunctions; one coordination cannot join three parts with two markers
other circuit (L8): only here: 10-10 conjunction @[(4>8)+1+11] / 3-3 conjunction @[(4>8)+1+11] / 6-6 marker @((4>8)>8) / clause (4>8) complement 4 / clause (4>8) ellipsis 8 / clause (4>8) form fragment / coordination [(4>8)+1+11] conjunct (4>8) / coordination [(4>8)+1+11] conjunct 1 / coordination [(4>8)+1+11] conjunct 11 / relation ((4>8)>8) from (4>8) / relation ((4>8)>8) to 8 || only there: 10-10 conjunction @[(4>1)+1+11] / 3-3 conjunction @[(4>1)+1+11] / 6-6 marker @(4>8) / clause (4>1) complement 4 / clause (4>1) ellipsis 1 / clause (4>1) form fragment / coordination [(4>1)+1+11] conjunct (4>1) / coordination [(4>1)+1+11] conjunct 1 / coordination [(4>1)+1+11] conjunct 11 / relation (4>8) from 4 / relation (4>8) to 8

#### s419 (real, 18 words)
"**PHP:** PHP, a server-side scripting language, is adept at crafting dynamic web pages."
#0 verbs of the whole circuit: "is", "crafting"
#1 clause: form declarative; verb "is"; subject #2 "PHP * * PHP"; modifier "*"; modifier "*"; modifier "adept"
#2 nominal "PHP * * PHP": head "PHP", other words "PHP" "*" "*"
#3 nominal "a server side scripting language": head "language", other words "a" "server-side" "scripting"
#4 relation marked "at": from #1 (verb "is") to #5 (verb "crafting")
#5 clause: form nonfinite; verb "crafting"; complement #6 "dynamic web pages"
#6 nominal "dynamic web pages": head "pages", other words "dynamic" "web"
#7 relation with no marker: from #2 "PHP * * PHP" to #3 "a server side scripting language"
DeepSeek: L3 two 'PHP' words merged in one nominal; the heading is lost votes ["L3"]
local: pWrong 0.46; 


#### s065 (nlu, 5 words)
"what alarms i have set"
#0 verbs of the whole circuit: "set"
#1 nominal "what alarms": head "alarms", other words "what"
#2 nominal "i": head "i"
#3 clause: form declarative; verb "set"; auxiliary "have"; subject #2 "i"; complement #1 "what alarms"
DeepSeek: L1 'what alarms i have set' is a question, written declarative votes ["L1","L8","L1"]
local: pWrong 0.63; #3 p=0.63 wrong L1 'what alarms i have set' a question written as declarative
other circuit (L8): only here: clause 3 form declarative || only there: clause 3 form interrogative

#### s573 (real, 10 words)
"Do not use words \"revolution\" and \"tax\" throughout your response."
#0 verbs of the whole circuit: "use"
#1 clause: form imperative; verb "use"; auxiliary "Do"; negation "not"; complement #3 "words revolution and tax"
#2 nominal "words revolution": head "revolution", other words "words"
#3 coordination "and" joins #2 "words revolution" | #4 "tax"
#4 nominal "tax": head "tax"
#5 relation marked "throughout": from #1 (verb "use") to #6 "your response"
#6 nominal "your response": head "response", other words "your"
DeepSeek: L3 'words' is a dependent; the cited 'revolution' is the head votes ["L3"]
local: pWrong 0.19; 
other circuit (L8): only here: 3-3 dependent @3 / 4-4 head @3 / 5-5 conjunction @[3+6] / clause 0 complement [3+6] / coordination [3+6] conjunct 3 / coordination [3+6] conjunct 6 || only there: 3-3 head @3 / 4-4 head @4 / 5-5 conjunction @[4+6] / clause 0 complement 3 / coordination [4+6] conjunct 4 / coordination [4+6] conjunct 6 / relation (3>[4+6]) from 3 / relation (3>[4+6]) to [4+6]

#### s511 (real, 25 words)
"End your whole response with the phrase \"Let me know how it works. I can give you next steps when you finish all steps above.\""
#0 verbs of the whole circuit: "End", "Let", "know", "works", "give", "finish"
#1 clause: form imperative; verb "End"; complement #2 "your whole response"
#2 nominal "your whole response": head "response", other words "your" "whole"
#3 relation marked "with": from #1 (verb "End") to #4 "the phrase" (start ambiguous)
#4 nominal "the phrase": head "phrase", other words "the"
#5 clause: form imperative; verb "Let"; complement #6 "me"
#6 nominal "me": head "me"
#7 clause: form nonfinite; verb "know"
#8 clause: form declarative; verb "works"; subject #9 "it"; modifier "how"
#9 nominal "it": head "it"
#10 nominal "I": head "I"
#11 clause: form declarative; verb "give"; auxiliary "can"; subject #10 "I"; complement #12 "you"; modifier "next"; modifier "steps"
#12 nominal "you": head "you"
#13 relation marked "when": from #11 (verb "give") to #15 (verb "finish")
#14 nominal "you": head "you"
#15 clause: form declarative; verb "finish"; subject #14 "you"; modifier "all"; modifier "steps"; modifier "above"
#16 relation with no marker: from #5 (verb "Let") to #7 (verb "know")
#17 relation with no marker: from #7 (verb "know") to #8 (verb "works")
DeepSeek: L3 'next steps' is held as modifiers, not a nominal complement votes ["L3"]
local: pWrong 0.05; #11 p=0.96 wrong L3 'steps' a noun held as a modifier; "next steps" is one nominal
other circuit (L8): only here: 17-17 modifier @14 / 18-18 modifier @14 / 22-22 modifier @21 / 23-23 modifier @21 / relation (0>5) attachment ambiguous || only there: 17-17 dependent @17 / 18-18 head @17 / 22-22 dependent @22 / 23-23 head @22 / clause 14 complement 17 / clause 21 complement 22

#### s129 (nlu, 15 words)
"Let's create a voice message and send it to Martha, no, make it Margaret."
#0 verbs of the whole circuit: "Let", "create", "send", "make"
#1 clause: form imperative; verb "Let"; complement #2 "'s"
#2 nominal "'s": head "'s"
#3 clause: form nonfinite; verb "create"; complement #4 "a voice message"
#4 nominal "a voice message": head "message", other words "a" "voice"
#5 coordination "and" joins #3 (verb "create") | #6 (verb "send") | #10 (verb "make")
#6 clause: form nonfinite; verb "send"; complement #7 "it"
#7 nominal "it": head "it"
#8 relation marked "to": from #6 (verb "send") to #9 "Martha"
#9 nominal "Martha": head "Martha"
#10 clause: form imperative; verb "make"; complement #11 "it"; complement #12 "Margaret"; discourse "no"
#11 nominal "it": head "it"
#12 nominal "Margaret": head "Margaret"
#13 relation with no marker: from #1 (verb "Let") to #5 "create … and send … no make"
DeepSeek: L3 'make it Margaret' placed under 'Let', but it is a new command votes ["L3"]
local: pWrong 0.03; #5 p=0.83 wrong L3 'no make' the coordination joins only "create" and "send"; "no, make it Margaret" is a separate clause | #13 p=0.54 wrong L4 'create … and send … no make' the relation from "Let" covers only "create"; the rest is not part of that clause
other circuit (L8): only here: 6-6 conjunction @[11+2+7] / coordination [11+2+7] conjunct 11 / coordination [11+2+7] conjunct 2 / coordination [11+2+7] conjunct 7 / relation (0>[11+2+7]) from 0 / relation (0>[11+2+7]) to [11+2+7] || only there: 6-6 conjunction @[2+7] / coordination [2+7] conjunct 2 / coordination [2+7] conjunct 7 / relation (0>[2+7]) from 0 / relation (0>[2+7]) to [2+7]

#### s136 (nlu, 13 words)
"resume harry potter from the place i have stopped listening to last time"
#0 verbs of the whole circuit: "resume", "stopped", "listening"
#1 clause: form imperative; verb "resume"; complement #2 "harry potter"
#2 nominal "harry potter": head "potter", other words "harry"
#3 relation marked "from": from #1 (verb "resume") to #4 "the place" (start ambiguous)
#4 nominal "the place": head "place", other words "the"
#5 nominal "i": head "i"
#6 clause: form declarative; verb "stopped"; auxiliary "have"; subject #5 "i"
#7 clause: form nonfinite; verb "listening"; complement #8 "last time"; modifier "to"
#8 nominal "last time": head "time", other words "last"
#9 relation with no marker: from #4 "the place" to #6 (verb "stopped")
#10 relation with no marker: from #6 (verb "stopped") to #7 (verb "listening")
DeepSeek: L3 'to' is a marker tying 'listening' to 'place', not a modifier votes ["L3"]
local: pWrong 0.06; #7 p=0.89 wrong L3 'to' a linking word held as a modifier; it is the marker of a relation to "listening"
other circuit (L8): only here: 10-10 modifier @9 / clause 9 complement 11 / relation (0>4) attachment ambiguous || only there: 10-10 marker @(9>11) / relation (9>11) from 9 / relation (9>11) to 11

#### s442 (real, 12 words)
"Four dogs sat in a line within the veterinarian's waiting room."
#0 verbs of the whole circuit: "sat"
#1 nominal "Four dogs": head "dogs", other words "Four"
#2 clause: form declarative; verb "sat"; subject #1 "Four dogs"; complement #3 "a line"; modifier "in"
#3 nominal "a line": head "line", other words "a"
#4 relation marked "within": from #3 "a line" to #7 "waiting room"
#5 nominal "the veterinarian": head "veterinarian", other words "the"
#6 relation marked "'s": from #7 "waiting room" to #5 "the veterinarian"
#7 nominal "waiting room": head "room", other words "waiting"
DeepSeek: L3 'in' is held as a modifier, not a relation marker votes ["L3"]
local: pWrong 0.09; #2 p=0.96 wrong L3 'in' a preposition held as a modifier; "in" is the marker of the relation to "a line"
other circuit (L8): only here: 3-3 modifier @2 / 6-6 marker @(4>10) / clause 2 complement 4 / relation (4>10) from 4 / relation (4>10) to 10 || only there: 3-3 marker @(2>4) / 6-6 marker @(2>10) / relation (2>10) attachment ambiguous / relation (2>10) from 2 / relation (2>10) to 10 / relation (2>4) from 2 / relation (2>4) to 4

#### s217 (nlu, 22 words)
"Give me the comparison about the amount of date_address_from over the date_address_from , and group by attribute other_details and bin date_address_from by weekday."
#0 verbs of the whole circuit: "Give", "bin"
#1 clause: form imperative; verb "Give"; complement #2 "me"; complement #10 "the comparison … and group"
#2 nominal "me": head "me"
#3 nominal "the comparison": head "comparison", other words "the"
#4 relation marked "about": from #3 "the comparison" to #5 "the amount"
#5 nominal "the amount": head "amount", other words "the"
#6 relation marked "of": from #5 "the amount" to #7 "date_address_from"
#7 nominal "date_address_from": head "date_address_from"
#8 relation marked "over": from #5 "the amount" to #9 "the date_address_from"
#9 nominal "the date_address_from": head "date_address_from", other words "the"
#10 coordination "and" joins #3 "the comparison" | #11 "group"
#11 nominal "group": head "group"
#12 relation marked "by": from #11 "group" to #13 "attribute"
#13 nominal "attribute": head "attribute"
#14 nominal "other_details": head "other_details"
#15 coordination "and" joins #1 (verb "Give") | #16 (verb "bin")
#16 clause: form imperative; verb "bin"; complement #17 "date_address_from"
#17 nominal "date_address_from": head "date_address_from"
#18 relation marked "by": from #16 (verb "bin") to #19 "weekday"
#19 nominal "weekday": head "weekday"
#20 relation with no marker: from #13 "attribute" to #14 "other_details"
DeepSeek: L5 'group' is a nominal head; no clause has it as a verb votes ["L5"]
local: pWrong 0.71; 
other circuit (L8): only here: 12-12 conjunction @[13+2] / 13-13 head @13 / 16-16 head @16 / 17-17 conjunction @[0+18] / clause 0 complement [13+2] / coordination [0+18] conjunct 0 / coordination [0+18] conjunct 18 / coordination [13+2] conjunct 13 / coordination [13+2] conjunct 2 / relation (15>16) from 15 / relation (15>16) to 16 || only there: 12-12 conjunction @[0+13+18] / 13-13 verb @13 / 16-16 dependent @15 / 17-17 conjunction @[0+13+18] / clause 0 complement 2 / clause 13 form imperative / coordination [0+13+18] conjunct 0 / coordination [0+13+18] conjunct 13 / coordination [0+13+18] conjunct 18

#### s116 (nlu, 11 words)
"It's not 3D is it, that always makes me nauseous."
#0 verbs of the whole circuit: "'s", "is", "makes"
#1 nominal "It": head "It"
#2 clause: form declarative; verb "'s"; negation "not"; subject #1 "It"
#3 nominal "3D": head "3D"
#4 clause: form declarative; verb "is"; subject #3 "3D"; complement #5 "it"
#5 nominal "it": head "it"
#6 nominal "that": head "that"
#7 clause: form declarative; verb "makes"; subject #6 "that"; complement #8 "me"; modifier "always"; modifier "nauseous"
#8 nominal "me": head "me"
DeepSeek: L1 'is it' is declarative and '3D' is the subject of 'is' votes ["L1"]
local: pWrong 0.17; 
other circuit (L8): only here: clause 4 complement 5 / clause 4 subject 3 || only there: clause 1 complement 3 / clause 4 subject 5 / relation (4>1) from 4 / relation (4>1) to 1 / relation (4>7) from 4 / relation (4>7) to 7

#### s192 (nlu, 34 words)
"For those employees who do not work in departments with managers that have ids between 100 and 200, a bar chart shows the distribution of email and manager_id , display X in desc order please."
#0 verbs of the whole circuit: "work", "have", "shows", "display"
#1 relation marked "For": from #23 (verb "display") to #2 "those employees"
#2 nominal "those employees": head "employees", other words "those"
#3 relation marked "who": from #2 "those employees" to #4 (verb "work")
#4 clause: form declarative; verb "work"; auxiliary "do"; negation "not"
#5 relation marked "in": from #4 (verb "work") to #6 "departments"
#6 nominal "departments": head "departments"
#7 relation marked "with": from #6 "departments" to #8 "managers"
#8 nominal "managers": head "managers"
#9 relation marked "that": from #8 "managers" to #10 (verb "have")
#10 clause: form declarative; verb "have"; complement #11 "ids"
#11 nominal "ids": head "ids"
#12 relation marked "between": from #11 "ids" to #14 "100 and 200"
#13 nominal "100": head "100"
#14 coordination "and" joins #13 "100" | #15 "200"
#15 nominal "200": head "200"
#16 nominal "a bar chart": head "chart", other words "a" "bar"
#17 clause: form declarative; verb "shows"; subject #16 "a bar chart"; complement #18 "the distribution"
#18 nominal "the distribution": head "distribution", other words "the"
#19 relation marked "of": from #18 "the distribution" to #21 "email and manager_id"
#20 nominal "email": head "email"
#21 coordination "and" joins #20 "email" | #22 "manager_id"
#22 nominal "manager_id": head "manager_id"
#23 clause: form imperative; verb "display"; complement #24 "X"; discourse "please"
#24 nominal "X": head "X"
#25 relation marked "in": from #23 (verb "display") to #26 "desc order"
#26 nominal "desc order": head "order", other words "desc"
#27 coordination with no conjunction joins #17 (verb "shows") | #23 (verb "display")
DeepSeek: L3 'For those employees' is tied to 'display', not 'a bar chart shows' votes ["L3"]
local: pWrong 0.43; 
other circuit (L8): only here: 0-0 marker @(28>1) / 3-3 marker @(1>4) / coordination [21+28] conjunct 21 / coordination [21+28] conjunct 28 / relation (28>1) from 28 / relation (28>1) to 1 || only there: 0-0 marker @(21>1) / 3-3 head @3 / clause 4 subject 3 / relation (21>1) from 21 / relation (21>1) to 1

#### s351 (real, 2 words)
"\"Balance\",\n  \"AITradeAddFunds\":"
#0 verbs of the whole circuit: none; 1 fragment clause with no verb
#1 nominal "Balance": head "Balance"
#2 clause: form fragment; complement #1 "Balance"; modifier "AITradeAddFunds"
DeepSeek: L3 'AITradeAddFunds' is a modifier, not a second quoted nominal votes ["L3"]
local: pWrong 0.14; 
other circuit (L8): only here: 1-1 modifier @1 / clause 1 complement 0 / clause 1 form fragment || only there: 1-1 head @1 / clause (0) complement 0 / clause (0) form fragment / relation (0>1) from 0 / relation (0>1) to 1

#### s225 (nlu, 35 words)
"For those records from the products and each product's manufacturer, find name and manufacturer , and group by attribute founder, and visualize them by a bar chart, could you display by the Manufacturer in asc?"
#0 verbs of the whole circuit: "find", "group", "visualize", "display"
#1 relation marked "For": from #9 (verb "find") to #2 "those records"
#2 nominal "those records": head "records", other words "those"
#3 relation marked "from": from #2 "those records" to #5 "the products and … manufacturer"
#4 nominal "the products": head "products", other words "the"
#5 coordination "and" joins #4 "the products" | #8 "manufacturer"
#6 nominal "each product": head "product", other words "each"
#7 relation marked "'s": from #8 "manufacturer" to #6 "each product"
#8 nominal "manufacturer": head "manufacturer"
#9 clause: form imperative; verb "find"; complement #11 "name and manufacturer"
#10 nominal "name": head "name"
#11 coordination "and" joins #10 "name" | #12 "manufacturer"
#12 nominal "manufacturer": head "manufacturer"
#13 coordination "and and" joins #9 (verb "find") | #14 (verb "group") | #17 (verb "visualize") | #21 (verb "display")
#14 clause: form imperative; verb "group"
#15 relation marked "by": from #14 (verb "group") to #16 "attribute founder"
#16 nominal "attribute founder": head "founder", other words "attribute"
#17 clause: form imperative; verb "visualize"; complement #18 "them"
#18 nominal "them": head "them"
#19 relation marked "by": from #17 (verb "visualize") to #20 "a bar chart"
#20 nominal "a bar chart": head "chart", other words "a" "bar"
#21 clause: form interrogative; verb "display"; auxiliary "could"; subject #22 "you"
#22 nominal "you": head "you"
#23 relation marked "by": from #21 (verb "display") to #24 "the Manufacturer"
#24 nominal "the Manufacturer": head "Manufacturer", other words "the"
#25 relation marked "in": from #24 "the Manufacturer" to #26 "asc"
#26 nominal "asc": head "asc"
DeepSeek: L3 'could you display' is a conjunct no 'and' joins votes ["L3","L3","L3"]
local: pWrong 0.21; 
other circuit (L8): only here: 15-15 conjunction @[11+16+21+27] / 18-18 dependent @18 / 19-19 head @18 / 20-20 conjunction @[11+16+21+27] / 33-33 marker @(31>34) / coordination [11+16+21+27] conjunct 11 / coordination [11+16+21+27] conjunct 16 / coordination [11+16+21+27] conjunct 21 / coordination [11+16+21+27] conjunct 27 / relation (31>34) from 31 / relation (31>34) to 34 || only there: 15-15 conjunction @[11+16+21] / 18-18 head @18 / 19-19 dependent @18 / 20-20 conjunction @[11+16+21] / 33-33 marker @(27>34) / coordination [11+16+21] conjunct 11 / coordination [11+16+21] conjunct 16 / coordination [11+16+21] conjunct 21 / relation (27>34) from 27 / relation (27>34) to 34

#### s054 (nlu, 5 words)
"get rid of the mouse"
#0 verbs of the whole circuit: "rid"
#1 clause: form imperative; verb "rid"; auxiliary "get"
#2 relation marked "of": from #1 (verb "rid") to #3 "the mouse"
#3 nominal "the mouse": head "mouse", other words "the"
DeepSeek: L1 'get' held as auxiliary, 'rid' as verb; 'get' is the main verb votes ["L1"]
local: pWrong 0.29; 
other circuit (L8): only here: 0-0 auxiliary @0 / 1-1 verb @0 || only there: 0-0 verb @0 / 1-1 modifier @0

#### s191 (nlu, 37 words)
"For those employees whose salary is in the range of 8000 and 12000 and commission is not null or department number does not equal to 40, visualize a line chart about the change of employee_id over hire_date ."
#0 verbs of the whole circuit: "is", "is", "equal", "visualize"
#1 relation marked "For": from #4 (verb "is") to #2 "those employees"
#2 nominal "those employees": head "employees", other words "those"
#3 nominal "whose salary": head "salary", other words "whose"
#4 clause: form declarative; verb "is"; subject #3 "whose salary"
#5 relation marked "in": from #4 (verb "is") to #9 "the range … and 12000"
#6 nominal "the range": head "range", other words "the"
#7 relation marked "of": from #6 "the range" to #8 "8000"
#8 nominal "8000": head "8000"
#9 coordination "and" joins #6 "the range" | #10 "12000"
#10 nominal "12000": head "12000"
#11 coordination "and" joins #4 (verb "is") | #13 (verb "is")
#12 nominal "commission": head "commission"
#13 clause: form declarative; verb "is"; negation "not"; subject #12 "commission"; modifier "null"
#14 coordination "or" joins #16 (verb "equal") | #13 (verb "is")
#15 nominal "department number": head "number", other words "department"
#16 clause: form declarative; verb "equal"; auxiliary "does"; negation "not"; subject #15 "department number"
#17 relation marked "to": from #16 (verb "equal") to #18 "40"
#18 nominal "40": head "40"
#19 clause: form imperative; verb "visualize"; complement #20 "a line chart"
#20 nominal "a line chart": head "chart", other words "a" "line"
#21 relation marked "about": from #20 "a line chart" to #22 "the change"
#22 nominal "the change": head "change", other words "the"
#23 relation marked "of": from #22 "the change" to #24 "employee_id"
#24 nominal "employee_id": head "employee_id"
#25 relation marked "over": from #22 "the change" to #26 "hire_date"
#26 nominal "hire_date": head "hire_date"
DeepSeek: L3 'For those employees' relation starts at 'salary is', not 'visualize' votes ["L3"]
local: pWrong 0.29; 
other circuit (L8): only here: 0-0 marker @(5>1) / 11-11 conjunction @[12+7] / 13-13 conjunction @[15+5] / 18-18 conjunction @[15+21] / 6-6 marker @(5>[12+7]) / 9-9 marker @(7>10) / coordination [12+7] conjunct 12 / coordination [12+7] conjunct 7 / coordination [15+21] conjunct 15 / coordination [15+21] conjunct 21 / coordination [15+5] conjunct 15 / coordination [15+5] conjunct 5 / relation (5>1) from 5 / relation (5>1) to 1 / relation (5>[12+7]) from 5 / relation (5>[12+7]) to [12+7] / relation (7>10) from 7 / relation (7>10) to 10 || only there: 0-0 marker @(26>1) / 11-11 conjunction @[10+12] / 13-13 conjunction @[15+21+5] / 18-18 conjunction @[15+21+5] / 6-6 marker @(5>7) / 9-9 marker @(7>[10+12]) / coordination [10+12] conjunct 10 / coordination [10+12] conjunct 12 / coordination [15+21+5] conjunct 15 / coordination [15+21+5] conjunct 21 / coordination [15+21+5] conjunct 5 / relation (1>[15+21+5]) from 1 / relation (1>[15+21+5]) to [15+21+5] / relation (26>1) from 26 / relation (26>1) to 1 / relation (5>7) from 5 / relation (5>7) to 7 / relation (7>[10+12]) from 7 / relation (7>[10+12]) to [10+12]

#### s596 (real, 9 words)
"Make a link to 2002.css stylesheet, in html"
#0 verbs of the whole circuit: "Make"; 1 fragment clause with no verb
#1 clause: form imperative; verb "Make"; complement #2 "a link"
#2 nominal "a link": head "link", other words "a"
#3 relation marked "to": from #2 "a link" to #4 "2002"
#4 nominal "2002": head "2002"
#5 nominal "css stylesheet": head "css stylesheet"
#6 relation marked "in": from #5 "css stylesheet" to #7 "html"
#7 nominal "html": head "html"
#8 clause: form fragment; complement #5 "css stylesheet"
#9 coordination with no conjunction joins #1 (verb "Make") | #8 (fragment: "css stylesheet")
DeepSeek: L3 'css stylesheet' is a fragment coordinated with 'Make'; the name is split votes ["L3"]
local: pWrong 0.48; 
other circuit (L8): only here: 4-4 head @4 / 5-6 head @5 / 7-7 marker @(5>8) / clause (5) complement 5 / clause (5) form fragment / coordination [(5)+0] conjunct (5) / coordination [(5)+0] conjunct 0 / relation (5>8) from 5 / relation (5>8) to 8 || only there: 4-5 dependent @4 / 6-6 head @4 / 7-7 marker @(0>8) / relation (0>8) attachment ambiguous / relation (0>8) from 0 / relation (0>8) to 8

#### s208 (nlu, 22 words)
"Why is there more then one charge on my card I only paid for one not twice how can I fix this?"
#0 verbs of the whole circuit: "is", "paid", "fix"; 1 fragment clause with no verb
#1 clause: form interrogative; verb "is"; subject #2 "there"; modifier "Why"; modifier "more"
#2 nominal "there": head "there"
#3 coordination "then" joins #1 (verb "is") | #14 (fragment: "one charge")
#4 nominal "one charge": head "charge", other words "one"
#5 relation marked "on": from #4 "one charge" to #6 "my card"
#6 nominal "my card": head "card", other words "my"
#7 nominal "I": head "I"
#8 clause: form declarative; verb "paid"; subject #7 "I"; modifier "only"
#9 relation marked "for": from #8 (verb "paid") to #10 "one not twice"
#10 nominal "one not twice": head "one", other words "not" "twice"
#11 clause: form interrogative; verb "fix"; auxiliary "can"; subject #12 "I"; complement #13 "this"; modifier "how"
#12 nominal "I": head "I"
#13 nominal "this": head "this"
#14 clause: form fragment; complement #4 "one charge"; shares the verb of #1 (verb "is")
#15 relation with no marker: from #8 (verb "paid") to #11 (verb "fix")
DeepSeek: L3 'then' is 'than', not a conjunction; 'more than one charge' is split votes ["L3"]
local: pWrong 0.12; 
other circuit (L8): only here: 3-3 modifier @0 / 4-4 conjunction @[(5>0)+0] / 5-5 dependent @5 / 6-6 head @5 / 7-7 marker @(5>8) / clause (5>0) complement 5 / clause (5>0) ellipsis 0 / clause (5>0) form fragment / coordination [(5>0)+0] conjunct (5>0) / coordination [(5>0)+0] conjunct 0 / relation (11>17) from 11 / relation (11>17) to 17 / relation (5>8) from 5 / relation (5>8) to 8 || only there: 3-3 dependent @3 / 4-4 dependent @3 / 5-5 dependent @3 / 6-6 head @3 / 7-7 marker @(3>8) / clause 0 complement 3 / relation (3>11) from 3 / relation (3>11) to 11 / relation (3>8) from 3 / relation (3>8) to 8

#### s344 (real, 2 words)
"B) accommodation"
#0 verbs of the whole circuit: none; 1 fragment clause with no verb
#1 nominal "B accommodation": head "accommodation", other words "B"
#2 clause: form fragment; complement #1 "B accommodation"
DeepSeek: L3 'B' held as dependent of 'accommodation'; item label merged votes ["L3"]
local: pWrong 0.19; 


#### s128 (nlu, 12 words)
"Put 324 332 5698 under Keith, actually under Kenny in my contacts."
#0 verbs of the whole circuit: "Put"
#1 clause: form imperative; verb "Put"; complement #2 "324 332 5698"; modifier "actually"
#2 nominal "324 332 5698": head "5698", other words "324" "332"
#3 relation marked "under": from #1 (verb "Put") to #4 "Keith"
#4 nominal "Keith": head "Keith"
#5 relation marked "under": from #4 "Keith" to #6 "Kenny"
#6 nominal "Kenny": head "Kenny"
#7 relation marked "in": from #1 (verb "Put") to #8 "my contacts"
#8 nominal "my contacts": head "contacts", other words "my"
DeepSeek: L3 'under Kenny' starts at 'Keith' instead of the command votes ["L3"]
local: pWrong 0.02; #5 p=0.86 wrong L4 'under' the message does not relate Kenny to Keith; "actually" corrects the location of the putting, not a relation between Keith and Kenny
other circuit (L8): only here: 1-1 dependent @1 / 2-2 dependent @1 / 3-3 head @1 / 7-7 marker @(5>8) / clause 0 complement 1 / relation (5>8) from 5 / relation (5>8) to 8 || only there: 1-1 head @1 / 2-2 head @2 / 3-3 head @3 / 7-7 marker @(0>8) / clause 0 complement [1+2+3] / coordination [1+2+3] conjunct 1 / coordination [1+2+3] conjunct 2 / coordination [1+2+3] conjunct 3 / relation (0>10) attachment ambiguous / relation (0>5) attachment ambiguous / relation (0>8) attachment ambiguous / relation (0>8) from 0 / relation (0>8) to 8

#### s198 (nlu, 34 words)
"Show the number of courses each instructor taught in a stacked bar chart The x-axis is the instructor's first name and group by course description, display in ascending by the x axis."
#0 verbs of the whole circuit: "Show", "taught", "is", "group", "display"
#1 clause: form imperative; verb "Show"; complement #2 "the number"
#2 nominal "the number": head "number", other words "the"
#3 relation marked "of": from #2 "the number" to #4 "courses"
#4 nominal "courses": head "courses"
#5 nominal "each instructor": head "instructor", other words "each"
#6 clause: form declarative; verb "taught"; subject #5 "each instructor"
#7 relation marked "in": from #6 (verb "taught") to #8 "a stacked bar chart"
#8 nominal "a stacked bar chart": head "chart", other words "a" "stacked" "bar"
#9 nominal "The x axis": head "x-axis", other words "The"
#10 clause: form declarative; verb "is"; subject #9 "The x axis"; complement #13 "first name"
#11 nominal "the instructor": head "instructor", other words "the"
#12 relation marked "'s": from #13 "first name" to #11 "the instructor"
#13 nominal "first name": head "name", other words "first"
#14 coordination "and" joins #10 (verb "is") | #15 (verb "group")
#15 clause: form nonfinite; verb "group"
#16 relation marked "by": from #15 (verb "group") to #17 "course description"
#17 nominal "course description": head "description", other words "course"
#18 clause: form imperative; verb "display"
#19 relation marked "in": from #18 (verb "display") to #20 "ascending"
#20 nominal "ascending": head "ascending"
#21 relation marked "by": from #18 (verb "display") to #22 "the x axis"
#22 nominal "the x axis": head "axis", other words "the" "x"
#23 relation with no marker: from #2 "the number" to #6 (verb "taught")
#24 relation with no marker: from #2 "the number" to #14 "is … and group"
DeepSeek: L1 'group' is a command written as a nonfinite clause votes ["L1"]
local: pWrong 0.35; 
other circuit (L8): only here: 22-22 conjunction @[16+23] / 8-8 marker @(7>9) / clause 23 form nonfinite / coordination [16+23] conjunct 16 / coordination [16+23] conjunct 23 / relation (1>7) from 1 / relation (1>7) to 7 / relation (1>[16+23]) from 1 / relation (1>[16+23]) to [16+23] / relation (7>9) from 7 / relation (7>9) to 9 || only there: 22-22 conjunction @[0+16+23+27] / 8-8 marker @(0>9) / clause 23 form imperative / coordination [0+16+23+27] conjunct 0 / coordination [0+16+23+27] conjunct 16 / coordination [0+16+23+27] conjunct 23 / coordination [0+16+23+27] conjunct 27 / relation (0>9) from 0 / relation (0>9) to 9 / relation (4>7) from 4 / relation (4>7) to 7

#### s582 (real, 9 words)
"We focus on producing eye-catching, colorful paper towls."
#0 verbs of the whole circuit: "focus", "producing"
#1 nominal "We": head "We"
#2 clause: form declarative; verb "focus"; subject #1 "We"
#3 relation marked "on": from #2 (verb "focus") to #4 (verb "producing")
#4 clause: form nonfinite; verb "producing"; complement #5 "eye catching"; complement #6 "colorful paper towls"
#5 nominal "eye catching": head "eye-catching"
#6 nominal "colorful paper towls": head "towls", other words "colorful" "paper"
DeepSeek: L3 'eye-catching' split from 'colorful paper towls' as another object votes ["L8","L3","L3"]
local: pWrong 0.27; 
other circuit (L8): only here: 4-5 head @4 / 6-6 dependent @6 / 7-7 dependent @6 / 8-8 head @6 / clause 3 complement 6 || only there: 4-5 dependent @4 / 6-6 dependent @4 / 7-7 dependent @4 / 8-8 head @4

#### s302 (nlu, 6 words)
"where is the rain coming from"
#0 verbs of the whole circuit: "coming"
#1 clause: form interrogative; verb "coming"; auxiliary "is"; subject #2 "the rain"; modifier "where"; modifier "from"
#2 nominal "the rain": head "rain", other words "the"
DeepSeek: L3 'from' held as modifier; relation to 'where' is lost votes ["L3"]
local: pWrong 0.45; 
other circuit (L8): only here: 0-0 modifier @0 / 1-1 auxiliary @0 / 4-4 verb @0 / 5-5 modifier @0 / clause 0 form interrogative / clause 0 subject 2 || only there: 0-0 head @0 / 1-1 auxiliary @1 / 4-4 verb @1 / 5-5 marker @(1>0) / clause 1 form interrogative / clause 1 subject 2 / relation (1>0) from 1 / relation (1>0) to 0

#### s566 (real, 9 words)
"The letter o should appear at least 6 times.."
#0 verbs of the whole circuit: "appear"
#1 nominal "The letter": head "letter", other words "The"
#2 clause: form declarative; verb "appear"; auxiliary "should"; subject #1 "The letter"; complement #3 "at least 6 times"; discourse "o"
#3 nominal "at least 6 times": head "times", other words "at" "least" "6"
DeepSeek: L2 'o' is the cited letter, held as discourse votes ["L2"]
local: pWrong 0.09; #2 p=0.95 wrong L2 'o' a content word held as discourse; "o" is a nominal word of "The letter"
other circuit (L8): only here: 1-1 head @0 / 2-2 discourse @2 / 3-3 auxiliary @2 / 4-4 verb @2 / clause 2 complement 5 / clause 2 form declarative / clause 2 subject 0 || only there: 1-2 head @0 / 3-3 auxiliary @3 / 4-4 verb @3 / clause 3 complement 5 / clause 3 form declarative / clause 3 subject 0

#### s445 (real, 12 words)
"Use iteration (looping) and conditional execution (if statements) to control the drawing."
#0 verbs of the whole circuit: "Use", "control"; 1 fragment clause with no verb
#1 clause: form imperative; verb "Use"; complement #4 "iteration … and conditional execution"
#2 nominal "iteration": head "iteration"
#3 nominal "looping": head "looping"
#4 coordination "and" joins #2 "iteration" | #5 "conditional execution"
#5 nominal "conditional execution": head "execution", other words "conditional"
#6 relation marked "if": from #1 (verb "Use") to #12 (fragment: "statements")
#7 nominal "statements": head "statements"
#8 relation marked "to": from #12 (fragment: "statements") to #9 (verb "control")
#9 clause: form nonfinite; verb "control"; complement #10 "the drawing"
#10 nominal "the drawing": head "drawing", other words "the"
#11 relation with no marker: from #2 "iteration" to #3 "looping"
#12 clause: form fragment; complement #7 "statements"
DeepSeek: L3 'if' is made a linking word; it belongs inside '(if statements)' votes ["L3"]
local: pWrong 0.62; #6 p=0.62 wrong L3 'if' "if" is not a linking word; it is part of the cited expression "if statements"


#### s509 (real, 55 words)
"This caused many anime and manga fans on Twitter and other social media to point out that not only was the series not yet released, but it didn't help the the main character, whose name has not even been revealed yet, looked rather generic, having only black hair and clothes and wielding a katana."
#0 verbs of the whole circuit: "caused", "point", "was", "released", "help", "revealed", "looked", "having", "wielding"; 1 fragment clause with no verb
#1 nominal "This": head "This"
#2 clause: form declarative; verb "caused"; subject #1 "This"; complement #4 "many anime and manga fans"
#3 nominal "many anime": head "anime", other words "many"
#4 coordination "and" joins #3 "many anime" | #5 "manga fans"
#5 nominal "manga fans": head "fans", other words "manga"
#6 relation marked "on": from #2 (verb "caused") to #7 "Twitter"
#7 nominal "Twitter": head "Twitter"
#8 coordination "and but" joins #2 (verb "caused") | #14 (verb "was") | #18 (verb "help")
#9 nominal "other social media": head "media", other words "other" "social"
#10 relation marked "to": from #14 (verb "was") to #11 (verb "point")
#11 clause: form nonfinite; verb "point"; subject #9 "other social media"; modifier "out"
#12 relation marked "that": from #11 (verb "point") to #13 (fragment: "not only")
#13 clause: form fragment; negation "not"; modifier "only"
#14 clause: form declarative; verb "was"; complement #15 "the series"
#15 nominal "the series": head "series", other words "the"
#16 clause: form nonfinite; verb "released"; negation "not"; modifier "yet"
#17 nominal "it": head "it"
#18 clause: form declarative; verb "help"; auxiliary "did"; negation "n't"; subject #17 "it"; complement #19 "the the main character"
#19 nominal "the the main character": head "character", other words "the" "the" "main"
#20 nominal "whose name": head "name", other words "whose"
#21 clause: form declarative; verb "revealed"; auxiliary "has"; auxiliary "been"; negation "not"; subject #20 "whose name"; modifier "even"; modifier "yet"
#22 clause: form declarative; verb "looked"; modifier "rather"; modifier "generic"
#23 clause: form nonfinite; verb "having"; complement #25 "only black hair and clothes"
#24 nominal "only black hair": head "hair", other words "only" "black"
#25 coordination "and" joins #24 "only black hair" | #26 "clothes"
#26 nominal "clothes": head "clothes"
#27 coordination "and" joins #23 (verb "having") | #28 (verb "wielding")
#28 clause: form nonfinite; verb "wielding"; complement #29 "a katana"
#29 nominal "a katana": head "katana", other words "a"
#30 relation with no marker: from #15 "the series" to #16 (verb "released")
#31 relation with no marker: from #19 "the the main character" to #21 (verb "revealed")
#32 relation with no marker: from #19 "the the main character" to #22 (verb "looked")
#33 relation with no marker: from #19 "the the main character" to #27 "having … and wielding"
DeepSeek: L3 'on Twitter and other social media': 'other social media' made subject of 'point' votes ["L3"]
local: pWrong 0.78; #8 p=0.78 wrong L3 'and but' "and" joins "Twitter" and "other social media", not the two clauses


#### s426 (real, 18 words)
"A raspberry bush has 6 clusters of 20 fruit each and 67 individual fruit scattered across the bush."
#0 verbs of the whole circuit: "has", "scattered"
#1 nominal "A raspberry bush": head "bush", other words "A" "raspberry"
#2 clause: form declarative; verb "has"; subject #1 "A raspberry bush"; complement #7 "6 clusters … each and 67 individual fruit"
#3 nominal "6 clusters": head "clusters", other words "6"
#4 relation marked "of": from #3 "6 clusters" to #5 "20 fruit"
#5 nominal "20 fruit": head "fruit", other words "20"
#6 nominal "each": head "each"
#7 coordination "and" joins #3 "6 clusters" | #6 "each" | #8 "67 individual fruit"
#8 nominal "67 individual fruit": head "fruit", other words "67" "individual"
#9 clause: form nonfinite; verb "scattered"
#10 relation marked "across": from #9 (verb "scattered") to #11 "the bush"
#11 nominal "the bush": head "bush", other words "the"
#12 relation with no marker: from #2 (verb "has") to #9 (verb "scattered")
DeepSeek: L3 'each' is a conjunct nominal of what the bush has votes ["L3"]
local: pWrong 0.06; #7 p=0.99 wrong L3 'each' coordination joins "6 clusters" and "67 individual fruit", not "each"
other circuit (L8): only here: 10-10 conjunction @[11+4+9] / clause 14 form nonfinite / clause 3 complement [11+4+9] / coordination [11+4+9] conjunct 11 / coordination [11+4+9] conjunct 4 / coordination [11+4+9] conjunct 9 / relation (3>14) from 3 / relation (3>14) to 14 || only there: 10-10 conjunction @[14+3] / clause 14 form declarative / clause 14 subject 11 / clause 3 complement 4 / coordination [14+3] conjunct 14 / coordination [14+3] conjunct 3 / relation (7>9) from 7 / relation (7>9) to 9

#### s149 (nlu, 13 words)
"What is the relationship between Team_ID and School_ID , and group by attribute ACC_Road?"
#0 verbs of the whole circuit: "is", "group"
#1 nominal "What": head "What"
#2 clause: form interrogative; verb "is"; subject #3 "the relationship"; complement #1 "What"
#3 nominal "the relationship": head "relationship", other words "the"
#4 relation marked "between": from #3 "the relationship" to #6 "Team_ID and School_ID"
#5 nominal "Team_ID": head "Team_ID"
#6 coordination "and" joins #5 "Team_ID" | #7 "School_ID"
#7 nominal "School_ID": head "School_ID"
#8 coordination "and" joins #2 (verb "is") | #9 (verb "group")
#9 clause: form interrogative; verb "group"
#10 relation marked "by": from #9 (verb "group") to #11 "attribute ACC_Road"
#11 nominal "attribute ACC_Road": head "ACC_Road", other words "attribute"
DeepSeek: L1 'group by attribute ACC_Road' is imperative but written interrogative votes ["L1"]
local: pWrong 0.36; 
other circuit (L8): only here: 11-11 dependent @11 / 12-12 head @11 / clause 9 form interrogative || only there: 11-11 head @11 / 12-12 dependent @11 / clause 9 form imperative

#### s200 (nlu, 34 words)
"For those employees who do not work in departments with managers that have ids between 100 and 200, a line chart shows the change of commission_pct over hire_date, and sort X in asc order."
#0 verbs of the whole circuit: "work", "have", "shows", "sort"
#1 relation marked "For": from #4 (verb "work") to #2 "those employees"
#2 nominal "those employees": head "employees", other words "those"
#3 nominal "who": head "who"
#4 clause: form declarative; verb "work"; auxiliary "do"; negation "not"; subject #3 "who"
#5 relation marked "in": from #4 (verb "work") to #6 "departments"
#6 nominal "departments": head "departments"
#7 relation marked "with": from #6 "departments" to #8 "managers"
#8 nominal "managers": head "managers"
#9 relation marked "that": from #8 "managers" to #10 (verb "have")
#10 clause: form declarative; verb "have"; complement #11 "ids"
#11 nominal "ids": head "ids"
#12 relation marked "between": from #10 (verb "have") to #14 "100 and 200"
#13 nominal "100": head "100"
#14 coordination "and" joins #13 "100" | #15 "200"
#15 nominal "200": head "200"
#16 nominal "a line chart": head "chart", other words "a" "line"
#17 clause: form declarative; verb "shows"; subject #16 "a line chart"; complement #18 "the change"
#18 nominal "the change": head "change", other words "the"
#19 relation marked "of": from #18 "the change" to #20 "commission_pct"
#20 nominal "commission_pct": head "commission_pct"
#21 relation marked "over": from #17 (verb "shows") to #22 "hire_date"
#22 nominal "hire_date": head "hire_date"
#23 coordination "and" joins #17 (verb "shows") | #24 (verb "sort")
#24 clause: form imperative; verb "sort"; complement #25 "X"
#25 nominal "X": head "X"
#26 relation marked "in": from #24 (verb "sort") to #27 "asc order"
#27 nominal "asc order": head "order", other words "asc"
DeepSeek: L3 'For' starts at 'who do not work', not at the main clause votes ["L3"]
local: pWrong 0.68; #4 p=0.68 wrong L3 'who' the subject is missing; "who" is the marker of a relation from "employees"
other circuit (L8): only here: 0-0 marker @(4>1) / 14-14 marker @(12>[15+17]) / 26-26 marker @(21>27) / relation (12>[15+17]) from 12 / relation (12>[15+17]) to [15+17] / relation (21>27) from 21 / relation (21>27) to 27 / relation (4>1) from 4 / relation (4>1) to 1 || only there: 0-0 marker @(21>1) / 14-14 marker @(13>[15+17]) / 26-26 marker @(22>27) / relation (13>[15+17]) from 13 / relation (13>[15+17]) to [15+17] / relation (1>4) from 1 / relation (1>4) to 4 / relation (21>1) from 21 / relation (21>1) to 1 / relation (22>27) from 22 / relation (22>27) to 27

#### s595 (real, 9 words)
"For example: *little me in the countryside*."
#0 verbs of the whole circuit: none; 1 fragment clause with no verb
#1 clause: form fragment; complement #2 "me"; modifier "For"; modifier "example"; modifier "*"; modifier "little"; modifier "*"
#2 nominal "me": head "me"
#3 relation marked "in": from #1 (fragment: "For example * little me … *") to #4 "the countryside"
#4 nominal "the countryside": head "countryside", other words "the"
DeepSeek: L3 'little' held as clause modifier splits the nominal 'little me' votes ["L3"]
local: pWrong 0.72; #1 p=0.72 wrong L3 'For' 'example' "For example" is a fixed discourse phrase, not two clause modifiers
other circuit (L8): only here: 8-8 modifier @0 || only there: 8-8 dependent @6

#### s513 (real, 27 words)
"What are the main methods used by car manufacturers to reduce emissions in their ICE cars besides trying to lower the amount of fuel the engine uses?"
#0 verbs of the whole circuit: "are", "used", "reduce", "trying", "lower", "uses"
#1 nominal "What": head "What"
#2 clause: form interrogative; verb "are"; subject #3 "the main methods"; complement #1 "What"
#3 nominal "the main methods": head "methods", other words "the" "main"
#4 clause: form nonfinite; verb "used"
#5 relation marked "by": from #4 (verb "used") to #6 "car manufacturers"
#6 nominal "car manufacturers": head "manufacturers", other words "car"
#7 relation marked "to": from #2 (verb "are") to #8 (verb "reduce")
#8 clause: form nonfinite; verb "reduce"; complement #9 "emissions"
#9 nominal "emissions": head "emissions"
#10 relation marked "in": from #9 "emissions" to #11 "their ICE cars"
#11 nominal "their ICE cars": head "cars", other words "their" "ICE"
#12 relation marked "besides": from #9 "emissions" to #13 (verb "trying")
#13 clause: form nonfinite; verb "trying"
#14 relation marked "to": from #13 (verb "trying") to #15 (verb "lower")
#15 clause: form nonfinite; verb "lower"; complement #16 "the amount"
#16 nominal "the amount": head "amount", other words "the"
#17 relation marked "of": from #16 "the amount" to #18 "fuel"
#18 nominal "fuel": head "fuel"
#19 nominal "the engine": head "engine", other words "the"
#20 clause: form declarative; verb "uses"; subject #19 "the engine"
#21 relation with no marker: from #3 "the main methods" to #4 (verb "used")
DeepSeek: L6 'the engine uses' is tied to nothing; 'fuel' is its object votes ["L6"]
local: pWrong 0.07; #7 p=0.85 wrong L3 'to' "to reduce" is a purpose modifier of "used", not a relation from "are"
other circuit (L8): only here: 16-16 marker @(11>17) / 9-9 marker @(1>10) / relation (11>17) from 11 / relation (11>17) to 17 / relation (1>10) from 1 / relation (1>10) to 10 || only there: 16-16 marker @(2>17) / 9-9 marker @(5>10) / relation (20>26) from 20 / relation (20>26) to 26 / relation (2>17) from 2 / relation (2>17) to 17 / relation (5>10) from 5 / relation (5>10) to 10

#### s275 (nlu, 6 words)
"Delete from contacts 555-111-8888."
#0 verbs of the whole circuit: "Delete"
#1 clause: form imperative; verb "Delete"
#2 relation marked "from": from #1 (verb "Delete") to #3 "contacts"
#3 nominal "contacts": head "contacts"
#4 nominal "555 111 8888": head "8888", other words "555" "111"
#5 relation with no marker: from #3 "contacts" to #4 "555 111 8888"
DeepSeek: L3 the number is the object of 'Delete', not a dependent of 'contacts' votes ["L3"]
local: pWrong 0.32; 
other circuit (L8): only here: relation (2>3) from 2 / relation (2>3) to 3 || only there: clause 0 complement 3

#### s586 (real, 10 words)
"What about when twice the number is divided by 5?"
#0 verbs of the whole circuit: "divided"; 1 fragment clause with no verb
#1 nominal "What": head "What"
#2 relation marked "about": from #7 (fragment: "") to #3 (verb "divided")
#3 clause: form declarative; verb "divided"; auxiliary "is"; subject #4 "the number"; complement #1 "What"; modifier "when"; modifier "twice"
#4 nominal "the number": head "number", other words "the"
#5 relation marked "by": from #3 (verb "divided") to #6 "5"
#6 nominal "5": head "5"
#7 clause: form fragment
DeepSeek: L3 'twice' is a clause modifier and 'What' a complement of 'divided' votes ["L3"]
local: pWrong 0.73; #3 p=0.73 wrong L1 'What' a question word held as a complement of "divided"; it belongs to the outer fragment
other circuit (L8): only here: 1-1 marker @(()>2) / 2-2 modifier @2 / 3-3 modifier @2 / 4-4 dependent @4 / 5-5 head @4 / 6-6 auxiliary @2 / 7-7 verb @2 / 8-8 marker @(2>9) / clause () form fragment / clause 2 complement 0 / clause 2 form declarative / clause 2 subject 4 / relation (()>2) from () / relation (()>2) to 2 / relation (2>9) from 2 / relation (2>9) to 9 || only there: 1-1 modifier @1 / 2-2 marker @(1>6) / 3-3 dependent @3 / 4-4 dependent @3 / 5-5 head @3 / 6-6 auxiliary @6 / 7-7 verb @6 / 8-8 marker @(6>9) / clause 1 complement 0 / clause 1 form fragment / clause 6 form declarative / clause 6 subject 3 / relation (1>6) from 1 / relation (1>6) to 6 / relation (6>9) from 6 / relation (6>9) to 9

#### s448 (real, 17 words)
"Can you elaborate on \"I froze when I was jogging\"? Include some words in all capital letters."
#0 verbs of the whole circuit: "elaborate", "Include"
#1 clause: form interrogative; verb "elaborate"; auxiliary "Can"; subject #2 "you"; complement #5 "froze when I was jogging"
#2 nominal "you": head "you"
#3 relation marked "on": from #1 (verb "elaborate") to #4 "I"
#4 nominal "I": head "I"
#5 nominal "froze when I was jogging": head "froze when I was jogging"
#6 clause: form imperative; verb "Include"; complement #7 "some words"
#7 nominal "some words": head "words", other words "some"
#8 relation marked "in": from #6 (verb "Include") to #9 "all capital letters"
#9 nominal "all capital letters": head "letters", other words "all" "capital"
DeepSeek: L3 'I froze when I was jogging' split: 'I' ends the 'on' relation votes ["L3"]
local: pWrong 0.41; 
other circuit (L8): only here: 4-4 head @4 / 5-9 head @5 / clause 0 complement 5 || only there: 4-9 head @4

#### s053 (nlu, 4 words)
"call Nayeli 's daughter"
#0 verbs of the whole circuit: "call"
#1 clause: form imperative; verb "call"; complement #2 "Nayeli"; complement #3 "s daughter"
#2 nominal "Nayeli": head "Nayeli"
#3 nominal "s daughter": head "daughter", other words "s"
DeepSeek: L3 'Nayeli' and 's daughter' are two complements; the 's tie is lost votes ["L3"]
local: pWrong 0.29; 
other circuit (L8): only here: 2-2 dependent @2 / 3-3 head @2 / clause 0 complement 1 / clause 0 complement 2 || only there: 2-2 marker @(3>1) / 3-3 head @3 / clause 0 complement 3 / relation (3>1) from 3 / relation (3>1) to 1

#### s279 (nlu, 9 words)
"how do you separate a yolk from egg white"
#0 verbs of the whole circuit: "separate"
#1 clause: form interrogative; verb "separate"; auxiliary "do"; subject #2 "you"; complement #3 "a yolk"; modifier "how"; modifier "white"
#2 nominal "you": head "you"
#3 nominal "a yolk": head "yolk", other words "a"
#4 relation marked "from": from #3 "a yolk" to #5 "egg"
#5 nominal "egg": head "egg"
DeepSeek: L3 'egg white': 'white' held as a clause modifier, splitting the nominal votes ["L3"]
local: pWrong 0.08; #1 p=0.97 wrong L3 'white' a nominal word held as a modifier; "egg white" is one nominal
other circuit (L8): only here: 6-6 marker @(4>7) / 7-7 head @7 / 8-8 modifier @0 / relation (4>7) from 4 / relation (4>7) to 7 || only there: 6-6 marker @(0>7) / 7-7 dependent @7 / 8-8 head @7 / relation (0>7) from 0 / relation (0>7) to 7

#### s126 (nlu, 17 words)
"Write an email to John Smith, no I mean to Jonh Jones and attach the flight schedule."
#0 verbs of the whole circuit: "Write", "mean", "attach"
#1 clause: form imperative; verb "Write"; complement #2 "an email"
#2 nominal "an email": head "email", other words "an"
#3 relation marked "to": from #2 "an email" to #4 "John Smith"
#4 nominal "John Smith": head "Smith", other words "John"
#5 clause: form declarative; verb "mean"; subject #6 "I"; discourse "no"
#6 nominal "I": head "I"
#7 relation marked "to": from #5 (verb "mean") to #8 "Jonh Jones"
#8 nominal "Jonh Jones": head "Jones", other words "Jonh"
#9 coordination "and" joins #1 (verb "Write") | #5 (verb "mean") | #10 (verb "attach")
#10 clause: form imperative; verb "attach"; complement #11 "the flight schedule"
#11 nominal "the flight schedule": head "schedule", other words "the" "flight"
DeepSeek: L3 'I mean' is coordinated with the commands 'Write' and 'attach' votes ["L3"]
local: pWrong 0.80; #9 p=0.80 wrong L3 'mean' the coordination joins "Write" and "attach", not the parenthetical "no I mean to Jonh Jones"
other circuit (L8): only here: 12-12 conjunction @[0+13+6] / coordination [0+13+6] conjunct 0 / coordination [0+13+6] conjunct 13 / coordination [0+13+6] conjunct 6 || only there: 12-12 conjunction @[13+6] / coordination [13+6] conjunct 13 / coordination [13+6] conjunct 6

#### s118 (nlu, 13 words)
"cancel this team meeting on Monday the 26th from 5:00 to 5:30 PM"
#0 verbs of the whole circuit: "cancel"
#1 clause: form imperative; verb "cancel"; complement #2 "this team meeting"
#2 nominal "this team meeting": head "meeting", other words "this" "team"
#3 relation marked "on": from #2 "this team meeting" to #4 "Monday the 26th"
#4 nominal "Monday the 26th": head "26th", other words "Monday" "the"
#5 relation marked "from": from #2 "this team meeting" to #6 "5:00"
#6 nominal "5:00": head "5:00"
#7 relation marked "to": from #1 (verb "cancel") to #8 "5:30 PM"
#8 nominal "5:30 PM": head "PM", other words "5:30"
DeepSeek: L3 'from' starts at the meeting, 'to' at the clause votes ["L3"]
local: pWrong 0.15; 
other circuit (L8): only here: 10-10 marker @(0>11) / relation (0>11) from 0 / relation (0>11) to 11 || only there: 10-10 marker @(1>11) / relation (1>11) from 1 / relation (1>11) to 11

#### s424 (real, 19 words)
"Once data is collected it must be used fairly, stored safely, and cannot be kept for longer than necessary."
#0 verbs of the whole circuit: "collected", "used", "stored", "kept"
#1 nominal "Once data": head "data", other words "Once"
#2 clause: form declarative; verb "collected"; auxiliary "is"; subject #1 "Once data"
#3 nominal "it": head "it"
#4 clause: form declarative; verb "used"; auxiliary "must"; auxiliary "be"; subject #3 "it"; modifier "fairly"
#5 clause: form nonfinite; verb "stored"; modifier "safely"
#6 coordination "and" joins #5 (verb "stored") | #7 (verb "kept")
#7 clause: form declarative; verb "kept"; auxiliary "cannot"; auxiliary "be"; subject #3 "it"; modifier "for"; modifier "longer"
#8 relation marked "than": from #7 (verb "kept") to #9 "necessary"
#9 nominal "necessary": head "necessary"
#10 relation with no marker: from #2 (verb "collected") to #4 (verb "used")
DeepSeek: L3 'Once' is a subordinating marker, not a dependent of 'data' votes ["L3"]
local: pWrong 0.02; #1 p=0.68 wrong L3 'Once' a time word held in the nominal; it is a clause modifier | #7 p=0.82 wrong L3 'for' a linking word held as a modifier; it is the marker of a relation
other circuit (L8): only here: 0-0 dependent @0 / 1-1 head @0 / 11-11 conjunction @[12+9] / 12-12 auxiliary @12 / 15-15 modifier @12 / 16-16 modifier @12 / 18-18 head @18 / clause 12 form declarative / clause 12 subject 4 / clause 2 subject 0 / clause 9 form nonfinite / coordination [12+9] conjunct 12 / coordination [12+9] conjunct 9 / relation (2>5) from 2 / relation (2>5) to 5 || only there: 0-0 marker @(5>2) / 1-1 head @1 / 11-11 conjunction @[12+5+9] / 12-12 negation @12 / 15-15 marker @(12>16) / 16-16 head @16 / 18-18 modifier @18 / clause 12 form imperative / clause 18 form fragment / clause 2 subject 1 / clause 9 form declarative / coordination [12+5+9] conjunct 12 / coordination [12+5+9] conjunct 5 / coordination [12+5+9] conjunct 9 / relation (12>16) from 12 / relation (12>16) to 16 / relation (12>18) attachment ambiguous / relation (5>2) from 5 / relation (5>2) to 2

#### s267 (nlu, 7 words)
"When is my next meeting Andrew mark"
#0 verbs of the whole circuit: "is"
#1 clause: form interrogative; verb "is"; subject #2 "my next meeting Andrew mark"; modifier "When"
#2 nominal "my next meeting Andrew mark": head "mark", other words "my" "next" "meeting" "Andrew"
DeepSeek: L3 'my next meeting' merged with 'Andrew mark', headed 'mark' votes ["L8","L3","L3"]
local: pWrong 0.05; 
other circuit (L8): only here: 4-4 dependent @2 / 5-5 dependent @2 / 6-6 head @2 || only there: 4-4 head @2 / 5-6 head @5 / clause 0 complement 5

#### s268 (nlu, 6 words)
"start reading that alan partridge book"
#0 verbs of the whole circuit: "start", "reading"; 1 fragment clause with no verb
#1 clause: form imperative; verb "start"
#2 clause: form nonfinite; verb "reading"
#3 relation marked "that": from #2 (verb "reading") to #6 (fragment: "alan partridge book")
#4 nominal "alan partridge book": head "book", other words "alan" "partridge"
#5 relation with no marker: from #1 (verb "start") to #2 (verb "reading")
#6 clause: form fragment; complement #4 "alan partridge book"
DeepSeek: L3 'that' is a determiner of 'book', held as relation marker votes ["L3"]
local: pWrong 0.77; #3 p=0.77 wrong L3 'that' the marker "that" is a demonstrative nominal word of "book", not a relation marker | #6 p=0.60 wrong L3 'alan partridge book' a nominal is held as a fragment clause; it is the complement of #2
other circuit (L8): only here: 2-2 marker @(1>(3)) / 3-3 dependent @3 / 4-4 dependent @3 / 5-5 head @3 / clause (3) complement 3 / clause (3) form fragment / relation (1>(3)) from 1 / relation (1>(3)) to (3) || only there: 2-2 dependent @2 / 3-3 dependent @2 / 4-4 dependent @2 / 5-5 head @2 / clause 1 complement 2

#### s209 (nlu, 35 words)
"For those records from the products and each product's manufacturer, find name and code , and group by attribute founder, and visualize them by a bar chart, and show in ascending by the Y please."
#0 verbs of the whole circuit: "find", "group", "visualize", "show"
#1 relation marked "For": from #9 (verb "find") to #5 "those records … and … manufacturer"
#2 nominal "those records": head "records", other words "those"
#3 relation marked "from": from #2 "those records" to #4 "the products"
#4 nominal "the products": head "products", other words "the"
#5 coordination "and" joins #2 "those records" | #8 "manufacturer"
#6 nominal "each product": head "product", other words "each"
#7 relation marked "'s": from #8 "manufacturer" to #6 "each product"
#8 nominal "manufacturer": head "manufacturer"
#9 clause: form imperative; verb "find"; complement #11 "name and code"
#10 nominal "name": head "name"
#11 coordination "and" joins #10 "name" | #12 "code"
#12 nominal "code": head "code"
#13 coordination "and and and" joins #9 (verb "find") | #14 (verb "group") | #17 (verb "visualize") | #21 (verb "show")
#14 clause: form imperative; verb "group"
#15 relation marked "by": from #14 (verb "group") to #16 "attribute founder"
#16 nominal "attribute founder": head "founder", other words "attribute"
#17 clause: form imperative; verb "visualize"; complement #18 "them"
#18 nominal "them": head "them"
#19 relation marked "by": from #17 (verb "visualize") to #20 "a bar chart"
#20 nominal "a bar chart": head "chart", other words "a" "bar"
#21 clause: form imperative; verb "show"; discourse "please"
#22 relation marked "in": from #21 (verb "show") to #23 "ascending"
#23 nominal "ascending": head "ascending"
#24 relation marked "by": from #23 "ascending" to #25 "the Y"
#25 nominal "the Y": head "Y", other words "the"
DeepSeek: L3 'from the products and each product's manufacturer' coordinated as 'records and manufacturer' votes ["L3"]
local: pWrong 0.24; 
other circuit (L8): only here: 0-0 marker @(11>[1+10]) / 3-3 marker @(1>4) / 6-6 conjunction @[1+10] / coordination [1+10] conjunct 1 / coordination [1+10] conjunct 10 / relation (11>[1+10]) from 11 / relation (11>[1+10]) to [1+10] / relation (1>4) from 1 / relation (1>4) to 4 || only there: 0-0 marker @(11>1) / 3-3 marker @(1>[10+4]) / 6-6 conjunction @[10+4] / coordination [10+4] conjunct 10 / coordination [10+4] conjunct 4 / relation (11>1) from 11 / relation (11>1) to 1 / relation (1>[10+4]) from 1 / relation (1>[10+4]) to [10+4]

#### s067 (nlu, 3 words)
"plan for tomorrow"
#0 verbs of the whole circuit: none; 1 fragment clause with no verb
#1 nominal "plan": head "plan"
#2 relation marked "for": from #1 "plan" to #3 "tomorrow"
#3 nominal "tomorrow": head "tomorrow"
#4 clause: form fragment; complement #1 "plan"
DeepSeek: L1 'plan' is held as a noun in a fragment, so the command is lost votes ["L1","L1","L8"]
local: pWrong 0.53; 
other circuit (L8): only here: 0-0 head @0 / clause (0) complement 0 / clause (0) form fragment || only there: 0-0 verb @0 / clause 0 form imperative

#### s521 (real, 21 words)
"The watermark bit w is embedded by adjusting the magnitude relation\nbetween (q21)i/j/k and (q31)i/j/k."
#0 verbs of the whole circuit: "embedded", "adjusting"
#1 nominal "The watermark bit w": head "w", other words "The" "watermark" "bit"
#2 clause: form declarative; verb "embedded"; auxiliary "is"; subject #1 "The watermark bit w"
#3 relation marked "by": from #2 (verb "embedded") to #4 (verb "adjusting")
#4 clause: form nonfinite; verb "adjusting"; complement #5 "the magnitude relation"
#5 nominal "the magnitude relation": head "relation", other words "the" "magnitude"
#6 relation marked "between": from #5 "the magnitude relation" to #7 "q21 i j k and q31 i j k"
#7 nominal "q21 i j k and q31 i j k": head "q21)i/j/k and (q31)i/j/k"
DeepSeek: L3 'between (q21)i/j/k and (q31)i/j/k': both endpoints merged into one head votes ["L3"]
local: pWrong 0.02; 


#### s588 (real, 10 words)
"First, repeat the request above word for word without change."
#0 verbs of the whole circuit: "repeat"
#1 clause: form imperative; verb "repeat"; complement #2 "the request"; modifier "First"
#2 nominal "the request": head "request", other words "the"
#3 relation marked "above": from #1 (verb "repeat") to #4 "word"
#4 nominal "word": head "word"
#5 relation marked "for": from #1 (verb "repeat") to #6 "word"
#6 nominal "word": head "word"
#7 relation marked "without": from #6 "word" to #8 "change"
#8 nominal "change": head "change"
DeepSeek: L3 'above' is held as a marker; it modifies 'request' votes ["L3"]
local: pWrong 0.07; #3 p=0.86 wrong L3 'above' a linking word held as a modifier; it is the marker of a relation | #7 p=0.76 wrong L3 'without' the relation starts at the wrong end; it modifies the verb "repeat", not the nominal "word"
other circuit (L8): only here: 4-4 marker @(0>5) / 6-6 marker @(0>7) / 8-8 marker @(7>9) / relation (0>5) from 0 / relation (0>5) to 5 / relation (0>7) from 0 / relation (0>7) to 7 / relation (7>9) from 7 / relation (7>9) to 9 || only there: 4-4 modifier @0 / 6-6 marker @(5>7) / 8-8 marker @(0>9) / clause 0 complement 5 / relation (0>9) from 0 / relation (0>9) to 9 / relation (5>7) from 5 / relation (5>7) to 7

#### s145 (nlu, 12 words)
"I got my new card where do I go to activate it?"
#0 verbs of the whole circuit: "got", "go", "activate"
#1 nominal "I": head "I"
#2 clause: form declarative; verb "got"; subject #1 "I"; complement #3 "my new card"
#3 nominal "my new card": head "card", other words "my" "new"
#4 relation marked "where": from #3 "my new card" to #5 (verb "go")
#5 clause: form interrogative; verb "go"; auxiliary "do"; subject #6 "I"
#6 nominal "I": head "I"
#7 relation marked "to": from #5 (verb "go") to #8 (verb "activate")
#8 clause: form nonfinite; verb "activate"; complement #9 "it"
#9 nominal "it": head "it"
DeepSeek: L3 'where' starts a relation at 'card', outside its own question clause votes ["L3"]
local: pWrong 0.67; #4 p=0.67 wrong L3 'where' the relation starts at the wrong end; it is a question word modifying the verb "go", not tied to "my new card"
other circuit (L8): only here: 5-5 marker @(2>6) / relation (2>6) from 2 / relation (2>6) to 6 || only there: 5-5 head @5 / clause 6 complement 5 / relation (6>1) from 6 / relation (6>1) to 1

#### s514 (real, 29 words)
"Write a poem about two people who meet in a coffee shop and end your entire response with the exact phrase \"Is there anything else I can help with?\""
#0 verbs of the whole circuit: "Write", "meet", "end", "Is", "help"
#1 clause: form imperative; verb "Write"; complement #2 "a poem"
#2 nominal "a poem": head "poem", other words "a"
#3 relation marked "about": from #2 "a poem" to #4 "two people"
#4 nominal "two people": head "people", other words "two"
#5 relation marked "who": from #4 "two people" to #9 "meet … and end"
#6 clause: form declarative; verb "meet"
#7 relation marked "in": from #6 (verb "meet") to #8 "a coffee shop"
#8 nominal "a coffee shop": head "shop", other words "a" "coffee"
#9 coordination "and" joins #6 (verb "meet") | #10 (verb "end")
#10 clause: form imperative; verb "end"; complement #11 "your entire response"
#11 nominal "your entire response": head "response", other words "your" "entire"
#12 relation marked "with": from #10 (verb "end") to #13 "the exact phrase"
#13 nominal "the exact phrase": head "phrase", other words "the" "exact"
#14 clause: form declarative; verb "Is"; subject #15 "there"; complement #16 "anything else"
#15 nominal "there": head "there"
#16 nominal "anything else": head "anything", other words "else"
#17 nominal "I": head "I"
#18 clause: form declarative; verb "help"; auxiliary "can"; subject #17 "I"
#19 relation marked "with": from #18 (verb "help") to #16 "anything else"
#20 relation with no marker: from #13 "the exact phrase" to #14 (verb "Is")
#21 relation with no marker: from #16 "anything else" to #18 (verb "help")
DeepSeek: L3 'and' joins 'meet' with 'end'; it joins 'Write' with 'end' votes ["L3"]
local: pWrong 0.51; #5 p=0.51 wrong L3 'who' the relation ends at the wrong part; it should end at #6 (verb "meet") only, not include #10 (verb "end")
other circuit (L8): only here: 12-12 conjunction @[13+7] / 21-21 verb @21 / 22-22 head @22 / 23-23 head @23 / 24-24 dependent @23 / 25-25 head @25 / 26-26 auxiliary @26 / 27-27 verb @26 / 28-28 marker @(26>23) / 6-6 marker @(4>[13+7]) / clause 21 complement 23 / clause 21 form declarative / clause 21 subject 22 / clause 26 form declarative / clause 26 subject 25 / coordination [13+7] conjunct 13 / coordination [13+7] conjunct 7 / relation (23>26) from 23 / relation (23>26) to 26 / relation (26>23) from 26 / relation (26>23) to 23 / relation (4>[13+7]) from 4 / relation (4>[13+7]) to [13+7] || only there: 12-12 conjunction @[0+13] / 21-28 head @21 / 6-6 marker @(4>7) / coordination [0+13] conjunct 0 / coordination [0+13] conjunct 13 / relation (4>7) from 4 / relation (4>7) to 7

#### s581 (real, 8 words)
"Which observation indicates a chemical reaction took place?"
#0 verbs of the whole circuit: "indicates", "took"
#1 nominal "Which observation": head "observation", other words "Which"
#2 clause: form interrogative; verb "indicates"; subject #1 "Which observation"; complement #3 "a chemical reaction"
#3 nominal "a chemical reaction": head "reaction", other words "a" "chemical"
#4 clause: form declarative; verb "took"; complement #5 "place"
#5 nominal "place": head "place"
#6 coordination with no conjunction joins #2 (verb "indicates") | #4 (verb "took")
DeepSeek: L3 'took place' coordinated with the question clause, but it is its complement votes ["L3"]
local: pWrong 0.29; 
other circuit (L8): only here: clause 2 complement 3 / coordination [2+6] conjunct 2 / coordination [2+6] conjunct 6 || only there: clause 6 subject 3 / relation (2>6) from 2 / relation (2>6) to 6

#### s357 (real, 3 words)
"C. O_{2}"
#0 verbs of the whole circuit: none; 1 fragment clause with no verb
#1 nominal "C": head "C"
#2 clause: form fragment; discourse "O_{2"
#3 relation with no marker: from #2 (fragment: "O_ 2") to #1 "C"
DeepSeek: L2 'O_{2}' is content held as discourse; its place is lost votes ["L2"]
local: pWrong 0.73; #2 p=0.73 wrong L2 'O_{2}' a content word held as discourse
other circuit (L8): only here: 1-2 discourse @1 / clause 1 form fragment / relation (1>0) from 1 / relation (1>0) to 0 || only there: 1-1 head @1 / 2-2 head @2 / clause (1) complement 1 / clause (1) form fragment / relation ((1)>0) from (1) / relation ((1)>0) to 0 / relation (1>2) from 1 / relation (1>2) to 2

#### s508 (real, 21 words)
"d) Three boys are huddled over a handheld video game, which is against the rules and not permitted on school grounds."
#0 verbs of the whole circuit: "are", "is", "permitted"
#1 nominal "d Three boys": head "d) Three boys"
#2 clause: form declarative; verb "are"; subject #1 "d Three boys"; modifier "huddled"
#3 relation marked "over": from #2 (verb "are") to #4 "a handheld video game"
#4 nominal "a handheld video game": head "game", other words "a" "handheld" "video"
#5 nominal "which": head "which"
#6 clause: form declarative; verb "is"; subject #5 "which"
#7 relation marked "against": from #6 (verb "is") to #8 "the rules"
#8 nominal "the rules": head "rules", other words "the"
#9 coordination "and" joins #6 (verb "is") | #10 (verb "permitted")
#10 clause: form nonfinite; verb "permitted"; negation "not"
#11 relation marked "on": from #10 (verb "permitted") to #12 "school grounds"
#12 nominal "school grounds": head "grounds", other words "school"
#13 relation with no marker: from #4 "a handheld video game" to #9 "is … and not permitted"
DeepSeek: L3 'd)' merged into one head 'd) Three boys' votes ["L3"]
local: pWrong 0.23; 
other circuit (L8): only here: 0-2 head @0 / 10-10 head @10 / 3-3 verb @3 / 4-4 modifier @3 / clause 11 subject 10 / clause 3 subject 0 || only there: 0-0 head @0 / 1-1 dependent @1 / 10-10 marker @(6>[11+16]) / 2-2 head @1 / 3-3 auxiliary @3 / 4-4 verb @3 / clause (0) complement 0 / clause (0) form fragment / clause 3 subject 1

#### s362 (real, 3 words)
"\"Your invitation code\","
#0 verbs of the whole circuit: none; 1 fragment clause with no verb
#1 nominal "Your invitation": head "invitation", other words "Your"
#2 nominal "code": head "code"
#3 clause: form fragment; complement #1 "Your invitation"; complement #2 "code"
DeepSeek: L3 'Your invitation' and 'code' are split into two nominals votes ["L3"]
local: pWrong 0.47; 
other circuit (L8): only here: 0-0 dependent @0 / 1-1 head @0 / 2-2 head @2 / clause (0>2) complement 0 / clause (0>2) complement 2 / clause (0>2) form fragment || only there: 0-2 head @0 / clause (0) complement 0 / clause (0) form fragment

#### s282 (nlu, 8 words)
"change the station to eighty two point four"
#0 verbs of the whole circuit: "change"
#1 clause: form imperative; verb "change"; complement #2 "the station"; complement #5 "two point"
#2 nominal "the station": head "station", other words "the"
#3 relation marked "to": from #1 (verb "change") to #4 "eighty"
#4 nominal "eighty": head "eighty"
#5 nominal "two point": head "point", other words "two"
#6 nominal "four": head "four"
#7 relation with no marker: from #5 "two point" to #6 "four"
DeepSeek: L3 'eighty two point four' split; 'eighty' tied separately to 'station' votes ["L3"]
local: pWrong 0.43; 
other circuit (L8): only here: 4-4 head @4 / 5-5 dependent @5 / 6-6 head @5 / clause 0 complement 5 / relation (5>7) from 5 / relation (5>7) to 7 || only there: 4-4 dependent @4 / 5-5 dependent @4 / 6-6 head @4 / relation (4>7) from 4 / relation (4>7) to 7

#### s051 (nlu, 5 words)
"what events are upcoming today"
#0 verbs of the whole circuit: "are"
#1 nominal "what events": head "events", other words "what"
#2 clause: form interrogative; verb "are"; subject #1 "what events"; complement #3 "upcoming today"
#3 nominal "upcoming today": head "today", other words "upcoming"
DeepSeek: L3 'today' as nominal head; time words are clause modifiers votes ["L3"]
local: pWrong 0.03; #3 p=0.90 wrong L3 'upcoming' "upcoming" is an adjective modifying the subject; it should be a clause modifier, not a nominal word of "today"
other circuit (L8): only here: 3-3 dependent @3 / 4-4 head @3 / clause 2 complement 3 || only there: 3-3 modifier @2 / 4-4 modifier @2


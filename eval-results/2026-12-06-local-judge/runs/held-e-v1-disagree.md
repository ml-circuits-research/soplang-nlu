# local NO, DeepSeek accepted (10)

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
local: pWrong 0.71; #9 p=0.71 wrong L1 'go' a finite verb written as nonfinite; the relative clause is declarative


#### s170 (nlu, 43 words)
"For all employees who have the letters D or S in their first name, visualize a bar chart about the distribution of hire_date and the average of employee_id bin hire_date by weekday, I want to rank by the mean employee id in asc."
#0 verbs of the whole circuit: "have", "visualize", "want", "rank"
#1 relation marked "For": from #11 (verb "visualize") to #2 "all employees"
#2 nominal "all employees": head "employees", other words "all"
#3 nominal "who": head "who"
#4 clause: form declarative; verb "have"; subject #3 "who"; complement #5 "the letters"
#5 nominal "the letters": head "letters", other words "the"
#6 nominal "D": head "D"
#7 coordination "or" joins #6 "D" | #8 "S"
#8 nominal "S": head "S"
#9 relation marked "in": from #4 (verb "have") to #10 "their first name"
#10 nominal "their first name": head "name", other words "their" "first"
#11 clause: form imperative; verb "visualize"; complement #12 "a bar chart"
#12 nominal "a bar chart": head "chart", other words "a" "bar"
#13 relation marked "about": from #12 "a bar chart" to #17 "the distribution … and the average"
#14 nominal "the distribution": head "distribution", other words "the"
#15 relation marked "of": from #14 "the distribution" to #16 "hire_date"
#16 nominal "hire_date": head "hire_date"
#17 coordination "and" joins #14 "the distribution" | #18 "the average"
#18 nominal "the average": head "average", other words "the"
#19 relation marked "of": from #18 "the average" to #20 "employee_id bin"
#20 nominal "employee_id bin": head "bin", other words "employee_id"
#21 nominal "hire_date": head "hire_date"
#22 relation marked "by": from #11 (verb "visualize") to #23 "weekday"
#23 nominal "weekday": head "weekday"
#24 nominal "I": head "I"
#25 clause: form declarative; verb "want"; subject #24 "I"
#26 relation marked "to": from #25 (verb "want") to #27 (verb "rank")
#27 clause: form nonfinite; verb "rank"
#28 relation marked "by": from #27 (verb "rank") to #29 "the mean employee id"
#29 nominal "the mean employee id": head "id", other words "the" "mean" "employee"
#30 relation marked "in": from #27 (verb "rank") to #31 "asc"
#31 nominal "asc": head "asc"
#32 relation with no marker: from #2 "all employees" to #4 (verb "have")
#33 relation with no marker: from #5 "the letters" to #7 "D or S"
#34 relation with no marker: from #20 "employee_id bin" to #21 "hire_date"
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8"]
local: pWrong 0.95; #22 p=0.95 wrong L3 'by' the marker ties the wrong relation; "bin hire_date by weekday" is one operation on hire_date, not a relation from visualize to weekday
other circuit (L3): only here: 0-0 marker @(14>1) / 28-28 head @27 / 29-29 head @29 / 3-3 head @3 / 41-41 marker @(35>42) / clause 4 subject 3 / relation (14>1) from 14 / relation (14>1) to 1 / relation (1>4) from 1 / relation (1>4) to 4 / relation (27>29) from 27 / relation (27>29) to 29 / relation (35>42) from 35 / relation (35>42) to 42 || only there: 0-0 marker @(33>1) / 28-28 dependent @27 / 29-29 head @27 / 3-3 marker @(1>[14+4]) / 41-41 marker @(37>42) / coordination [14+4] conjunct 14 / coordination [14+4] conjunct 4 / relation (14>31) attachment ambiguous / relation (1>[14+4]) from 1 / relation (1>[14+4]) to [14+4] / relation (33>1) from 33 / relation (33>1) to 1 / relation (37>42) from 37 / relation (37>42) to 42 / relation (4>11) attachment ambiguous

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
local: pWrong 1.00; #0 p=0.99 wrong L1 'ascending' is no verb here | #23 p=1.00 wrong L1 'ascending' is no verb here
other circuit (L3): only here: 30-30 verb @30 / clause 30 form nonfinite || only there: 30-30 head @30

#### s266 (nlu, 9 words)
"tell me the traffic condition from here to home"
#0 verbs of the whole circuit: "tell"
#1 clause: form imperative; verb "tell"; complement #2 "me"; complement #3 "the traffic condition"
#2 nominal "me": head "me"
#3 nominal "the traffic condition": head "condition", other words "the" "traffic"
#4 relation marked "from": from #3 "the traffic condition" to #5 "here"
#5 nominal "here": head "here"
#6 relation marked "to": from #1 (verb "tell") to #7 "home" (start ambiguous)
#7 nominal "home": head "home"
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8"]
local: pWrong 0.73; #6 p=0.73 wrong L3 'to' the relation starts from the wrong end; "from here to home" is one phrase so "to" should start from #5 "here"


#### s307 (real, 2 words)
"Permafrost thawing"
#0 verbs of the whole circuit: "thawing"
#1 nominal "Permafrost": head "Permafrost"
#2 clause: form declarative; verb "thawing"; subject #1 "Permafrost"
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8"]
local: pWrong 0.99; #2 p=0.99 wrong L1 'thawing' a nonfinite verb form cannot make a sentence alone; the clause should be nonfinite
other circuit (L1): only here: 0-0 head @0 / 1-1 verb @1 / clause 1 form declarative / clause 1 subject 0 || only there: 0-0 verb @0 / 1-1 head @1 / clause 0 complement 1 / clause 0 form imperative

#### s335 (real, 5 words)
"Q & A # 4"
#0 verbs of the whole circuit: none; 1 fragment clause with no verb
#1 nominal "Q": head "Q"
#2 coordination "&" joins #1 "Q" | #3 "A # 4"
#3 nominal "A # 4": head "4", other words "A" "#"
#4 clause: form fragment; complement #2 "Q & A # 4"
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8","L8","L8"]
local: pWrong 0.77; #3 p=0.77 wrong L3 'A # 4' head should be "A" not "4"; "A # 4" is one nominal with "A" as head
other circuit (L3): only here: 3-3 dependent @2 / 4-4 head @2 || only there: 3-3 head @2 / 4-4 head @4 / relation ([0+2]>4) from [0+2] / relation ([0+2]>4) to 4

#### s466 (real, 30 words)
"The topic of quantum entanglement is at the heart of the disparity between classical and quantum physics: entanglement is a primary feature of quantum mechanics not present in classical mechanics."
#0 verbs of the whole circuit: "is", "is"
#1 nominal "The topic": head "topic", other words "The"
#2 relation marked "of": from #1 "The topic" to #3 "quantum entanglement"
#3 nominal "quantum entanglement": head "entanglement", other words "quantum"
#4 clause: form declarative; verb "is"; subject #1 "The topic"
#5 relation marked "at": from #4 (verb "is") to #6 "the heart"
#6 nominal "the heart": head "heart", other words "the"
#7 relation marked "of": from #6 "the heart" to #8 "the disparity"
#8 nominal "the disparity": head "disparity", other words "the"
#9 relation marked "between": from #4 (verb "is") to #11 "classical and quantum physics"
#10 nominal "classical": head "classical"
#11 coordination "and" joins #10 "classical" | #12 "quantum physics"
#12 nominal "quantum physics": head "physics", other words "quantum"
#13 nominal "entanglement": head "entanglement"
#14 clause: form declarative; verb "is"; subject #13 "entanglement"; complement #15 "a primary feature"
#15 nominal "a primary feature": head "feature", other words "a" "primary"
#16 relation marked "of": from #15 "a primary feature" to #17 "quantum mechanics"
#17 nominal "quantum mechanics": head "mechanics", other words "quantum"
#18 relation with no marker, negation "not": from #14 (verb "is") to #19 "present"
#19 nominal "present": head "present"
#20 relation marked "in": from #19 "present" to #21 "classical mechanics"
#21 nominal "classical mechanics": head "mechanics", other words "classical"
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8"]
local: pWrong 0.72; #9 p=0.72 wrong L3 'between classical and quantum physics' the relation "between" ends at the wrong nominal; it belongs to "the disparity", not to the verb "is"
other circuit (L1): only here: 12-12 marker @(5>[13+15]) / 25-25 negation @(18>26) / 26-26 head @26 / 27-27 marker @(26>28) / relation (18>26) from 18 / relation (18>26) to 26 / relation (26>28) from 26 / relation (26>28) to 28 / relation (5>[13+15]) from 5 / relation (5>[13+15]) to [13+15] || only there: 12-12 marker @(10>[13+15]) / 25-25 negation @18 / 26-26 modifier @18 / 27-27 marker @(18>28) / relation (10>[13+15]) from 10 / relation (10>[13+15]) to [13+15] / relation (18>28) from 18 / relation (18>28) to 28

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
local: pWrong 0.78; #5 p=0.78 wrong L3 'to' the marker "to" does not link "rewrite" to "the president"; the relation is from "a serious tone" to "the president"


#### s479 (real, 22 words)
"You can’t make it random or make it predict 2 same results in a row if a new game is started."
#0 verbs of the whole circuit: "make", "make", "predict", "started"
#1 nominal "You": head "You"
#2 clause: form declarative; verb "make"; auxiliary "ca"; negation "n’t"; subject #1 "You"; complement #3 "it"; modifier "random"
#3 nominal "it": head "it"
#4 coordination "or" joins #2 (verb "make") | #5 (verb "make")
#5 clause: form imperative; verb "make"
#6 nominal "it": head "it"
#7 clause: form nonfinite; verb "predict"; subject #6 "it"; complement #8 "2 same results"
#8 nominal "2 same results": head "results", other words "2" "same"
#9 relation marked "in": from #8 "2 same results" to #10 "a row"
#10 nominal "a row": head "row", other words "a"
#11 relation marked "if": from #7 (verb "predict") to #13 (verb "started")
#12 nominal "a new game": head "game", other words "a" "new"
#13 clause: form declarative; verb "started"; auxiliary "is"; subject #12 "a new game"
#14 relation with no marker: from #5 (verb "make") to #7 (verb "predict")
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8"]
local: pWrong 0.83; #5 p=0.83 wrong L1 'make' the clause is imperative; after "or" sharing the subject and auxiliary of the preceding clause it should be declarative or nonfinite, not imperative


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
local: pWrong 0.95; #0 p=0.59 wrong L1 'separated' is not a verb here; it is a predicate adjective after "became" | #6 p=0.95 wrong L1 'separated' is not a verb here; it is a predicate adjective | #7 p=0.94 wrong L3 'separated' a predicate adjective is not a clause; the relation has the wrong end


# local YES, DeepSeek rejected (63)

#### s059 (nlu, 5 words)
"Why is my payment pending?"
#0 verbs of the whole circuit: "pending"
#1 clause: form interrogative; verb "pending"; auxiliary "is"; subject #2 "my payment"; modifier "Why"
#2 nominal "my payment": head "payment", other words "my"
DeepSeek: L1 "'is' is the only verb, but written as auxiliary with 'pending' as verb" votes ["L1","L1","L1"]
local: pWrong 0.41; 
other circuit (L8): only here: 1-1 auxiliary @0 / 4-4 verb @0 || only there: 1-1 verb @0 / 4-4 modifier @0

#### s065 (nlu, 5 words)
"what alarms i have set"
#0 verbs of the whole circuit: "set"
#1 nominal "what alarms": head "alarms", other words "what"
#2 nominal "i": head "i"
#3 clause: form declarative; verb "set"; auxiliary "have"; subject #2 "i"; complement #1 "what alarms"
DeepSeek: L1 'what alarms i have set' is a question, written declarative votes ["L1","L8","L1"]
local: pWrong 0.13; 
other circuit (L8): only here: clause 3 form declarative || only there: clause 3 form interrogative

#### s067 (nlu, 3 words)
"plan for tomorrow"
#0 verbs of the whole circuit: none; 1 fragment clause with no verb
#1 nominal "plan": head "plan"
#2 relation marked "for": from #1 "plan" to #3 "tomorrow"
#3 nominal "tomorrow": head "tomorrow"
#4 clause: form fragment; complement #1 "plan"
DeepSeek: L1 'plan' is held as a noun in a fragment, so the command is lost votes ["L1","L1","L8"]
local: pWrong 0.07; 
other circuit (L8): only here: 0-0 head @0 / clause (0) complement 0 / clause (0) form fragment || only there: 0-0 verb @0 / clause 0 form imperative

#### s048 (nlu, 4 words)
"With Grubhub order Tacobell."
#0 verbs of the whole circuit: none; 1 fragment clause with no verb
#1 relation marked "With": from #4 (fragment: "Tacobell") to #2 "Grubhub order"
#2 nominal "Grubhub order": head "order", other words "Grubhub"
#3 nominal "Tacobell": head "Tacobell"
#4 clause: form fragment; complement #3 "Tacobell"
DeepSeek: L1 'order' is a noun head; the command 'order Tacobell' is lost votes ["L1"]
local: pWrong 0.49; 
other circuit (L8): only here: 0-0 marker @((3)>1) / 1-1 dependent @1 / 2-2 head @1 / clause (3) complement 3 / clause (3) form fragment / relation ((3)>1) from (3) / relation ((3)>1) to 1 || only there: 0-0 marker @(2>1) / 1-1 head @1 / 2-2 verb @2 / clause 2 complement 3 / clause 2 form imperative / relation (2>1) from 2 / relation (2>1) to 1

#### s050 (nlu, 4 words)
"With Grubhub order Tacobell."
#0 verbs of the whole circuit: none; 1 fragment clause with no verb
#1 relation marked "With": from #5 (fragment: "") to #2 "Grubhub order"
#2 nominal "Grubhub order": head "order", other words "Grubhub"
#3 nominal "Tacobell": head "Tacobell"
#4 relation with no marker: from #2 "Grubhub order" to #3 "Tacobell"
#5 clause: form fragment
DeepSeek: L5 "'order' is the verb, held as head of a nominal" votes ["L5"]
local: pWrong 0.52; #1 p=0.52 wrong L3 'With' the relation has no end; the fragment has no complement to receive it
other circuit (L8): only here: 0-0 marker @(()>1) / 1-1 dependent @1 / 2-2 head @1 / clause () form fragment / relation (()>1) from () / relation (()>1) to 1 / relation (1>3) from 1 / relation (1>3) to 3 || only there: 0-0 marker @(2>1) / 1-1 head @1 / 2-2 verb @2 / clause 2 complement 3 / clause 2 form imperative / relation (2>1) from 2 / relation (2>1) to 1

#### s115 (nlu, 17 words)
"Write an email to John Smith, no I mean to Jonh Jones and attach the flight schedule."
#0 verbs of the whole circuit: "Write", "mean", "attach"
#1 clause: form imperative; verb "Write"; complement #2 "an email"; modifier "no"
#2 nominal "an email": head "email", other words "an"
#3 relation marked "to": from #2 "an email" to #4 "John Smith"
#4 nominal "John Smith": head "Smith", other words "John"
#5 nominal "I": head "I"
#6 clause: form declarative; verb "mean"; subject #5 "I"
#7 relation marked "to": from #2 "an email" to #8 "Jonh Jones"
#8 nominal "Jonh Jones": head "Jones", other words "Jonh"
#9 coordination "and" joins #1 (verb "Write") | #6 (verb "mean") | #10 (verb "attach")
#10 clause: form imperative; verb "attach"; complement #11 "the flight schedule"
#11 nominal "the flight schedule": head "schedule", other words "the" "flight"
DeepSeek: L3 'I mean' is made a conjunct of 'and', which joins 'attach' votes ["L3"]
local: pWrong 0.62; #9 p=0.62 wrong L3 'and' the coordination joins Write and attach, not mean; "and" is a separate clause boundary
other circuit (L8): only here: 12-12 conjunction @[0+13+8] / 6-6 modifier @0 / 8-8 verb @8 / 9-9 marker @(1>10) / clause 8 form declarative / clause 8 subject 7 / coordination [0+13+8] conjunct 0 / coordination [0+13+8] conjunct 13 / coordination [0+13+8] conjunct 8 / relation (1>10) from 1 / relation (1>10) to 10 || only there: 12-12 conjunction @[13+6] / 6-6 discourse @6 / 8-8 verb @6 / 9-9 marker @(6>10) / clause 6 form declarative / clause 6 subject 7 / coordination [13+6] conjunct 13 / coordination [13+6] conjunct 6 / relation (6>10) from 6 / relation (6>10) to 10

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
local: pWrong 0.46; 
other circuit (L8): only here: clause 4 complement 5 / clause 4 subject 3 || only there: clause 1 complement 3 / clause 4 subject 5 / relation (4>1) from 4 / relation (4>1) to 1 / relation (4>7) from 4 / relation (4>7) to 7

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
local: pWrong 0.34; 
other circuit (L8): only here: 9-9 marker @([3+6]>10) / relation ([3+6]>10) from [3+6] / relation ([3+6]>10) to 10 || only there: 9-9 marker @(6>10) / relation (6>10) from 6 / relation (6>10) to 10

#### s120 (nlu, 13 words)
"book a train ticket weekend of the twenty sixth phoenix to los angeles"
#0 verbs of the whole circuit: "book"
#1 clause: form imperative; verb "book"; complement #2 "a train"; complement #3 "ticket weekend"
#2 nominal "a train": head "train", other words "a"
#3 nominal "ticket weekend": head "weekend", other words "ticket"
#4 relation marked "of": from #3 "ticket weekend" to #5 "the twenty sixth phoenix"
#5 nominal "the twenty sixth phoenix": head "phoenix", other words "the" "twenty" "sixth"
#6 relation marked "to": from #1 (verb "book") to #7 "los angeles"
#7 nominal "los angeles": head "angeles", other words "los"
DeepSeek: L3 'a train' and 'ticket weekend' split one nominal votes ["L3"]
local: pWrong 0.31; 
other circuit (L8): only here: 2-2 head @1 / 3-3 dependent @3 / 4-4 head @3 / 5-5 marker @(3>6) / clause 0 complement 3 / relation (3>6) from 3 / relation (3>6) to 6 || only there: 2-2 dependent @1 / 3-3 dependent @1 / 4-4 head @1 / 5-5 marker @(1>6) / relation (1>6) from 1 / relation (1>6) to 6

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
local: pWrong 0.18; 
other circuit (L8): only here: 12-12 modifier @6 / 7-7 verb @6 || only there: 12-12 verb @6 / 7-7 auxiliary @6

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
local: pWrong 0.70; #5 p=0.70 wrong L3 'make' "make" is a correction, not coordinated with "create" and "send"; "and" joins only those two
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
local: pWrong 0.40; 
other circuit (L8): only here: 10-10 modifier @9 / clause 9 complement 11 / relation (0>4) attachment ambiguous || only there: 10-10 marker @(9>11) / relation (9>11) from 9 / relation (9>11) to 11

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
local: pWrong 0.68; #4 p=0.68 wrong L3 'where' a question word is not a preposition; the relation should be a plain tie
other circuit (L8): only here: 5-5 marker @(2>6) / relation (2>6) from 2 / relation (2>6) to 6 || only there: 5-5 head @5 / clause 6 complement 5 / relation (6>1) from 6 / relation (6>1) to 1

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
local: pWrong 0.45; 
other circuit (L8): only here: 11-11 dependent @11 / 12-12 head @11 / clause 9 form interrogative || only there: 11-11 head @11 / 12-12 dependent @11 / clause 9 form imperative

#### s150 (nlu, 13 words)
"Update Facebook with update Facebook with 'I'm having a great day today'."
#0 verbs of the whole circuit: "Update"
#1 clause: form imperative; verb "Update"; complement #2 "Facebook"
#2 nominal "Facebook": head "Facebook"
#3 relation marked "with": from #1 (verb "Update") to #4 "update Facebook"
#4 nominal "update Facebook": head "Facebook", other words "update"
#5 relation marked "with": from #4 "update Facebook" to #6 "I 'm having a great day today"
#6 nominal "I 'm having a great day today": head "I'm having a great day today"
DeepSeek: L5 the second 'Update' held as a nominal dependent; its command is lost votes ["L5"]
local: pWrong 0.49; 
other circuit (L8): only here: 5-5 marker @(3>6) / 6-12 head @6 / relation (3>6) from 3 / relation (3>6) to 6 || only there: 10-10 dependent @9 / 11-11 head @9 / 12-12 modifier @7 / 5-5 marker @(0>7) / 6-6 head @6 / 7-7 auxiliary @7 / 8-8 verb @7 / 9-9 dependent @9 / clause 7 complement 9 / clause 7 form declarative / clause 7 subject 6 / relation (0>7) from 0 / relation (0>7) to 7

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
local: pWrong 0.49; 
other circuit (L8): only here: 0-0 marker @(5>1) / 11-11 conjunction @[12+7] / 13-13 conjunction @[15+5] / 18-18 conjunction @[15+21] / 6-6 marker @(5>[12+7]) / 9-9 marker @(7>10) / coordination [12+7] conjunct 12 / coordination [12+7] conjunct 7 / coordination [15+21] conjunct 15 / coordination [15+21] conjunct 21 / coordination [15+5] conjunct 15 / coordination [15+5] conjunct 5 / relation (5>1) from 5 / relation (5>1) to 1 / relation (5>[12+7]) from 5 / relation (5>[12+7]) to [12+7] / relation (7>10) from 7 / relation (7>10) to 10 || only there: 0-0 marker @(26>1) / 11-11 conjunction @[10+12] / 13-13 conjunction @[15+21+5] / 18-18 conjunction @[15+21+5] / 6-6 marker @(5>7) / 9-9 marker @(7>[10+12]) / coordination [10+12] conjunct 10 / coordination [10+12] conjunct 12 / coordination [15+21+5] conjunct 15 / coordination [15+21+5] conjunct 21 / coordination [15+21+5] conjunct 5 / relation (1>[15+21+5]) from 1 / relation (1>[15+21+5]) to [15+21+5] / relation (26>1) from 26 / relation (26>1) to 1 / relation (5>7) from 5 / relation (5>7) to 7 / relation (7>[10+12]) from 7 / relation (7>[10+12]) to [10+12]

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
local: pWrong 0.22; 
other circuit (L8): only here: 0-0 marker @(28>1) / 3-3 marker @(1>4) / coordination [21+28] conjunct 21 / coordination [21+28] conjunct 28 / relation (28>1) from 28 / relation (28>1) to 1 || only there: 0-0 marker @(21>1) / 3-3 head @3 / clause 4 subject 3 / relation (21>1) from 21 / relation (21>1) to 1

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
local: pWrong 0.49; 
other circuit (L8): only here: 11-11 conjunction @[15+21+5] / 13-13 conjunction @[12+14] / 38-38 conjunction @[26+39] / 41-41 dependent @41 / 42-42 head @41 / 9-9 marker @(7>10) / clause 15 subject [12+14] / coordination [12+14] conjunct 12 / coordination [12+14] conjunct 14 / coordination [26+39] conjunct 26 / coordination [26+39] conjunct 39 / relation (7>10) from 7 / relation (7>10) to 10 || only there: 11-11 conjunction @[10+12] / 13-13 conjunction @[15+21+5] / 38-38 conjunction @[26+39+47] / 41-41 head @41 / 42-42 dependent @41 / 9-9 marker @(7>[10+12]) / clause 15 subject 14 / coordination [10+12] conjunct 10 / coordination [10+12] conjunct 12 / coordination [26+39+47] conjunct 26 / coordination [26+39+47] conjunct 39 / coordination [26+39+47] conjunct 47 / relation (7>[10+12]) from 7 / relation (7>[10+12]) to [10+12]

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
local: pWrong 0.08; 
other circuit (L8): only here: 22-22 conjunction @[16+23] / 8-8 marker @(7>9) / clause 23 form nonfinite / coordination [16+23] conjunct 16 / coordination [16+23] conjunct 23 / relation (1>7) from 1 / relation (1>7) to 7 / relation (1>[16+23]) from 1 / relation (1>[16+23]) to [16+23] / relation (7>9) from 7 / relation (7>9) to 9 || only there: 22-22 conjunction @[0+16+23+27] / 8-8 marker @(0>9) / clause 23 form imperative / coordination [0+16+23+27] conjunct 0 / coordination [0+16+23+27] conjunct 16 / coordination [0+16+23+27] conjunct 23 / coordination [0+16+23+27] conjunct 27 / relation (0>9) from 0 / relation (0>9) to 9 / relation (4>7) from 4 / relation (4>7) to 7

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
local: pWrong 0.05; 
other circuit (L8): only here: 11-11 conjunction @[15+21+5] / 13-13 conjunction @[12+14] / 38-38 conjunction @[26+39] / 41-41 dependent @41 / 42-42 head @41 / 50-50 marker @(49>51) / 9-9 marker @(7>10) / clause 15 subject [12+14] / coordination [12+14] conjunct 12 / coordination [12+14] conjunct 14 / coordination [26+39] conjunct 26 / coordination [26+39] conjunct 39 / relation (49>51) from 49 / relation (49>51) to 51 / relation (7>10) from 7 / relation (7>10) to 10 || only there: 11-11 conjunction @[10+12] / 13-13 conjunction @[15+21+5] / 38-38 conjunction @[26+39+47] / 41-41 head @41 / 42-42 dependent @41 / 50-50 marker @(47>51) / 9-9 marker @(7>[10+12]) / clause 15 subject 14 / coordination [10+12] conjunct 10 / coordination [10+12] conjunct 12 / coordination [26+39+47] conjunct 26 / coordination [26+39+47] conjunct 39 / coordination [26+39+47] conjunct 47 / relation (47>51) from 47 / relation (47>51) to 51 / relation (7>[10+12]) from 7 / relation (7>[10+12]) to [10+12]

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
local: pWrong 0.28; 
other circuit (L8): only here: 0-0 marker @(4>1) / 14-14 marker @(12>[15+17]) / 26-26 marker @(21>27) / relation (12>[15+17]) from 12 / relation (12>[15+17]) to [15+17] / relation (21>27) from 21 / relation (21>27) to 27 / relation (4>1) from 4 / relation (4>1) to 1 || only there: 0-0 marker @(21>1) / 14-14 marker @(13>[15+17]) / 26-26 marker @(22>27) / relation (13>[15+17]) from 13 / relation (13>[15+17]) to [15+17] / relation (1>4) from 1 / relation (1>4) to 4 / relation (21>1) from 21 / relation (21>1) to 1 / relation (22>27) from 22 / relation (22>27) to 27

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
local: pWrong 0.25; 
other circuit (L8): only here: 0-0 marker @(11>[1+10]) / 3-3 marker @(1>4) / 6-6 conjunction @[1+10] / coordination [1+10] conjunct 1 / coordination [1+10] conjunct 10 / relation (11>[1+10]) from 11 / relation (11>[1+10]) to [1+10] / relation (1>4) from 1 / relation (1>4) to 4 || only there: 0-0 marker @(11>1) / 3-3 marker @(1>[10+4]) / 6-6 conjunction @[10+4] / coordination [10+4] conjunct 10 / coordination [10+4] conjunct 4 / relation (11>1) from 11 / relation (11>1) to 1 / relation (1>[10+4]) from 1 / relation (1>[10+4]) to [10+4]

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
local: pWrong 0.21; 
other circuit (L8): only here: 14-14 conjunction @[10+15+6] / 19-19 marker @(0>20) / 5-5 marker @(4>[10+15+6]) / 9-9 conjunction @[10+15+6] / clause 15 form declarative / coordination [10+15+6] conjunct 10 / coordination [10+15+6] conjunct 15 / coordination [10+15+6] conjunct 6 / relation (0>20) attachment ambiguous / relation (0>20) from 0 / relation (0>20) to 20 / relation (4>[10+15+6]) from 4 / relation (4>[10+15+6]) to [10+15+6] || only there: 14-14 conjunction @[0+15] / 19-19 marker @(15>20) / 5-5 head @5 / 9-9 conjunction @[10+6] / clause 15 form imperative / clause 6 subject 5 / coordination [0+15] conjunct 0 / coordination [0+15] conjunct 15 / coordination [10+6] conjunct 10 / coordination [10+6] conjunct 6 / relation (15>20) from 15 / relation (15>20) to 20 / relation (4>[10+6]) from 4 / relation (4>[10+6]) to [10+6]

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
local: pWrong 0.58; #11 p=0.58 wrong L1 'group' is a verb here (the command "group by"); held as a nominal | #12 p=0.58 wrong L3 'group' the relation starts from a nominal; the marker "by" links to the verb "group"
other circuit (L8): only here: 12-12 conjunction @[13+2] / 13-13 head @13 / 16-16 head @16 / 17-17 conjunction @[0+18] / clause 0 complement [13+2] / coordination [0+18] conjunct 0 / coordination [0+18] conjunct 18 / coordination [13+2] conjunct 13 / coordination [13+2] conjunct 2 / relation (15>16) from 15 / relation (15>16) to 16 || only there: 12-12 conjunction @[0+13+18] / 13-13 verb @13 / 16-16 dependent @15 / 17-17 conjunction @[0+13+18] / clause 0 complement 2 / clause 13 form imperative / coordination [0+13+18] conjunct 0 / coordination [0+13+18] conjunct 13 / coordination [0+13+18] conjunct 18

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
local: pWrong 0.47; 
other circuit (L8): only here: 0-0 marker @(4>1) / 14-14 marker @(12>[15+17]) / 3-3 head @3 / 34-34 marker @(30>35) / clause 4 subject 3 / relation (12>[15+17]) from 12 / relation (12>[15+17]) to [15+17] / relation (30>35) from 30 / relation (30>35) to 35 / relation (4>1) from 4 / relation (4>1) to 1 || only there: 0-0 marker @(18>1) / 14-14 marker @(13>[15+17]) / 3-3 marker @(1>4) / 34-34 marker @(32>35) / relation (13>[15+17]) from 13 / relation (13>[15+17]) to [15+17] / relation (18>1) from 18 / relation (18>1) to 1 / relation (1>4) from 1 / relation (1>4) to 4 / relation (32>35) from 32 / relation (32>35) to 35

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

#### s223 (nlu, 26 words)
"What are all the calendar dates? Give me a line chart binning calendar dates by year, rank from low to high by the x-axis please."
#0 verbs of the whole circuit: "are", "Give", "binning"
#1 nominal "What": head "What"
#2 clause: form interrogative; verb "are"; subject #3 "all the calendar dates"; complement #1 "What"
#3 nominal "all the calendar dates": head "dates", other words "all" "the" "calendar"
#4 clause: form imperative; verb "Give"; complement #5 "me"; complement #6 "a line chart"; discourse "please"
#5 nominal "me": head "me"
#6 nominal "a line chart": head "chart", other words "a" "line"
#7 clause: form nonfinite; verb "binning"; complement #8 "calendar dates"
#8 nominal "calendar dates": head "dates", other words "calendar"
#9 relation marked "by": from #8 "calendar dates" to #10 "year"
#10 nominal "year": head "year"
#11 nominal "rank": head "rank"
#12 relation marked "from": from #11 "rank" to #13 "low"
#13 nominal "low": head "low"
#14 relation marked "to": from #11 "rank" to #15 "high"
#15 nominal "high": head "high"
#16 relation marked "by": from #4 (verb "Give") to #17 "the x axis"
#17 nominal "the x axis": head "x-axis", other words "the"
#18 relation with no marker: from #6 "a line chart" to #7 (verb "binning")
#19 relation with no marker: from #6 "a line chart" to #11 "rank"
DeepSeek: L5 'rank' is an imperative verb, held as a nominal head votes ["L5"]
local: pWrong 0.21; 
other circuit (L8): only here: 14-14 marker @(12>15) / 16-16 head @16 / 21-21 marker @(6>22) / relation (12>15) from 12 / relation (12>15) to 15 / relation (6>22) from 6 / relation (6>22) to 22 / relation (8>16) from 8 / relation (8>16) to 16 || only there: 14-14 marker @(11>15) / 16-16 verb @16 / 21-21 marker @(16>22) / clause 16 form imperative / coordination [16+6] conjunct 16 / coordination [16+6] conjunct 6 / relation (11>15) attachment ambiguous / relation (11>15) from 11 / relation (11>15) to 15 / relation (16>22) from 16 / relation (16>22) to 22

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
local: pWrong 0.04; 
other circuit (L8): only here: 15-15 conjunction @[11+16+21+27] / 18-18 dependent @18 / 19-19 head @18 / 20-20 conjunction @[11+16+21+27] / 33-33 marker @(31>34) / coordination [11+16+21+27] conjunct 11 / coordination [11+16+21+27] conjunct 16 / coordination [11+16+21+27] conjunct 21 / coordination [11+16+21+27] conjunct 27 / relation (31>34) from 31 / relation (31>34) to 34 || only there: 15-15 conjunction @[11+16+21] / 18-18 head @18 / 19-19 dependent @18 / 20-20 conjunction @[11+16+21] / 33-33 marker @(27>34) / coordination [11+16+21] conjunct 11 / coordination [11+16+21] conjunct 16 / coordination [11+16+21] conjunct 21 / relation (27>34) from 27 / relation (27>34) to 34

#### s267 (nlu, 7 words)
"When is my next meeting Andrew mark"
#0 verbs of the whole circuit: "is"
#1 clause: form interrogative; verb "is"; subject #2 "my next meeting Andrew mark"; modifier "When"
#2 nominal "my next meeting Andrew mark": head "mark", other words "my" "next" "meeting" "Andrew"
DeepSeek: L3 'my next meeting' merged with 'Andrew mark', headed 'mark' votes ["L8","L3","L3"]
local: pWrong 0.59; #2 p=0.59 wrong L3 'Andrew mark' words of one clause held in another; "Andrew" and "mark" are not nominals of "my next meeting"
other circuit (L8): only here: 4-4 dependent @2 / 5-5 dependent @2 / 6-6 head @2 || only there: 4-4 head @2 / 5-6 head @5 / clause 0 complement 5

#### s273 (nlu, 7 words)
"today i had a meeting with george"
#0 verbs of the whole circuit: "had"
#1 clause: form interrogative; verb "had"; subject #2 "i"; complement #3 "a meeting"; modifier "today"
#2 nominal "i": head "i"
#3 nominal "a meeting": head "meeting", other words "a"
#4 relation marked "with": from #3 "a meeting" to #5 "george"
#5 nominal "george": head "george"
DeepSeek: L1 'today i had a meeting' is declarative, written as interrogative votes ["L1"]
local: pWrong 0.50; #1 p=1.00 wrong L1 'interrogative' the message is a statement, not a question
other circuit (L8): only here: clause 0 form interrogative || only there: clause 0 form declarative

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
local: pWrong 0.19; 
other circuit (L8): only here: clause 5 complement 0 || only there: clause 1 complement 0

#### s275 (nlu, 6 words)
"Delete from contacts 555-111-8888."
#0 verbs of the whole circuit: "Delete"
#1 clause: form imperative; verb "Delete"
#2 relation marked "from": from #1 (verb "Delete") to #3 "contacts"
#3 nominal "contacts": head "contacts"
#4 nominal "555 111 8888": head "8888", other words "555" "111"
#5 relation with no marker: from #3 "contacts" to #4 "555 111 8888"
DeepSeek: L3 the number is the object of 'Delete', not a dependent of 'contacts' votes ["L3"]
local: pWrong 0.07; 
other circuit (L8): only here: relation (2>3) from 2 / relation (2>3) to 3 || only there: clause 0 complement 3

#### s276 (nlu, 7 words)
"alexa please send an email to mom"
#0 verbs of the whole circuit: "send"
#1 nominal "alexa": head "alexa"
#2 clause: form imperative; verb "send"; complement #1 "alexa"; complement #3 "an email"; discourse "please"
#3 nominal "an email": head "email", other words "an"
#4 relation marked "to": from #2 (verb "send") to #5 "mom"
#5 nominal "mom": head "mom"
DeepSeek: L3 'alexa' is held as a complement of 'send'; it is a form of address votes ["L3"]
local: pWrong 0.56; #2 p=0.56 wrong L3 'alexa' a name addressed to the listener is held as a complement; it should be discourse
other circuit (L8): only here: clause 1 complement 0 || only there: clause (0) complement 0 / clause (0) form fragment

#### s290 (nlu, 7 words)
"have a bucket hang off the fence"
#0 verbs of the whole circuit: "have", "hang"
#1 clause: form imperative; verb "have"
#2 nominal "a bucket": head "bucket", other words "a"
#3 clause: form nonfinite; verb "hang"; subject #2 "a bucket"; complement #4 "the fence"; modifier "off"
#4 nominal "the fence": head "fence", other words "the"
#5 relation with no marker: from #1 (verb "have") to #3 (verb "hang")
DeepSeek: L3 'off the fence': 'off' is a marker, held as a clause modifier votes ["L8","L3","L3"]
local: pWrong 0.41; 
other circuit (L8): only here: 4-4 modifier @3 / clause 3 complement 5 || only there: 4-4 marker @(3>5) / relation (3>5) from 3 / relation (3>5) to 5

#### s294 (nlu, 8 words)
"post new status on facebook time to celebrate"
#0 verbs of the whole circuit: "post", "celebrate"
#1 clause: form imperative; verb "post"; complement #2 "new status"
#2 nominal "new status": head "status", other words "new"
#3 relation marked "on": from #2 "new status" to #4 "facebook time"
#4 nominal "facebook time": head "time", other words "facebook"
#5 relation marked "to": from #1 (verb "post") to #6 (verb "celebrate")
#6 clause: form nonfinite; verb "celebrate"
DeepSeek: L3 'on facebook': 'facebook' held inside the nominal of 'time' votes ["L8","L3","L3"]
local: pWrong 0.39; 
other circuit (L8): only here: 3-3 marker @(1>4) / 6-6 marker @(0>7) / relation (0>7) from 0 / relation (0>7) to 7 / relation (1>4) from 1 / relation (1>4) to 4 || only there: 3-3 marker @(0>4) / 6-6 marker @(4>7) / relation (0>4) attachment ambiguous / relation (0>4) from 0 / relation (0>4) to 4 / relation (4>7) from 4 / relation (4>7) to 7

#### s300 (nlu, 9 words)
"convert eight am manila time to new york time"
#0 verbs of the whole circuit: "convert"
#1 clause: form imperative; verb "convert"; complement #2 "eight am"; complement #3 "manila time"
#2 nominal "eight am": head "am", other words "eight"
#3 nominal "manila time": head "time", other words "manila"
#4 relation marked "to": from #3 "manila time" to #5 "new york time"
#5 nominal "new york time": head "time", other words "new" "york"
DeepSeek: L3 'eight am' and 'manila time' are one time nominal, split votes ["L3"]
local: pWrong 0.12; 
other circuit (L8): only here: 5-5 marker @(3>6) / clause 0 complement 3 / relation (3>6) from 3 / relation (3>6) to 6 || only there: 5-5 marker @(0>6) / relation (0>6) from 0 / relation (0>6) to 6 / relation (1>3) from 1 / relation (1>3) to 3

#### s302 (nlu, 6 words)
"where is the rain coming from"
#0 verbs of the whole circuit: "coming"
#1 clause: form interrogative; verb "coming"; auxiliary "is"; subject #2 "the rain"; modifier "where"; modifier "from"
#2 nominal "the rain": head "rain", other words "the"
DeepSeek: L3 'from' held as modifier; relation to 'where' is lost votes ["L3"]
local: pWrong 0.52; #1 p=0.52 wrong L3 'from' a preposition left at the end of a question is the marker of a relation to the question word, not a clause modifier
other circuit (L8): only here: 0-0 modifier @0 / 1-1 auxiliary @0 / 4-4 verb @0 / 5-5 modifier @0 / clause 0 form interrogative / clause 0 subject 2 || only there: 0-0 head @0 / 1-1 auxiliary @1 / 4-4 verb @1 / 5-5 marker @(1>0) / clause 1 form interrogative / clause 1 subject 2 / relation (1>0) from 1 / relation (1>0) to 0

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
local: pWrong 0.53; #7 p=0.53 wrong L3 'Stephanie' the subject of "sent" is held as a relation end; it should be the subject of #5
other circuit (L8): only here: relation (2>4) from 2 / relation (2>4) to 4 || only there: clause 5 subject 4 / relation (2>5) from 2 / relation (2>5) to 5

#### s344 (real, 2 words)
"B) accommodation"
#0 verbs of the whole circuit: none; 1 fragment clause with no verb
#1 nominal "B accommodation": head "accommodation", other words "B"
#2 clause: form fragment; complement #1 "B accommodation"
DeepSeek: L3 'B' held as dependent of 'accommodation'; item label merged votes ["L3"]
local: pWrong 0.14; 


#### s346 (real, 4 words)
"\"Add Trading Funds\",\n  \"AITradeSubFunds\":"
#0 verbs of the whole circuit: "Add"
#1 clause: form imperative; verb "Add"; complement #2 "Trading Funds"; modifier "AITradeSubFunds"
#2 nominal "Trading Funds": head "Funds", other words "Trading"
DeepSeek: L3 'AITradeSubFunds' is a modifier of 'Add', but it is a separate label votes ["L3"]
local: pWrong 0.32; 
other circuit (L8): only here: 3-3 modifier @0 || only there: 3-3 head @3 / clause 0 complement 3

#### s351 (real, 2 words)
"\"Balance\",\n  \"AITradeAddFunds\":"
#0 verbs of the whole circuit: none; 1 fragment clause with no verb
#1 nominal "Balance": head "Balance"
#2 clause: form fragment; complement #1 "Balance"; modifier "AITradeAddFunds"
DeepSeek: L3 'AITradeAddFunds' is a modifier, not a second quoted nominal votes ["L3"]
local: pWrong 0.06; 
other circuit (L8): only here: 1-1 modifier @1 / clause 1 complement 0 / clause 1 form fragment || only there: 1-1 head @1 / clause (0) complement 0 / clause (0) form fragment / relation (0>1) from 0 / relation (0>1) to 1

#### s354 (real, 1 words)
"pass"
#0 verbs of the whole circuit: none; 1 fragment clause with no verb
#1 nominal "pass": head "pass"
#2 clause: form fragment; complement #1 "pass"
DeepSeek: L1 'pass' held as a noun in a fragment; command lost votes ["L1","L1","L1"]
local: pWrong 0.28; 
other circuit (L8): only here: 0-0 head @0 / clause (0) complement 0 / clause (0) form fragment || only there: 0-0 verb @0 / clause 0 form imperative

#### s362 (real, 3 words)
"\"Your invitation code\","
#0 verbs of the whole circuit: none; 1 fragment clause with no verb
#1 nominal "Your invitation": head "invitation", other words "Your"
#2 nominal "code": head "code"
#3 clause: form fragment; complement #1 "Your invitation"; complement #2 "code"
DeepSeek: L3 'Your invitation' and 'code' are split into two nominals votes ["L3"]
local: pWrong 0.41; 
other circuit (L8): only here: 0-0 dependent @0 / 1-1 head @0 / 2-2 head @2 / clause (0>2) complement 0 / clause (0>2) complement 2 / clause (0>2) form fragment || only there: 0-2 head @0 / clause (0) complement 0 / clause (0) form fragment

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
local: pWrong 0.68; #10 p=0.68 wrong L3 'by' the relation starts from the wrong nominal; "by emotion" modifies "valuation", not "the difference" | #14 p=0.66 wrong L3 'by' the relation starts from the wrong nominal; "by calculation" modifies "valuation", not "emotion and valuation"
other circuit (L8): only here: 0-1 marker @(()>[2+4]) / 10-10 marker @(8>11) / 12-12 marker @(8>[13+15]) / 14-14 conjunction @[13+15] / 16-16 marker @([13+15]>17) / 4-5 head @4 / clause () form fragment / coordination [13+15] conjunct 13 / coordination [13+15] conjunct 15 / relation (()>[2+4]) from () / relation (()>[2+4]) to [2+4] / relation (8>11) from 8 / relation (8>11) to 11 / relation (8>[13+15]) from 8 / relation (8>[13+15]) to [13+15] / relation ([13+15]>17) from [13+15] / relation ([13+15]>17) to 17 || only there: 0-1 marker @(7>[2+4]) / 10-10 marker @(8>[11+15]) / 12-12 marker @(11>13) / 14-14 conjunction @[11+15] / 16-16 marker @(15>17) / 4-4 head @4 / 5-5 head @5 / coordination [11+15] conjunct 11 / coordination [11+15] conjunct 15 / relation (11>13) from 11 / relation (11>13) to 13 / relation (15>17) from 15 / relation (15>17) to 17 / relation (2>5) from 2 / relation (2>5) to 5 / relation (7>[2+4]) from 7 / relation (7>[2+4]) to [2+4] / relation (8>[11+15]) from 8 / relation (8>[11+15]) to [11+15]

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
local: pWrong 0.18; 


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
local: pWrong 0.28; 
other circuit (L8): only here: 10-10 marker @(8>11) / relation (8>11) from 8 / relation (8>11) to 11 || only there: 10-10 marker @(0>11) / relation (0>11) from 0 / relation (0>11) to 11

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
local: pWrong 0.13; 
other circuit (L8): only here: 13-13 marker @(12>14) / 15-15 dependent @15 / 16-16 head @15 / 8-8 marker @(0>9) / clause 9 complement 15 / relation (0>9) from 0 / relation (0>9) to 9 / relation (12>14) from 12 / relation (12>14) to 14 || only there: 13-13 marker @(10>14) / 15-15 dependent @14 / 16-16 dependent @14 / 8-8 marker @(3>9) / relation (10>14) from 10 / relation (10>14) to 14 / relation (3>9) from 3 / relation (3>9) to 9

#### s444 (real, 15 words)
"End your response with the exact question: Is there anything else I can help with?"
#0 verbs of the whole circuit: "End", "Is", "help"
#1 clause: form imperative; verb "End"; complement #2 "your response"
#2 nominal "your response": head "response", other words "your"
#3 relation marked "with": from #1 (verb "End") to #4 "the exact question"
#4 nominal "the exact question": head "question", other words "the" "exact"
#5 clause: form declarative; verb "Is"; subject #6 "there"; complement #7 "anything else"
#6 nominal "there": head "there"
#7 nominal "anything else": head "anything", other words "else"
#8 nominal "I": head "I"
#9 clause: form declarative; verb "help"; auxiliary "can"; subject #8 "I"
#10 relation marked "with": from #9 (verb "help") to #7 "anything else"
#11 relation with no marker: from #4 "the exact question" to #5 (verb "Is")
#12 relation with no marker: from #7 "anything else" to #9 (verb "help")
DeepSeek: L1 'Is there anything else I can help with' is a direct question written declarative votes ["L1"]
local: pWrong 0.31; 
other circuit (L8): only here: clause 7 form declarative / relation (4>7) from 4 / relation (4>7) to 7 || only there: clause 7 form interrogative / coordination [0+7] conjunct 0 / coordination [0+7] conjunct 7

#### s446 (real, 11 words)
"Provide more details for Day 1 and include three homework questions."
#0 verbs of the whole circuit: "include"; 1 fragment clause with no verb
#1 nominal "Provide more details": head "details", other words "Provide" "more"
#2 relation marked "for": from #1 "Provide more details" to #3 "Day"
#3 nominal "Day": head "Day"
#4 nominal "1": head "1"
#5 coordination "and" joins #9 (fragment: "Provide more details") | #6 (verb "include")
#6 clause: form imperative; verb "include"; complement #7 "three homework questions"
#7 nominal "three homework questions": head "questions", other words "three" "homework"
#8 relation with no marker: from #3 "Day" to #4 "1"
#9 clause: form fragment; complement #1 "Provide more details"
DeepSeek: L1 'Provide' held as a nominal dependent; the command lost its verb votes ["L1"]
local: pWrong 0.50; 
other circuit (L8): only here: 0-0 dependent @0 / 1-1 dependent @0 / 2-2 head @0 / 3-3 marker @(0>4) / 6-6 conjunction @[(0)+7] / clause (0) complement 0 / clause (0) form fragment / coordination [(0)+7] conjunct (0) / coordination [(0)+7] conjunct 7 / relation (0>4) from 0 / relation (0>4) to 4 || only there: 0-0 verb @0 / 1-1 dependent @1 / 2-2 head @1 / 3-3 marker @(1>4) / 6-6 conjunction @[0+7] / clause 0 complement 1 / clause 0 form imperative / coordination [0+7] conjunct 0 / coordination [0+7] conjunct 7 / relation (1>4) from 1 / relation (1>4) to 4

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
local: pWrong 0.36; 
other circuit (L8): only here: 4-4 head @4 / 5-9 head @5 / clause 0 complement 5 || only there: 4-9 head @4

#### s490 (real, 21 words)
"The process of MVP development consists of 8 steps\nUnderstanding the User\nDefining the MVP\nPrototyping\nDesigning for User Experience (UX):"
#0 verbs of the whole circuit: "consists", "Understanding", "Defining"
#1 nominal "The process": head "process", other words "The"
#2 relation marked "of": from #1 "The process" to #3 "MVP development"
#3 nominal "MVP development": head "development", other words "MVP"
#4 clause: form declarative; verb "consists"; subject #1 "The process"
#5 relation marked "of": from #4 (verb "consists") to #6 "8 steps"
#6 nominal "8 steps": head "steps", other words "8"
#7 clause: form nonfinite; verb "Understanding"; complement #8 "the User"
#8 nominal "the User": head "User", other words "the"
#9 clause: form nonfinite; verb "Defining"; complement #10 "the MVP Prototyping Designing"
#10 nominal "the MVP Prototyping Designing": head "Designing", other words "the" "MVP" "Prototyping"
#11 relation marked "for": from #9 (verb "Defining") to #12 "User Experience"
#12 nominal "User Experience": head "Experience", other words "User"
#13 nominal "UX": head "UX"
#14 relation with no marker: from #6 "8 steps" to #7 (verb "Understanding")
#15 relation with no marker: from #4 (verb "consists") to #9 (verb "Defining")
#16 relation with no marker: from #12 "User Experience" to #13 "UX"
DeepSeek: L3 'Prototyping' and 'Designing' are merged into 'Defining's' nominal, losing two items votes ["L3"]
local: pWrong 0.29; 


#### s497 (real, 64 words)
"make a sdl2 c++ program that uses a game loop, player input, updates player animation bases on delta time,checks for collision between player and game world/objects, use screen scrolling to advance topdown 2d map, make 2d array to represents topdown map, creat player/enemy class with funcions to move player based on input, make objects for player to interact with"
#0 verbs of the whole circuit: "make", "uses", "checks", "use", "scrolling", "advance", "make", "represents", "move", "based", "make", "interact"; 1 fragment clause with no verb
#1 clause: form imperative; verb "make"; complement #2 "a sdl2 c + + program"
#2 nominal "a sdl2 c + + program": head "program", other words "a" "sdl2" "c" "+" "+"
#3 relation marked "that": from #2 "a sdl2 c + + program" to #4 (verb "uses")
#4 clause: form declarative; verb "uses"; complement #44 "a game loop player input updates"
#5 nominal "a game loop": head "loop", other words "a" "game"
#6 nominal "player input": head "input", other words "player"
#7 nominal "updates": head "updates"
#8 nominal "player animation bases": head "bases", other words "player" "animation"
#9 relation marked "on": from #8 "player animation bases" to #10 "delta time"
#10 nominal "delta time": head "time", other words "delta"
#11 clause: form declarative; verb "checks"; subject #8 "player animation bases"
#12 relation marked "for": from #11 (verb "checks") to #13 "collision"
#13 nominal "collision": head "collision"
#14 relation marked "between": from #13 "collision" to #16 "player and game world objects"
#15 nominal "player": head "player"
#16 coordination "and" joins #15 "player" | #17 "game world objects"
#17 nominal "game world objects": head "objects", other words "game" "world"
#18 clause: form imperative; verb "use"; complement #19 "screen"
#19 nominal "screen": head "screen"
#20 clause: form nonfinite; verb "scrolling"
#21 relation marked "to": from #20 (verb "scrolling") to #22 (verb "advance")
#22 clause: form nonfinite; verb "advance"; complement #23 "topdown 2d map"
#23 nominal "topdown 2d map": head "map", other words "topdown" "2d"
#24 clause: form imperative; verb "make"; complement #25 "2d array"
#25 nominal "2d array": head "array", other words "2d"
#26 relation marked "to": from #24 (verb "make") to #27 (verb "represents")
#27 clause: form nonfinite; verb "represents"; complement #28 "topdown map"
#28 nominal "topdown map": head "map", other words "topdown"
#29 nominal "creat player enemy class": head "class", other words "creat" "player" "enemy"
#30 relation marked "with": from #29 "creat player enemy class" to #31 "funcions"
#31 nominal "funcions": head "funcions"
#32 relation marked "to": from #31 "funcions" to #33 (verb "move")
#33 clause: form nonfinite; verb "move"; complement #34 "player"
#34 nominal "player": head "player"
#35 clause: form nonfinite; verb "based"
#36 relation marked "on": from #35 (verb "based") to #37 "input"
#37 nominal "input": head "input"
#38 clause: form imperative; verb "make"; complement #39 "objects"
#39 nominal "objects": head "objects"
#40 relation marked "for": from #38 (verb "make") to #41 "player"
#41 nominal "player": head "player"
#42 relation marked "to": from #41 "player" to #43 (verb "interact")
#43 clause: form nonfinite; verb "interact"; modifier "with"
#44 coordination with no conjunction joins #5 "a game loop" | #6 "player input" | #7 "updates"
#45 relation with no marker: from #19 "screen" to #20 (verb "scrolling")
#46 relation with no marker: from #33 (verb "move") to #35 (verb "based")
#47 clause: form fragment; complement #29 "creat player enemy class"
DeepSeek: L5 'creat' is a command verb held as a dependent of 'class' votes ["L5"]
local: pWrong 0.09; 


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
local: pWrong 0.41; 
other circuit (L8): only here: clause 3 form declarative / clause 3 subject 0 / clause 7 form nonfinite || only there: clause 3 form nonfinite / clause 7 form declarative / clause 7 subject 0 / relation (0>3) from 0 / relation (0>3) to 3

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
local: pWrong 0.21; 
other circuit (L8): only here: 0-2 head @0 / 10-10 head @10 / 3-3 verb @3 / 4-4 modifier @3 / clause 11 subject 10 / clause 3 subject 0 || only there: 0-0 head @0 / 1-1 dependent @1 / 10-10 marker @(6>[11+16]) / 2-2 head @1 / 3-3 auxiliary @3 / 4-4 verb @3 / clause (0) complement 0 / clause (0) form fragment / clause 3 subject 1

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
local: pWrong 0.54; #9 p=0.54 wrong L3 'and' the coordination joins the wrong conjuncts; "and" joins "meet" and "end" (the second command), not "meet" and the quoted phrase
other circuit (L8): only here: 12-12 conjunction @[13+7] / 21-21 verb @21 / 22-22 head @22 / 23-23 head @23 / 24-24 dependent @23 / 25-25 head @25 / 26-26 auxiliary @26 / 27-27 verb @26 / 28-28 marker @(26>23) / 6-6 marker @(4>[13+7]) / clause 21 complement 23 / clause 21 form declarative / clause 21 subject 22 / clause 26 form declarative / clause 26 subject 25 / coordination [13+7] conjunct 13 / coordination [13+7] conjunct 7 / relation (23>26) from 23 / relation (23>26) to 26 / relation (26>23) from 26 / relation (26>23) to 23 / relation (4>[13+7]) from 4 / relation (4>[13+7]) to [13+7] || only there: 12-12 conjunction @[0+13] / 21-28 head @21 / 6-6 marker @(4>7) / coordination [0+13] conjunct 0 / coordination [0+13] conjunct 13 / relation (4>7) from 4 / relation (4>7) to 7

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
local: pWrong 0.21; 


#### s565 (real, 8 words)
"What is the CPI mentioned in your answer?"
#0 verbs of the whole circuit: "mentioned"
#1 nominal "What": head "What"
#2 clause: form interrogative; verb "mentioned"; auxiliary "is"; subject #3 "the CPI"; complement #1 "What"
#3 nominal "the CPI": head "CPI", other words "the"
#4 relation marked "in": from #2 (verb "mentioned") to #5 "your answer"
#5 nominal "your answer": head "answer", other words "your"
DeepSeek: L1 'is' is the main verb but held as an auxiliary of 'mentioned' votes ["L1"]
local: pWrong 0.41; 
other circuit (L8): only here: 1-1 auxiliary @1 / 4-4 verb @1 / 5-5 marker @(1>6) / relation (1>6) from 1 / relation (1>6) to 6 || only there: 1-1 verb @1 / 4-4 verb @4 / 5-5 marker @(4>6) / clause 4 form nonfinite / relation (2>4) from 2 / relation (2>4) to 4 / relation (4>6) from 4 / relation (4>6) to 6

#### s566 (real, 9 words)
"The letter o should appear at least 6 times.."
#0 verbs of the whole circuit: "appear"
#1 nominal "The letter": head "letter", other words "The"
#2 clause: form declarative; verb "appear"; auxiliary "should"; subject #1 "The letter"; complement #3 "at least 6 times"; discourse "o"
#3 nominal "at least 6 times": head "times", other words "at" "least" "6"
DeepSeek: L2 'o' is the cited letter, held as discourse votes ["L2"]
local: pWrong 0.38; 
other circuit (L8): only here: 1-1 head @0 / 2-2 discourse @2 / 3-3 auxiliary @2 / 4-4 verb @2 / clause 2 complement 5 / clause 2 form declarative / clause 2 subject 0 || only there: 1-2 head @0 / 3-3 auxiliary @3 / 4-4 verb @3 / clause 3 complement 5 / clause 3 form declarative / clause 3 subject 0

#### s567 (real, 9 words)
"[Slide 4] How to Plan and Build an MVP?"
#0 verbs of the whole circuit: none; 1 fragment clause with no verb
#1 nominal "Slide": head "Slide"
#2 nominal "4": head "4"
#3 clause: form fragment; complement #1 "Slide"; complement #8 "an MVP"; modifier "How"
#4 relation marked "to": from #3 (fragment: "Slide … How … an MVP") to #6 "Plan and Build"
#5 nominal "Plan": head "Plan"
#6 coordination "and" joins #5 "Plan" | #7 "Build"
#7 nominal "Build": head "Build"
#8 nominal "an MVP": head "MVP", other words "an"
#9 relation with no marker: from #1 "Slide" to #2 "4"
DeepSeek: L5 'Plan and Build' held as nominals, not verbs votes ["L5"]
local: pWrong 0.42; 
other circuit (L8): only here: clause 2 complement 0 || only there: clause (0) complement 0 / clause (0) form fragment

#### s569 (real, 8 words)
"Make instructions how decrypt this and how encrypt."
#0 verbs of the whole circuit: "Make", "decrypt"; 1 fragment clause with no verb
#1 clause: form imperative; verb "Make"; complement #2 "instructions"
#2 nominal "instructions": head "instructions"
#3 clause: form nonfinite; verb "decrypt"; complement #4 "this"; modifier "how"
#4 nominal "this": head "this"
#5 coordination "and" joins #3 (verb "decrypt") | #6 (fragment: "how encrypt")
#6 clause: form fragment; modifier "how"; modifier "encrypt"
#7 relation with no marker: from #1 (verb "Make") to #5 "how decrypt … and how encrypt"
DeepSeek: L5 'how encrypt' holds 'encrypt' as modifier; its clause is lost votes ["L5"]
local: pWrong 0.18; 
other circuit (L8): only here: 7-7 modifier @6 / clause 2 form nonfinite / relation (0>[2+6]) from 0 / relation (0>[2+6]) to [2+6] || only there: 7-7 head @7 / clause 2 form declarative / clause 6 complement 7

#### s571 (real, 7 words)
"Do not use words \"ours\" or \"have\"."
#0 verbs of the whole circuit: "use"
#1 clause: form imperative; verb "use"; auxiliary "Do"; negation "not"; complement #4 "words ours or have"
#2 nominal "words": head "words"
#3 nominal "ours": head "ours"
#4 coordination "or" joins #2 "words" | #3 "ours" | #5 "have"
#5 nominal "have": head "have"
DeepSeek: L3 'or' joins 'words' with 'ours' and 'have' votes ["L3"]
local: pWrong 0.41; 
other circuit (L8): only here: 5-5 conjunction @[3+4+6] / clause 0 complement [3+4+6] / coordination [3+4+6] conjunct 3 / coordination [3+4+6] conjunct 4 / coordination [3+4+6] conjunct 6 || only there: 5-5 conjunction @[4+6] / clause 0 complement 3 / coordination [4+6] conjunct 4 / coordination [4+6] conjunct 6 / relation (3>[4+6]) from 3 / relation (3>[4+6]) to [4+6]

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
local: pWrong 0.23; 
other circuit (L8): only here: 4-5 head @4 / 6-6 dependent @6 / 7-7 dependent @6 / 8-8 head @6 / clause 3 complement 6 || only there: 4-5 dependent @4 / 6-6 dependent @4 / 7-7 dependent @4 / 8-8 head @4

#### s589 (real, 6 words)
"When are most people Bare feet"
#0 verbs of the whole circuit: "are"
#1 clause: form interrogative; verb "are"; subject #2 "most people Bare feet"; modifier "When"
#2 nominal "most people Bare feet": head "feet", other words "most" "people" "Bare"
DeepSeek: L3 'most people' and 'Bare feet' merged into one nominal headed 'feet' votes ["L3"]
local: pWrong 0.49; 
other circuit (L8): only here: 3-3 dependent @2 / 4-4 dependent @2 / 5-5 head @2 || only there: 3-3 head @2 / 4-4 dependent @4 / 5-5 head @4 / clause 0 complement 4


# local NO, DeepSeek accepted (11)

#### s113 (nlu, 17 words)
"Bar chart of minimal salary from each dept name, and list by the total number in descending."
#1 nominal "Bar chart": head "chart", other words "Bar"
#2 relation marked "of": from #1 "Bar chart" to #3 "minimal salary"
#3 nominal "minimal salary": head "salary", other words "minimal"
#4 relation marked "from": from #3 "minimal salary" to #5 "each dept name"
#5 nominal "each dept name": head "name", other words "each" "dept"
#6 coordination "and" joins #12 (fragment: "Bar chart") | #7 (verb "list")
#7 clause: form imperative; verb "list"
#8 relation marked "by": from #7 (verb "list") to #9 "the total number"
#9 nominal "the total number": head "number", other words "the" "total"
#10 relation marked "in": from #7 (verb "list") to #11 "descending"
#11 nominal "descending": head "descending"
#12 clause: form fragment; complement #1 "Bar chart"
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8"]
local: pWrong 0.82; #11 p=0.82 wrong L3 'descending' an adjective held as a nominal head; it is a clause modifier


#### s157 (nlu, 26 words)
"For those records from the products and each product's manufacturer, a scatter chart shows the correlation between code and manufacturer , and group by attribute headquarter."
#1 relation marked "For": from #10 (verb "shows") to #2 "those records"
#2 nominal "those records": head "records", other words "those"
#3 relation marked "from": from #2 "those records" to #5 "the products and … manufacturer"
#4 nominal "the products": head "products", other words "the"
#5 coordination "and" joins #4 "the products" | #8 "manufacturer"
#6 nominal "each product": head "product", other words "each"
#7 relation marked "'s": from #8 "manufacturer" to #6 "each product"
#8 nominal "manufacturer": head "manufacturer"
#9 nominal "a scatter chart": head "chart", other words "a" "scatter"
#10 clause: form declarative; verb "shows"; subject #9 "a scatter chart"; complement #11 "the correlation"
#11 nominal "the correlation": head "correlation", other words "the"
#12 relation marked "between": from #11 "the correlation" to #14 "code and manufacturer"
#13 nominal "code": head "code"
#14 coordination "and" joins #13 "code" | #15 "manufacturer"
#15 nominal "manufacturer": head "manufacturer"
#16 coordination "and" joins #10 (verb "shows") | #17 (verb "group")
#17 clause: form imperative; verb "group"
#18 relation marked "by": from #17 (verb "group") to #19 "attribute headquarter"
#19 nominal "attribute headquarter": head "attribute", other words "headquarter"
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8"]
local: pWrong 0.83; #19 p=0.83 wrong L3 'headquarter' the head should be "attribute" with "headquarter" as a nominal word
other circuit (L3): only here: 0-0 marker @(14>1) / 17-17 marker @(15>[18+20]) / 19-19 conjunction @[18+20] / 21-21 conjunction @[14+22] / 22-22 verb @22 / 23-23 marker @(22>24) / 24-24 head @24 / 25-25 dependent @24 / 3-3 marker @(1>[10+4]) / 6-6 conjunction @[10+4] / clause 22 form imperative / coordination [10+4] conjunct 10 / coordination [10+4] conjunct 4 / coordination [14+22] conjunct 14 / coordination [14+22] conjunct 22 / coordination [18+20] conjunct 18 / coordination [18+20] conjunct 20 / relation (14>1) from 14 / relation (14>1) to 1 / relation (15>[18+20]) from 15 / relation (15>[18+20]) to [18+20] / relation (1>[10+4]) from 1 / relation (1>[10+4]) to [10+4] / relation (22>24) from 22 / relation (22>24) to 24 || only there: 0-0 marker @(14>[1+10]) / 17-17 marker @(15>[18+20+22]) / 19-19 conjunction @[18+20+22] / 21-21 conjunction @[18+20+22] / 22-22 head @22 / 23-23 marker @(14>24) / 24-24 dependent @24 / 25-25 head @24 / 3-3 marker @(1>4) / 6-6 conjunction @[1+10] / coordination [1+10] conjunct 1 / coordination [1+10] conjunct 10 / coordination [18+20+22] conjunct 18 / coordination [18+20+22] conjunct 20 / coordination [18+20+22] conjunct 22 / relation (14>24) from 14 / relation (14>24) to 24 / relation (14>[1+10]) from 14 / relation (14>[1+10]) to [1+10] / relation (15>[18+20+22]) from 15 / relation (15>[18+20+22]) to [18+20+22] / relation (1>4) from 1 / relation (1>4) to 4

#### s161 (nlu, 22 words)
"Give me the comparison about the amount of date_address_from over the date_address_from , and group by attribute other_details and bin date_address_from by weekday."
#1 clause: form imperative; verb "Give"; complement #2 "me"; complement #3 "the comparison"
#2 nominal "me": head "me"
#3 nominal "the comparison": head "comparison", other words "the"
#4 relation marked "about": from #3 "the comparison" to #5 "the amount"
#5 nominal "the amount": head "amount", other words "the"
#6 relation marked "of": from #5 "the amount" to #7 "date_address_from"
#7 nominal "date_address_from": head "date_address_from"
#8 relation marked "over": from #5 "the amount" to #9 "the date_address_from"
#9 nominal "the date_address_from": head "date_address_from", other words "the"
#10 coordination "and and" joins #1 (verb "Give") | #11 (verb "group") | #14 (verb "bin")
#11 clause: form imperative; verb "group"
#12 relation marked "by": from #11 (verb "group") to #13 "attribute other_details"
#13 nominal "attribute other_details": head "attribute", other words "other_details"
#14 clause: form imperative; verb "bin"; complement #15 "date_address_from"
#15 nominal "date_address_from": head "date_address_from"
#16 relation marked "by": from #14 (verb "bin") to #17 "weekday"
#17 nominal "weekday": head "weekday"
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8"]
local: pWrong 0.72; #13 p=0.72 wrong L3 'other_details' the head should be "attribute" with "other_details" as a nominal word
other circuit (L5): only here: 12-12 conjunction @[0+13+18] / 14-14 marker @(13>15) / 16-16 dependent @15 / 17-17 conjunction @[0+13+18] / 18-18 verb @18 / 19-19 head @19 / 20-20 marker @(18>21) / 9-9 marker @(5>10) / clause 18 complement 19 / clause 18 form imperative / coordination [0+13+18] conjunct 0 / coordination [0+13+18] conjunct 13 / coordination [0+13+18] conjunct 18 / relation (13>15) from 13 / relation (13>15) to 15 / relation (18>21) from 18 / relation (18>21) to 21 / relation (5>10) from 5 / relation (5>10) to 10 || only there: 12-12 conjunction @[0+13] / 14-14 marker @(13>[15+18]) / 16-16 head @16 / 17-17 conjunction @[15+18] / 18-18 dependent @18 / 19-19 head @18 / 20-20 marker @(13>21) / 9-9 marker @(0>10) / coordination [0+13] conjunct 0 / coordination [0+13] conjunct 13 / coordination [15+18] conjunct 15 / coordination [15+18] conjunct 18 / relation (0>10) attachment ambiguous / relation (0>10) from 0 / relation (0>10) to 10 / relation (13>21) from 13 / relation (13>21) to 21 / relation (13>[15+18]) from 13 / relation (13>[15+18]) to [15+18] / relation (15>16) from 15 / relation (15>16) to 16

#### s162 (nlu, 35 words)
"For those records from the products and each product's manufacturer, find name and manufacturer , and group by attribute founder, and visualize them by a bar chart, could you display by the Manufacturer in asc?"
#1 relation marked "For": from #9 (verb "find") to #5 "those records … and … manufacturer"
#2 nominal "those records": head "records", other words "those"
#3 relation marked "from": from #2 "those records" to #4 "the products"
#4 nominal "the products": head "products", other words "the"
#5 coordination "and" joins #2 "those records" | #8 "manufacturer"
#6 nominal "each product": head "product", other words "each"
#7 relation marked "'s": from #8 "manufacturer" to #6 "each product"
#8 nominal "manufacturer": head "manufacturer"
#9 clause: form imperative; verb "find"; complement #11 "name and manufacturer"
#10 nominal "name": head "name"
#11 coordination "and" joins #10 "name" | #12 "manufacturer"
#12 nominal "manufacturer": head "manufacturer"
#13 coordination "and and" joins #9 (verb "find") | #14 (verb "group") | #17 (verb "visualize")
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
#25 relation marked "in": from #21 (verb "display") to #26 "asc"
#26 nominal "asc": head "asc"
#27 relation with no marker: from #17 (verb "visualize") to #21 (verb "display")
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8"]
local: pWrong 0.94; #16 p=0.94 wrong L3 'founder' the head should be "attribute" with "founder" as a nominal word
other circuit (L3): only here: 0-0 marker @(11>[1+10]) / 15-15 conjunction @[11+16+21] / 20-20 conjunction @[11+16+21] / 3-3 marker @(1>4) / 33-33 marker @(27>34) / 6-6 conjunction @[1+10] / coordination [1+10] conjunct 1 / coordination [1+10] conjunct 10 / coordination [11+16+21] conjunct 11 / coordination [11+16+21] conjunct 16 / coordination [11+16+21] conjunct 21 / relation (11>[1+10]) from 11 / relation (11>[1+10]) to [1+10] / relation (1>4) from 1 / relation (1>4) to 4 / relation (21>27) from 21 / relation (21>27) to 27 / relation (27>34) from 27 / relation (27>34) to 34 || only there: 0-0 marker @(11>1) / 15-15 conjunction @[11+16+21+27] / 20-20 conjunction @[11+16+21+27] / 3-3 marker @(1>[10+4]) / 33-33 marker @(31>34) / 6-6 conjunction @[10+4] / coordination [10+4] conjunct 10 / coordination [10+4] conjunct 4 / coordination [11+16+21+27] conjunct 11 / coordination [11+16+21+27] conjunct 16 / coordination [11+16+21+27] conjunct 21 / coordination [11+16+21+27] conjunct 27 / relation (11>1) from 11 / relation (11>1) to 1 / relation (1>[10+4]) from 1 / relation (1>[10+4]) to [10+4] / relation (31>34) from 31 / relation (31>34) to 34

#### s245 (nlu, 7 words)
"Things to do in Atlanta next weekend"
#1 nominal "Things": head "Things"
#2 relation marked "to": from #1 "Things" to #3 (verb "do")
#3 clause: form nonfinite; verb "do"; complement #6 "next weekend"
#4 relation marked "in": from #3 (verb "do") to #5 "Atlanta"
#5 nominal "Atlanta": head "Atlanta"
#6 nominal "next weekend": head "weekend", other words "next"
#7 clause: form fragment; complement #1 "Things"
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8"]
local: pWrong 0.73; #3 p=0.73 wrong L3 'next weekend' a time phrase held as a complement; "do" takes no complement here


#### s266 (nlu, 9 words)
"tell me the traffic condition from here to home"
#1 clause: form imperative; verb "tell"; complement #2 "me"; complement #3 "the traffic condition"
#2 nominal "me": head "me"
#3 nominal "the traffic condition": head "condition", other words "the" "traffic"
#4 relation marked "from": from #3 "the traffic condition" to #5 "here"
#5 nominal "here": head "here"
#6 relation marked "to": from #1 (verb "tell") to #7 "home" (start ambiguous)
#7 nominal "home": head "home"
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8"]
local: pWrong 0.80; #6 p=0.80 wrong L3 'to' the relation starts from the wrong clause; "from here to home" is one phrase and "to" should start from "here"


#### s335 (real, 5 words)
"Q & A # 4"
#1 nominal "Q": head "Q"
#2 coordination "&" joins #1 "Q" | #3 "A # 4"
#3 nominal "A # 4": head "4", other words "A" "#"
#4 clause: form fragment; complement #2 "Q & A # 4"
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8","L8","L8"]
local: pWrong 0.88; #3 p=0.88 wrong L3 'A # 4' wrong head; "A" is the head, "4" is a nominal word
other circuit (L3): only here: 3-3 dependent @2 / 4-4 head @2 || only there: 3-3 head @2 / 4-4 head @4 / relation ([0+2]>4) from [0+2] / relation ([0+2]>4) to 4

#### s400 (real, 14 words)
"Next to him sat a Dachshund, who weighed twice as much as the Affenpinscher."
#1 relation marked "Next to": from #3 (verb "sat") to #2 "him"
#2 nominal "him": head "him"
#3 clause: form declarative; verb "sat"; complement #4 "a Dachshund"
#4 nominal "a Dachshund": head "Dachshund", other words "a"
#5 nominal "who": head "who"
#6 clause: form declarative; verb "weighed"; subject #5 "who"; modifier "twice"; modifier "as"; modifier "much"
#7 relation marked "as": from #6 (verb "weighed") to #8 "the Affenpinscher"
#8 nominal "the Affenpinscher": head "Affenpinscher", other words "the"
#9 relation with no marker: from #4 "a Dachshund" to #6 (verb "weighed")
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8","L8","L8"]
local: pWrong 0.78; #3 p=0.78 wrong L3 'a Dachshund' the subject is held as a complement
other circuit (L1): only here: 10-10 modifier @7 / 11-11 marker @(7>12) / 12-12 dependent @12 / 13-13 head @12 / 8-8 modifier @7 / 9-9 modifier @7 / clause 3 form declarative / relation (7>12) from 7 / relation (7>12) to 12 || only there: 10-10 dependent @8 / 11-11 dependent @8 / 12-12 dependent @8 / 13-13 head @8 / 8-8 dependent @8 / 9-9 dependent @8 / clause 3 form imperative / clause 7 complement 8

#### s408 (real, 17 words)
"It is a vibrant hub where the expressive Spanish language holds sway over the city's inhabitants."
#1 nominal "It": head "It"
#2 clause: form declarative; verb "is"; subject #1 "It"; complement #3 "a vibrant hub"
#3 nominal "a vibrant hub": head "hub", other words "a" "vibrant"
#4 relation marked "where": from #3 "a vibrant hub" to #6 (verb "holds")
#5 nominal "the expressive Spanish language": head "language", other words "the" "expressive" "Spanish"
#6 clause: form declarative; verb "holds"; subject #5 "the expressive Spanish language"; complement #7 "sway"
#7 nominal "sway": head "sway"
#8 relation marked "over": from #6 (verb "holds") to #11 "inhabitants"
#9 nominal "the city": head "city", other words "the"
#10 relation marked "'s": from #11 "inhabitants" to #9 "the city"
#11 nominal "inhabitants": head "inhabitants"
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8"]
local: pWrong 0.80; #10 p=0.80 wrong L3 'inhabitants' the 's relation starts from "the city" not from "inhabitants"
other circuit (L3): only here: 11-11 head @11 / 7-7 dependent @6 / 8-8 dependent @6 / 9-9 head @6 / clause 10 complement 11 || only there: 11-11 modifier @10 / 7-7 head @6 / 8-8 dependent @8 / 9-9 head @8 / relation (6>8) from 6 / relation (6>8) to 8

#### s466 (real, 30 words)
"The topic of quantum entanglement is at the heart of the disparity between classical and quantum physics: entanglement is a primary feature of quantum mechanics not present in classical mechanics."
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
local: pWrong 0.92; #9 p=0.92 wrong L3 'between' the relation starts from the verb "is"; "between classical and quantum physics" modifies "the disparity" | #18 p=0.56 wrong L3 'not' negation held in a relation; it belongs to the clause
other circuit (L1): only here: 12-12 marker @(5>[13+15]) / 25-25 negation @(18>26) / 26-26 head @26 / 27-27 marker @(26>28) / relation (18>26) from 18 / relation (18>26) to 26 / relation (26>28) from 26 / relation (26>28) to 28 / relation (5>[13+15]) from 5 / relation (5>[13+15]) to [13+15] || only there: 12-12 marker @(10>[13+15]) / 25-25 negation @18 / 26-26 modifier @18 / 27-27 marker @(18>28) / relation (10>[13+15]) from 10 / relation (10>[13+15]) to [13+15] / relation (18>28) from 18 / relation (18>28) to 28

#### s553 (real, 6 words)
"Give me exactly two different responses."
#1 clause: form imperative; verb "Give"; complement #2 "me"; complement #3 "exactly two different responses"
#2 nominal "me": head "me"
#3 nominal "exactly two different responses": head "responses", other words "exactly" "two" "different"
DeepSeek: L8 accepted (first pass, deepseek-v4-1-flash-1017) votes ["L8"]
local: pWrong 0.82; #3 p=0.82 wrong L3 'exactly' an adverb of degree held as a nominal word; it is a clause modifier


# local YES, DeepSeek rejected (80)

#### s045 (nlu, 3 words)
"please play thirteen"
#1 clause: form imperative; verb "play"; modifier "thirteen"; discourse "please"
DeepSeek: L3 'thirteen' is what is played, but it is held as a modifier votes ["L3"]
local: pWrong 0.66; #1 p=0.66 wrong L3 'thirteen' a number held as a modifier; it is the complement of "play"
other circuit (L8): only here: 2-2 modifier @0 || only there: 2-2 head @2 / clause 0 complement 2

#### s048 (nlu, 4 words)
"With Grubhub order Tacobell."
#1 relation marked "With": from #4 (fragment: "Tacobell") to #2 "Grubhub order"
#2 nominal "Grubhub order": head "order", other words "Grubhub"
#3 nominal "Tacobell": head "Tacobell"
#4 clause: form fragment; complement #3 "Tacobell"
DeepSeek: L1 'order' is a noun head; the command 'order Tacobell' is lost votes ["L1"]
local: pWrong 0.23; 
other circuit (L8): only here: 0-0 marker @((3)>1) / 1-1 dependent @1 / 2-2 head @1 / clause (3) complement 3 / clause (3) form fragment / relation ((3)>1) from (3) / relation ((3)>1) to 1 || only there: 0-0 marker @(2>1) / 1-1 head @1 / 2-2 verb @2 / clause 2 complement 3 / clause 2 form imperative / relation (2>1) from 2 / relation (2>1) to 1

#### s050 (nlu, 4 words)
"With Grubhub order Tacobell."
#1 relation marked "With": from #5 (fragment: "") to #2 "Grubhub order"
#2 nominal "Grubhub order": head "order", other words "Grubhub"
#3 nominal "Tacobell": head "Tacobell"
#4 relation with no marker: from #2 "Grubhub order" to #3 "Tacobell"
#5 clause: form fragment
DeepSeek: L5 "'order' is the verb, held as head of a nominal" votes ["L5"]
local: pWrong 0.39; 
other circuit (L8): only here: 0-0 marker @(()>1) / 1-1 dependent @1 / 2-2 head @1 / clause () form fragment / relation (()>1) from () / relation (()>1) to 1 / relation (1>3) from 1 / relation (1>3) to 3 || only there: 0-0 marker @(2>1) / 1-1 head @1 / 2-2 verb @2 / clause 2 complement 3 / clause 2 form imperative / relation (2>1) from 2 / relation (2>1) to 1

#### s054 (nlu, 5 words)
"get rid of the mouse"
#1 clause: form imperative; verb "rid"; auxiliary "get"
#2 relation marked "of": from #1 (verb "rid") to #3 "the mouse"
#3 nominal "the mouse": head "mouse", other words "the"
DeepSeek: L1 'get' held as auxiliary, 'rid' as verb; 'get' is the main verb votes ["L1"]
local: pWrong 0.27; 
other circuit (L8): only here: 0-0 auxiliary @0 / 1-1 verb @0 || only there: 0-0 verb @0 / 1-1 modifier @0

#### s057 (nlu, 5 words)
"So what do you have?"
#1 clause: form interrogative; verb "have"; auxiliary "do"; subject #3 "you"; complement #2 "what"; modifier "So"
#2 nominal "what": head "what"
#3 nominal "you": head "you"
DeepSeek: L3 'So' is a discourse word but held as a clause modifier votes ["L3"]
local: pWrong 0.53; #1 p=0.53 wrong L3 'So' a discourse word held as a modifier; it is said to the listener
other circuit (L8): only here: 0-0 modifier @0 || only there: 0-0 discourse @0

#### s059 (nlu, 5 words)
"Why is my payment pending?"
#1 clause: form interrogative; verb "pending"; auxiliary "is"; subject #2 "my payment"; modifier "Why"
#2 nominal "my payment": head "payment", other words "my"
DeepSeek: L1 "'is' is the only verb, but written as auxiliary with 'pending' as verb" votes ["L1","L1","L1"]
local: pWrong 0.31; 
other circuit (L8): only here: 1-1 auxiliary @0 / 4-4 verb @0 || only there: 1-1 verb @0 / 4-4 modifier @0

#### s061 (nlu, 5 words)
"search for gluten free menus"
#1 nominal "search": head "search"
#2 relation marked "for": from #1 "search" to #3 "gluten free menus"
#3 nominal "gluten free menus": head "menus", other words "gluten" "free"
#4 clause: form fragment; complement #1 "search"
DeepSeek: L1 'search' is the command's verb, held as a nominal in a fragment votes ["L1"]
local: pWrong 0.62; #1 p=0.59 wrong L1 'search' is a verb here; the message is a command, not a fragment | #2 p=0.62 wrong L3 'search' the relation starts from a nominal; it should start from the clause
other circuit (L8): only here: 0-0 head @0 / clause (0) complement 0 / clause (0) form fragment || only there: 0-0 verb @0 / clause 0 form imperative

#### s065 (nlu, 5 words)
"what alarms i have set"
#1 nominal "what alarms": head "alarms", other words "what"
#2 nominal "i": head "i"
#3 clause: form declarative; verb "set"; auxiliary "have"; subject #2 "i"; complement #1 "what alarms"
DeepSeek: L1 'what alarms i have set' is a question, written declarative votes ["L1","L8","L1"]
local: pWrong 0.07; 
other circuit (L8): only here: clause 3 form declarative || only there: clause 3 form interrogative

#### s067 (nlu, 3 words)
"plan for tomorrow"
#1 nominal "plan": head "plan"
#2 relation marked "for": from #1 "plan" to #3 "tomorrow"
#3 nominal "tomorrow": head "tomorrow"
#4 clause: form fragment; complement #1 "plan"
DeepSeek: L1 'plan' is held as a noun in a fragment, so the command is lost votes ["L1","L1","L8"]
local: pWrong 0.04; 
other circuit (L8): only here: 0-0 head @0 / clause (0) complement 0 / clause (0) form fragment || only there: 0-0 verb @0 / clause 0 form imperative

#### s070 (nlu, 3 words)
"open google keep"
#1 clause: form imperative; verb "open"; complement #2 "google"
#2 nominal "google": head "google"
#3 clause: form imperative; verb "keep"
DeepSeek: L1 'keep' is written as a verb, but 'google keep' is one name votes ["L1"]
local: pWrong 0.45; 
other circuit (L8): only here: 1-1 head @1 / 2-2 verb @2 / clause 2 form imperative || only there: 1-1 dependent @1 / 2-2 head @1

#### s071 (nlu, 4 words)
"With Grubhub order Tacobell."
#1 relation marked "With": from #3 (fragment: "") to #2 "Grubhub order Tacobell"
#2 nominal "Grubhub order Tacobell": head "Tacobell", other words "Grubhub" "order"
#3 clause: form fragment
DeepSeek: L1 'order' is held as a dependent, so the command has no verb votes ["L1"]
local: pWrong 0.65; #2 p=0.65 wrong L5 'order' a verb held as a nominal word
other circuit (L8): only here: 0-0 marker @(()>1) / 1-1 dependent @1 / 2-2 dependent @1 / 3-3 head @1 / clause () form fragment / relation (()>1) from () / relation (()>1) to 1 || only there: 0-0 marker @(2>1) / 1-1 head @1 / 2-2 verb @2 / 3-3 head @3 / clause 2 complement 3 / clause 2 form imperative / relation (2>1) from 2 / relation (2>1) to 1

#### s072 (nlu, 4 words)
"pause and switch call"
#1 clause: form imperative; verb "pause"
#2 coordination "and" joins #1 (verb "pause") | #4 (fragment: "switch call")
#3 nominal "switch call": head "call", other words "switch"
#4 clause: form fragment; complement #3 "switch call"; shares the verb of #1 (verb "pause")
DeepSeek: L5 'switch' held as dependent of 'call'; the second command has no verb votes ["L5"]
local: pWrong 0.41; 
other circuit (L8): only here: 1-1 conjunction @[(2>0)+0] / 2-2 dependent @2 / 3-3 head @2 / clause (2>0) complement 2 / clause (2>0) ellipsis 0 / clause (2>0) form fragment / coordination [(2>0)+0] conjunct (2>0) / coordination [(2>0)+0] conjunct 0 || only there: 1-1 conjunction @[0+2] / 2-2 verb @2 / 3-3 head @3 / clause 2 complement 3 / clause 2 form imperative / coordination [0+2] conjunct 0 / coordination [0+2] conjunct 2

#### s075 (nlu, 5 words)
"what events are upcoming today"
#1 nominal "what events": head "events", other words "what"
#2 clause: form interrogative; verb "upcoming"; auxiliary "are"; subject #1 "what events"; modifier "today"
DeepSeek: L1 'upcoming' held as verb; 'are' is the verb votes ["L1"]
local: pWrong 0.65; #2 p=0.65 wrong L1 'upcoming' an adjective held as the verb; the verb is "are"
other circuit (L8): only here: 2-2 auxiliary @2 / 3-3 verb @2 || only there: 2-2 verb @2 / 3-3 modifier @2

#### s117 (nlu, 14 words)
"Can you add whipped cream and a table spoon of almond milk to it?"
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
local: pWrong 0.56; #6 p=0.56 wrong L3 'whipped cream and a table spoon' the relation "of" starts from "a table spoon", not the coordination
other circuit (L8): only here: 9-9 marker @([3+6]>10) / relation ([3+6]>10) from [3+6] / relation ([3+6]>10) to 10 || only there: 9-9 marker @(6>10) / relation (6>10) from 6 / relation (6>10) to 10

#### s120 (nlu, 13 words)
"book a train ticket weekend of the twenty sixth phoenix to los angeles"
#1 clause: form imperative; verb "book"; complement #2 "a train"; complement #3 "ticket weekend"
#2 nominal "a train": head "train", other words "a"
#3 nominal "ticket weekend": head "weekend", other words "ticket"
#4 relation marked "of": from #3 "ticket weekend" to #5 "the twenty sixth phoenix"
#5 nominal "the twenty sixth phoenix": head "phoenix", other words "the" "twenty" "sixth"
#6 relation marked "to": from #1 (verb "book") to #7 "los angeles"
#7 nominal "los angeles": head "angeles", other words "los"
DeepSeek: L3 'a train' and 'ticket weekend' split one nominal votes ["L3"]
local: pWrong 0.57; #6 p=0.57 wrong L3 'book' the relation "to" starts from "phoenix" (completing "phoenix to los angeles"), not from the verb
other circuit (L8): only here: 2-2 head @1 / 3-3 dependent @3 / 4-4 head @3 / 5-5 marker @(3>6) / clause 0 complement 3 / relation (3>6) from 3 / relation (3>6) to 6 || only there: 2-2 dependent @1 / 3-3 dependent @1 / 4-4 head @1 / 5-5 marker @(1>6) / relation (1>6) from 1 / relation (1>6) to 6

#### s125 (nlu, 17 words)
"Why do you charge for payments? Why aren't your charges clearly laid out in the agreement?"
#1 clause: form interrogative; verb "charge"; auxiliary "do"; subject #2 "you"; modifier "Why"
#2 nominal "you": head "you"
#3 relation marked "for": from #1 (verb "charge") to #4 "payments"
#4 nominal "payments": head "payments"
#5 clause: form interrogative; verb "are"; negation "n't"; subject #6 "your charges"; modifier "Why"; modifier "clearly"; modifier "laid"; modifier "out"
#6 nominal "your charges": head "charges", other words "your"
#7 relation marked "in": from #5 (verb "are") to #8 "the agreement"
#8 nominal "the agreement": head "agreement", other words "the"
DeepSeek: L1 'laid' is the main verb but is held as a modifier votes ["L1"]
local: pWrong 0.27; 
other circuit (L8): only here: 12-12 modifier @6 / 7-7 verb @6 || only there: 12-12 verb @6 / 7-7 auxiliary @6

#### s134 (nlu, 13 words)
"What is the relationship between Team_ID and School_ID , and group by attribute ACC_Road?"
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
local: pWrong 0.53; #8 p=0.53 wrong L4 'and' the message does not coordinate "the relationship" with "group"; "group by" is a separate instruction
other circuit (L8): only here: 11-11 dependent @11 / 12-12 head @11 / 8-8 conjunction @[2+9] / 9-9 head @9 / clause 1 subject [2+9] / coordination [2+9] conjunct 2 / coordination [2+9] conjunct 9 || only there: 11-11 head @11 / 12-12 dependent @11 / 8-8 conjunction @[1+9] / 9-9 verb @9 / clause 1 subject 2 / clause 9 form imperative / coordination [1+9] conjunct 1 / coordination [1+9] conjunct 9

#### s138 (nlu, 12 words)
"which things should i do when i visit the yellowstone national park"
#1 nominal "which things": head "things", other words "which"
#2 clause: form interrogative; verb "do"; auxiliary "should"; subject #3 "i"; complement #1 "which things"
#3 nominal "i": head "i"
#4 relation marked "when": from #2 (verb "do") to #6 (verb "visit")
#5 nominal "i": head "i"
#6 clause: form declarative; verb "visit"; subject #5 "i"; complement #7 "the yellowstone"; complement #8 "national park"
#7 nominal "the yellowstone": head "yellowstone", other words "the"
#8 nominal "national park": head "park", other words "national"
DeepSeek: L3 'the yellowstone national park' is one name, split into two complements votes ["L3"]
local: pWrong 0.46; 
other circuit (L8): only here: 10-10 dependent @10 / 11-11 head @10 / 9-9 head @8 / clause 7 complement 10 || only there: 10-10 dependent @8 / 11-11 head @8 / 9-9 dependent @8

#### s139 (nlu, 12 words)
"Plot date of transaction by mean share count as a trend line"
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
local: pWrong 0.52; #6 p=0.52 wrong L1 'mean' is no verb here; "mean share count" is one nominal
other circuit (L8): only here: 4-4 marker @(0>5) / 5-5 verb @5 / 6-6 dependent @6 / 7-7 head @6 / 8-8 marker @(5>9) / clause 5 complement 6 / clause 5 form nonfinite / relation (0>5) from 0 / relation (0>5) to 5 / relation (5>9) from 5 / relation (5>9) to 9 || only there: 4-4 marker @(1>5) / 5-5 dependent @5 / 6-6 dependent @5 / 7-7 head @5 / 8-8 marker @(0>9) / relation (0>9) from 0 / relation (0>9) to 9 / relation (1>5) from 1 / relation (1>5) to 5

#### s143 (nlu, 13 words)
"Update Facebook with update Facebook with 'I'm having a great day today'."
#1 clause: form imperative; verb "Update"; complement #2 "Facebook"
#2 nominal "Facebook": head "Facebook"
#3 relation marked "with": from #1 (verb "Update") to #4 "update Facebook"
#4 nominal "update Facebook": head "Facebook", other words "update"
#5 relation marked "with": from #4 "update Facebook" to #6 "I 'm"
#6 nominal "I 'm": head "I'm"
#7 clause: form nonfinite; verb "having"; complement #8 "a great day"; modifier "today"
#8 nominal "a great day": head "day", other words "a" "great"
#9 relation with no marker: from #4 "update Facebook" to #7 (verb "having")
DeepSeek: L1 'I'm having' is a declarative clause, not a nonfinite fragment votes ["L1"]
local: pWrong 0.65; #4 p=0.60 wrong L5 'update' a verb held as a nominal word; "update Facebook" is a clause | #6 p=0.65 wrong L3 'I'm' a verb held as a nominal; "having" is the verb of the clause
other circuit (L8): only here: 12-12 modifier @8 / 5-5 marker @(3>6) / 6-7 head @6 / 8-8 verb @8 / clause 8 complement 9 / clause 8 form nonfinite / relation (3>6) from 3 / relation (3>6) to 6 / relation (3>8) from 3 / relation (3>8) to 8 || only there: 12-12 modifier @7 / 5-5 marker @(0>7) / 6-6 head @6 / 7-7 auxiliary @7 / 8-8 verb @7 / clause 7 complement 9 / clause 7 form declarative / clause 7 subject 6 / relation (0>7) from 0 / relation (0>7) to 7

#### s145 (nlu, 12 words)
"I got my new card where do I go to activate it?"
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
local: pWrong 0.30; 
other circuit (L8): only here: 5-5 marker @(2>6) / relation (2>6) from 2 / relation (2>6) to 6 || only there: 5-5 head @5 / clause 6 complement 5 / relation (6>1) from 6 / relation (6>1) to 1

#### s149 (nlu, 13 words)
"What is the relationship between Team_ID and School_ID , and group by attribute ACC_Road?"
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
local: pWrong 0.37; 
other circuit (L8): only here: 11-11 dependent @11 / 12-12 head @11 / clause 9 form interrogative || only there: 11-11 head @11 / 12-12 dependent @11 / clause 9 form imperative

#### s191 (nlu, 37 words)
"For those employees whose salary is in the range of 8000 and 12000 and commission is not null or department number does not equal to 40, visualize a line chart about the change of employee_id over hire_date ."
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
local: pWrong 0.50; 
other circuit (L8): only here: 0-0 marker @(5>1) / 11-11 conjunction @[12+7] / 13-13 conjunction @[15+5] / 18-18 conjunction @[15+21] / 6-6 marker @(5>[12+7]) / 9-9 marker @(7>10) / coordination [12+7] conjunct 12 / coordination [12+7] conjunct 7 / coordination [15+21] conjunct 15 / coordination [15+21] conjunct 21 / coordination [15+5] conjunct 15 / coordination [15+5] conjunct 5 / relation (5>1) from 5 / relation (5>1) to 1 / relation (5>[12+7]) from 5 / relation (5>[12+7]) to [12+7] / relation (7>10) from 7 / relation (7>10) to 10 || only there: 0-0 marker @(26>1) / 11-11 conjunction @[10+12] / 13-13 conjunction @[15+21+5] / 18-18 conjunction @[15+21+5] / 6-6 marker @(5>7) / 9-9 marker @(7>[10+12]) / coordination [10+12] conjunct 10 / coordination [10+12] conjunct 12 / coordination [15+21+5] conjunct 15 / coordination [15+21+5] conjunct 21 / coordination [15+21+5] conjunct 5 / relation (1>[15+21+5]) from 1 / relation (1>[15+21+5]) to [15+21+5] / relation (26>1) from 26 / relation (26>1) to 1 / relation (5>7) from 5 / relation (5>7) to 7 / relation (7>[10+12]) from 7 / relation (7>[10+12]) to [10+12]

#### s192 (nlu, 34 words)
"For those employees who do not work in departments with managers that have ids between 100 and 200, a bar chart shows the distribution of email and manager_id , display X in desc order please."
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
local: pWrong 0.07; 
other circuit (L8): only here: 0-0 marker @(28>1) / 3-3 marker @(1>4) / coordination [21+28] conjunct 21 / coordination [21+28] conjunct 28 / relation (28>1) from 28 / relation (28>1) to 1 || only there: 0-0 marker @(21>1) / 3-3 head @3 / clause 4 subject 3 / relation (21>1) from 21 / relation (21>1) to 1

#### s198 (nlu, 34 words)
"Show the number of courses each instructor taught in a stacked bar chart The x-axis is the instructor's first name and group by course description, display in ascending by the x axis."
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
local: pWrong 0.21; 
other circuit (L8): only here: 22-22 conjunction @[16+23] / 8-8 marker @(7>9) / clause 23 form nonfinite / coordination [16+23] conjunct 16 / coordination [16+23] conjunct 23 / relation (1>7) from 1 / relation (1>7) to 7 / relation (1>[16+23]) from 1 / relation (1>[16+23]) to [16+23] / relation (7>9) from 7 / relation (7>9) to 9 || only there: 22-22 conjunction @[0+16+23+27] / 8-8 marker @(0>9) / clause 23 form imperative / coordination [0+16+23+27] conjunct 0 / coordination [0+16+23+27] conjunct 16 / coordination [0+16+23+27] conjunct 23 / coordination [0+16+23+27] conjunct 27 / relation (0>9) from 0 / relation (0>9) to 9 / relation (4>7) from 4 / relation (4>7) to 7

#### s200 (nlu, 34 words)
"For those employees who do not work in departments with managers that have ids between 100 and 200, a line chart shows the change of commission_pct over hire_date, and sort X in asc order."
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
local: pWrong 0.49; 
other circuit (L8): only here: 0-0 marker @(4>1) / 14-14 marker @(12>[15+17]) / 26-26 marker @(21>27) / relation (12>[15+17]) from 12 / relation (12>[15+17]) to [15+17] / relation (21>27) from 21 / relation (21>27) to 27 / relation (4>1) from 4 / relation (4>1) to 1 || only there: 0-0 marker @(21>1) / 14-14 marker @(13>[15+17]) / 26-26 marker @(22>27) / relation (13>[15+17]) from 13 / relation (13>[15+17]) to [15+17] / relation (1>4) from 1 / relation (1>4) to 4 / relation (21>1) from 21 / relation (21>1) to 1 / relation (22>27) from 22 / relation (22>27) to 27

#### s220 (nlu, 36 words)
"For those employees who do not work in departments with managers that have ids between 100 and 200, draw a bar chart about the distribution of phone_number and manager_id , and order by the bars in ascending."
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
local: pWrong 0.63; #10 p=0.55 wrong L3 'ids' the subject is missing; "that" (referring to managers) is the subject | #12 p=0.63 wrong L3 'have' the relation starts from the verb; "between 100 and 200" modifies "ids"
other circuit (L8): only here: 0-0 marker @(4>1) / 14-14 marker @(12>[15+17]) / 3-3 head @3 / 34-34 marker @(30>35) / clause 4 subject 3 / relation (12>[15+17]) from 12 / relation (12>[15+17]) to [15+17] / relation (30>35) from 30 / relation (30>35) to 35 / relation (4>1) from 4 / relation (4>1) to 1 || only there: 0-0 marker @(18>1) / 14-14 marker @(13>[15+17]) / 3-3 marker @(1>4) / 34-34 marker @(32>35) / relation (13>[15+17]) from 13 / relation (13>[15+17]) to [15+17] / relation (18>1) from 18 / relation (18>1) to 1 / relation (1>4) from 1 / relation (1>4) to 4 / relation (32>35) from 32 / relation (32>35) to 35

#### s221 (nlu, 45 words)
"For those employees whose salary is in the range of 8000 and 12000 and commission is not null or department number does not equal to 40, return a bar chart about the distribution of job_id and the sum of department_id , and group by attribute job_id."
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
local: pWrong 0.13; 
other circuit (L8): only here: 0-0 marker @(5>1) / 11-11 conjunction @[12+7] / 13-13 conjunction @[15+5] / 18-18 conjunction @[15+21] / 43-43 dependent @43 / 44-44 head @43 / 6-6 marker @(5>[12+7]) / 9-9 marker @(7>10) / coordination [12+7] conjunct 12 / coordination [12+7] conjunct 7 / coordination [15+21] conjunct 15 / coordination [15+21] conjunct 21 / coordination [15+5] conjunct 15 / coordination [15+5] conjunct 5 / relation (5>1) from 5 / relation (5>1) to 1 / relation (5>[12+7]) from 5 / relation (5>[12+7]) to [12+7] / relation (7>10) from 7 / relation (7>10) to 10 || only there: 0-0 marker @(26>1) / 11-11 conjunction @[10+12] / 13-13 conjunction @[15+21+5] / 18-18 conjunction @[15+21+5] / 43-43 head @43 / 44-44 dependent @43 / 6-6 marker @(5>7) / 9-9 marker @(7>[10+12]) / coordination [10+12] conjunct 10 / coordination [10+12] conjunct 12 / coordination [15+21+5] conjunct 15 / coordination [15+21+5] conjunct 21 / coordination [15+21+5] conjunct 5 / relation (1>[15+21+5]) from 1 / relation (1>[15+21+5]) to [15+21+5] / relation (26>1) from 26 / relation (26>1) to 1 / relation (5>7) from 5 / relation (5>7) to 7 / relation (7>[10+12]) from 7 / relation (7>[10+12]) to [10+12]

#### s225 (nlu, 35 words)
"For those records from the products and each product's manufacturer, find name and manufacturer , and group by attribute founder, and visualize them by a bar chart, could you display by the Manufacturer in asc?"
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
local: pWrong 0.14; 
other circuit (L8): only here: 15-15 conjunction @[11+16+21+27] / 18-18 dependent @18 / 19-19 head @18 / 20-20 conjunction @[11+16+21+27] / 33-33 marker @(31>34) / coordination [11+16+21+27] conjunct 11 / coordination [11+16+21+27] conjunct 16 / coordination [11+16+21+27] conjunct 21 / coordination [11+16+21+27] conjunct 27 / relation (31>34) from 31 / relation (31>34) to 34 || only there: 15-15 conjunction @[11+16+21] / 18-18 head @18 / 19-19 dependent @18 / 20-20 conjunction @[11+16+21] / 33-33 marker @(27>34) / coordination [11+16+21] conjunct 11 / coordination [11+16+21] conjunct 16 / coordination [11+16+21] conjunct 21 / relation (27>34) from 27 / relation (27>34) to 34

#### s209 (nlu, 35 words)
"For those records from the products and each product's manufacturer, find name and code , and group by attribute founder, and visualize them by a bar chart, and show in ascending by the Y please."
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
local: pWrong 0.26; 
other circuit (L8): only here: 0-0 marker @(11>[1+10]) / 3-3 marker @(1>4) / 6-6 conjunction @[1+10] / coordination [1+10] conjunct 1 / coordination [1+10] conjunct 10 / relation (11>[1+10]) from 11 / relation (11>[1+10]) to [1+10] / relation (1>4) from 1 / relation (1>4) to 4 || only there: 0-0 marker @(11>1) / 3-3 marker @(1>[10+4]) / 6-6 conjunction @[10+4] / coordination [10+4] conjunct 10 / coordination [10+4] conjunct 4 / relation (11>1) from 11 / relation (11>1) to 1 / relation (1>[10+4]) from 1 / relation (1>[10+4]) to [10+4]

#### s211 (nlu, 22 words)
"Give me the comparison about the amount of date_address_from over the date_address_from , and group by attribute other_details and bin date_address_from by weekday."
#1 clause: form imperative; verb "Give"; complement #2 "me"; complement #3 "the comparison"
#2 nominal "me": head "me"
#3 nominal "the comparison": head "comparison", other words "the"
#4 relation marked "about": from #3 "the comparison" to #5 "the amount"
#5 nominal "the amount": head "amount", other words "the"
#6 relation marked "of": from #5 "the amount" to #7 "date_address_from"
#7 nominal "date_address_from": head "date_address_from"
#8 relation marked "over": from #1 (verb "Give") to #9 "the date_address_from" (start ambiguous)
#9 nominal "the date_address_from": head "date_address_from", other words "the"
#10 coordination "and" joins #1 (verb "Give") | #11 (verb "group")
#11 clause: form imperative; verb "group"
#12 relation marked "by": from #11 (verb "group") to #15 "attribute … and bin date_address_from"
#13 nominal "attribute": head "attribute"
#14 nominal "other_details": head "other_details"
#15 coordination "and" joins #13 "attribute" | #16 "bin date_address_from"
#16 nominal "bin date_address_from": head "date_address_from", other words "bin"
#17 relation marked "by": from #11 (verb "group") to #18 "weekday"
#18 nominal "weekday": head "weekday"
#19 relation with no marker: from #13 "attribute" to #14 "other_details"
DeepSeek: L5 'bin date_address_from by weekday' has no clause; 'bin' held as dependent votes ["L8","L5","L5"]
local: pWrong 0.45; 
other circuit (L8): only here: 12-12 conjunction @[0+13] / 14-14 marker @(13>[15+18]) / 16-16 head @16 / 17-17 conjunction @[15+18] / 18-18 dependent @18 / 19-19 head @18 / 20-20 marker @(13>21) / 9-9 marker @(0>10) / coordination [0+13] conjunct 0 / coordination [0+13] conjunct 13 / coordination [15+18] conjunct 15 / coordination [15+18] conjunct 18 / relation (0>10) attachment ambiguous / relation (0>10) from 0 / relation (0>10) to 10 / relation (13>21) from 13 / relation (13>21) to 21 / relation (13>[15+18]) from 13 / relation (13>[15+18]) to [15+18] / relation (15>16) from 15 / relation (15>16) to 16 || only there: 12-12 conjunction @[0+13+18] / 14-14 marker @(13>15) / 16-16 dependent @15 / 17-17 conjunction @[0+13+18] / 18-18 verb @18 / 19-19 head @19 / 20-20 marker @(18>21) / 9-9 marker @(5>10) / clause 18 complement 19 / clause 18 form imperative / coordination [0+13+18] conjunct 0 / coordination [0+13+18] conjunct 13 / coordination [0+13+18] conjunct 18 / relation (13>15) from 13 / relation (13>15) to 15 / relation (18>21) from 18 / relation (18>21) to 21 / relation (5>10) from 5 / relation (5>10) to 10

#### s212 (nlu, 23 words)
"Find the number of students who took some course and got A or C and group by first name in a pie chart."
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
local: pWrong 0.26; 
other circuit (L8): only here: 14-14 conjunction @[10+15+6] / 19-19 marker @(0>20) / 5-5 marker @(4>[10+15+6]) / 9-9 conjunction @[10+15+6] / clause 15 form declarative / coordination [10+15+6] conjunct 10 / coordination [10+15+6] conjunct 15 / coordination [10+15+6] conjunct 6 / relation (0>20) attachment ambiguous / relation (0>20) from 0 / relation (0>20) to 20 / relation (4>[10+15+6]) from 4 / relation (4>[10+15+6]) to [10+15+6] || only there: 14-14 conjunction @[0+15] / 19-19 marker @(15>20) / 5-5 head @5 / 9-9 conjunction @[10+6] / clause 15 form imperative / clause 6 subject 5 / coordination [0+15] conjunct 0 / coordination [0+15] conjunct 15 / coordination [10+6] conjunct 10 / coordination [10+6] conjunct 6 / relation (15>20) from 15 / relation (15>20) to 20 / relation (4>[10+6]) from 4 / relation (4>[10+6]) to [10+6]

#### s267 (nlu, 7 words)
"When is my next meeting Andrew mark"
#1 clause: form interrogative; verb "is"; subject #2 "my next meeting Andrew mark"; modifier "When"
#2 nominal "my next meeting Andrew mark": head "mark", other words "my" "next" "meeting" "Andrew"
DeepSeek: L3 'my next meeting' merged with 'Andrew mark', headed 'mark' votes ["L8","L3","L3"]
local: pWrong 0.61; #2 p=0.61 wrong L3 'Andrew mark' two separate nominals merged into one; "Andrew" is a separate addressee nominal, not a nominal word of "meeting"
other circuit (L8): only here: 4-4 dependent @2 / 5-5 dependent @2 / 6-6 head @2 || only there: 4-4 head @2 / 5-6 head @5 / clause 0 complement 5

#### s274 (nlu, 8 words)
"What do you need to verify my identity?"
#1 nominal "What": head "What"
#2 clause: form interrogative; verb "need"; auxiliary "do"; subject #3 "you"
#3 nominal "you": head "you"
#4 relation marked "to": from #2 (verb "need") to #5 (verb "verify")
#5 clause: form nonfinite; verb "verify"; complement #1 "What"; complement #6 "my identity"
#6 nominal "my identity": head "identity", other words "my"
DeepSeek: L3 'What' is complement of 'verify'; it is what you need votes ["L3"]
local: pWrong 0.14; 
other circuit (L8): only here: clause 5 complement 0 || only there: clause 1 complement 0

#### s275 (nlu, 6 words)
"Delete from contacts 555-111-8888."
#1 clause: form imperative; verb "Delete"
#2 relation marked "from": from #1 (verb "Delete") to #3 "contacts"
#3 nominal "contacts": head "contacts"
#4 nominal "555 111 8888": head "8888", other words "555" "111"
#5 relation with no marker: from #3 "contacts" to #4 "555 111 8888"
DeepSeek: L3 the number is the object of 'Delete', not a dependent of 'contacts' votes ["L3"]
local: pWrong 0.10; 
other circuit (L8): only here: relation (2>3) from 2 / relation (2>3) to 3 || only there: clause 0 complement 3

#### s276 (nlu, 7 words)
"alexa please send an email to mom"
#1 nominal "alexa": head "alexa"
#2 clause: form imperative; verb "send"; complement #1 "alexa"; complement #3 "an email"; discourse "please"
#3 nominal "an email": head "email", other words "an"
#4 relation marked "to": from #2 (verb "send") to #5 "mom"
#5 nominal "mom": head "mom"
DeepSeek: L3 'alexa' is held as a complement of 'send'; it is a form of address votes ["L3"]
local: pWrong 0.44; 
other circuit (L8): only here: clause 1 complement 0 || only there: clause (0) complement 0 / clause (0) form fragment

#### s278 (nlu, 7 words)
"take me to layfayette saint and canal"
#1 clause: form imperative; verb "take"; complement #2 "me"
#2 nominal "me": head "me"
#3 relation marked "to": from #1 (verb "take") to #4 (verb "layfayette")
#4 clause: form nonfinite; verb "layfayette"; complement #6 "saint and canal"
#5 nominal "saint": head "saint"
#6 coordination "and" joins #5 "saint" | #7 "canal"
#7 nominal "canal": head "canal"
DeepSeek: L1 'layfayette' is written as the verb of the 'to' clause; it is a name votes ["L1"]
local: pWrong 0.47; 
other circuit (L8): only here: 2-2 marker @(0>3) / 3-3 verb @3 / 4-4 head @4 / 5-5 conjunction @[4+6] / clause 3 complement [4+6] / clause 3 form nonfinite / coordination [4+6] conjunct 4 / coordination [4+6] conjunct 6 / relation (0>3) from 0 / relation (0>3) to 3 || only there: 2-2 marker @(0>[3+6]) / 3-3 dependent @3 / 4-4 head @3 / 5-5 conjunction @[3+6] / coordination [3+6] conjunct 3 / coordination [3+6] conjunct 6 / relation (0>[3+6]) from 0 / relation (0>[3+6]) to [3+6]

#### s282 (nlu, 8 words)
"change the station to eighty two point four"
#1 clause: form imperative; verb "change"; complement #2 "the station"; complement #5 "two point"
#2 nominal "the station": head "station", other words "the"
#3 relation marked "to": from #1 (verb "change") to #4 "eighty"
#4 nominal "eighty": head "eighty"
#5 nominal "two point": head "point", other words "two"
#6 nominal "four": head "four"
#7 relation with no marker: from #5 "two point" to #6 "four"
DeepSeek: L3 'eighty two point four' split; 'eighty' tied separately to 'station' votes ["L3"]
local: pWrong 0.30; 
other circuit (L8): only here: 4-4 head @4 / 5-5 dependent @5 / 6-6 head @5 / clause 0 complement 5 / relation (5>7) from 5 / relation (5>7) to 7 || only there: 4-4 dependent @4 / 5-5 dependent @4 / 6-6 head @4 / relation (4>7) from 4 / relation (4>7) to 7

#### s283 (nlu, 8 words)
"Add masks put masks on the Kroger list."
#1 clause: form imperative; verb "Add"; complement #2 "masks put"
#2 nominal "masks put": head "masks", other words "put"
#3 nominal "masks": head "masks"
#4 relation marked "on": from #1 (verb "Add") to #5 "the Kroger list"
#5 nominal "the Kroger list": head "list", other words "the" "Kroger"
#6 relation with no marker: from #2 "masks put" to #3 "masks"
DeepSeek: L5 'put' is the verb of a second command, held as a dependent votes ["L5"]
local: pWrong 0.52; #2 p=0.52 wrong L5 'put' a verb held as a nominal word
other circuit (L8): only here: 2-2 dependent @1 / 4-4 marker @(0>5) / relation (0>5) from 0 / relation (0>5) to 5 / relation (1>3) from 1 / relation (1>3) to 3 || only there: 2-2 verb @2 / 4-4 marker @(2>5) / clause 2 complement 3 / clause 2 form nonfinite / relation (1>2) from 1 / relation (1>2) to 2 / relation (2>5) from 2 / relation (2>5) to 5

#### s285 (nlu, 8 words)
"post new status on facebook time to celebrate"
#1 clause: form imperative; verb "post"; complement #2 "new status"
#2 nominal "new status": head "status", other words "new"
#3 relation marked "on": from #1 (verb "post") to #4 "facebook time"
#4 nominal "facebook time": head "time", other words "facebook"
#5 relation marked "to": from #1 (verb "post") to #6 (verb "celebrate")
#6 clause: form nonfinite; verb "celebrate"
DeepSeek: L3 'to celebrate' is tied to 'post' instead of 'time' votes ["L3"]
local: pWrong 0.16; 
other circuit (L8): only here: 6-6 marker @(0>7) / relation (0>7) from 0 / relation (0>7) to 7 || only there: 6-6 marker @(4>7) / relation (0>4) attachment ambiguous / relation (4>7) from 4 / relation (4>7) to 7

#### s286 (nlu, 7 words)
"google train tickets to washington d. c."
#1 nominal "google train tickets": head "tickets", other words "google" "train"
#2 relation marked "to": from #1 "google train tickets" to #3 "washington d c"
#3 nominal "washington d c": head "d. c", other words "washington"
#4 clause: form fragment; complement #1 "google train tickets"
DeepSeek: L1 'google' is the command's verb but held as a dependent of 'tickets' votes ["L1"]
local: pWrong 0.12; 
other circuit (L8): only here: 0-0 dependent @0 / 1-1 dependent @0 / 2-2 head @0 / 3-3 marker @(0>4) / 5-6 head @4 / clause (0) complement 0 / clause (0) form fragment / relation (0>4) from 0 / relation (0>4) to 4 || only there: 0-0 verb @0 / 1-1 dependent @1 / 2-2 head @1 / 3-3 marker @(1>4) / 5-5 dependent @4 / 6-6 head @4 / clause 0 complement 1 / clause 0 form imperative / relation (1>4) from 1 / relation (1>4) to 4

#### s290 (nlu, 7 words)
"have a bucket hang off the fence"
#1 clause: form imperative; verb "have"
#2 nominal "a bucket": head "bucket", other words "a"
#3 clause: form nonfinite; verb "hang"; subject #2 "a bucket"; complement #4 "the fence"; modifier "off"
#4 nominal "the fence": head "fence", other words "the"
#5 relation with no marker: from #1 (verb "have") to #3 (verb "hang")
DeepSeek: L3 'off the fence': 'off' is a marker, held as a clause modifier votes ["L8","L3","L3"]
local: pWrong 0.57; #3 p=0.57 wrong L3 'a bucket' the subject of a nonfinite clause is held in another clause; it belongs to #3
other circuit (L8): only here: 4-4 modifier @3 / clause 3 complement 5 || only there: 4-4 marker @(3>5) / relation (3>5) from 3 / relation (3>5) to 5

#### s292 (nlu, 10 words)
"Add attend music festival for three days on November 20th"
#1 clause: form imperative; verb "Add"; complement #2 "attend music festival"
#2 nominal "attend music festival": head "festival", other words "attend" "music"
#3 relation marked "for": from #2 "attend music festival" to #4 "three days"
#4 nominal "three days": head "days", other words "three"
#5 relation marked "on": from #1 (verb "Add") to #6 "November 20th" (start ambiguous)
#6 nominal "November 20th": head "20th", other words "November"
DeepSeek: L5 'attend' is held as a dependent of 'festival'; no clause has it as verb votes ["L5"]
local: pWrong 0.60; #2 p=0.60 wrong L5 'attend' a verb held as a nominal word
other circuit (L8): only here: 1-1 dependent @1 / 2-2 dependent @1 / 3-3 head @1 / 7-7 marker @(0>8) / clause 0 complement 1 / relation (0>8) attachment ambiguous / relation (0>8) from 0 / relation (0>8) to 8 || only there: 1-1 verb @1 / 2-2 dependent @2 / 3-3 head @2 / 7-7 marker @(1>8) / clause 1 complement 2 / clause 1 form nonfinite / relation (0>1) from 0 / relation (0>1) to 1 / relation (1>8) from 1 / relation (1>8) to 8

#### s298 (nlu, 6 words)
"clear event from calendar and refresh"
#1 clause: form imperative; verb "clear"; complement #2 "event"
#2 nominal "event": head "event"
#3 relation marked "from": from #1 (verb "clear") to #5 "calendar and refresh"
#4 nominal "calendar": head "calendar"
#5 coordination "and" joins #4 "calendar" | #6 "refresh"
#6 nominal "refresh": head "refresh"
DeepSeek: L3 'refresh' made a nominal coordinated with 'calendar', not a second verb votes ["L3","L3","L5"]
local: pWrong 0.31; 
other circuit (L8): only here: 2-2 marker @(0>[3+5]) / 4-4 conjunction @[3+5] / 5-5 head @5 / coordination [3+5] conjunct 3 / coordination [3+5] conjunct 5 / relation (0>[3+5]) from 0 / relation (0>[3+5]) to [3+5] || only there: 2-2 marker @(0>3) / 4-4 conjunction @[0+5] / 5-5 verb @5 / clause 5 form imperative / coordination [0+5] conjunct 0 / coordination [0+5] conjunct 5 / relation (0>3) from 0 / relation (0>3) to 3

#### s300 (nlu, 9 words)
"convert eight am manila time to new york time"
#1 clause: form imperative; verb "convert"; complement #2 "eight am"; complement #3 "manila time"
#2 nominal "eight am": head "am", other words "eight"
#3 nominal "manila time": head "time", other words "manila"
#4 relation marked "to": from #3 "manila time" to #5 "new york time"
#5 nominal "new york time": head "time", other words "new" "york"
DeepSeek: L3 'eight am' and 'manila time' are one time nominal, split votes ["L3"]
local: pWrong 0.17; 
other circuit (L8): only here: 5-5 marker @(3>6) / clause 0 complement 3 / relation (3>6) from 3 / relation (3>6) to 6 || only there: 5-5 marker @(0>6) / relation (0>6) from 0 / relation (0>6) to 6 / relation (1>3) from 1 / relation (1>3) to 3

#### s302 (nlu, 6 words)
"where is the rain coming from"
#1 clause: form interrogative; verb "coming"; auxiliary "is"; subject #2 "the rain"; modifier "where"; modifier "from"
#2 nominal "the rain": head "rain", other words "the"
DeepSeek: L3 'from' held as modifier; relation to 'where' is lost votes ["L3"]
local: pWrong 0.35; 
other circuit (L8): only here: 0-0 modifier @0 / 1-1 auxiliary @0 / 4-4 verb @0 / 5-5 modifier @0 / clause 0 form interrogative / clause 0 subject 2 || only there: 0-0 head @0 / 1-1 auxiliary @1 / 4-4 verb @1 / 5-5 marker @(1>0) / clause 1 form interrogative / clause 1 subject 2 / relation (1>0) from 1 / relation (1>0) to 0

#### s303 (nlu, 8 words)
"Read me the messages Stephanie sent me today."
#1 clause: form imperative; verb "Read"; complement #2 "me"; complement #3 "the messages"
#2 nominal "me": head "me"
#3 nominal "the messages": head "messages", other words "the"
#4 nominal "Stephanie": head "Stephanie"
#5 clause: form declarative; verb "sent"; complement #6 "me"; modifier "today"
#6 nominal "me": head "me"
#7 relation with no marker: from #3 "the messages" to #4 "Stephanie"
DeepSeek: L6 'sent me today' is tied to nothing and has no subject votes ["L6"]
local: pWrong 0.39; 
other circuit (L8): only here: relation (2>4) from 2 / relation (2>4) to 4 || only there: clause 5 subject 4 / relation (2>5) from 2 / relation (2>5) to 5

#### s344 (real, 2 words)
"B) accommodation"
#1 nominal "B accommodation": head "accommodation", other words "B"
#2 clause: form fragment; complement #1 "B accommodation"
DeepSeek: L3 'B' held as dependent of 'accommodation'; item label merged votes ["L3"]
local: pWrong 0.06; 


#### s346 (real, 4 words)
"\"Add Trading Funds\",\n  \"AITradeSubFunds\":"
#1 clause: form imperative; verb "Add"; complement #2 "Trading Funds"; modifier "AITradeSubFunds"
#2 nominal "Trading Funds": head "Funds", other words "Trading"
DeepSeek: L3 'AITradeSubFunds' is a modifier of 'Add', but it is a separate label votes ["L3"]
local: pWrong 0.39; 
other circuit (L8): only here: 3-3 modifier @0 || only there: 3-3 head @3 / clause 0 complement 3

#### s349 (real, 4 words)
"\"Today's Profit\",\n  \"totalProfit\":"
#1 nominal "Today": head "Today"
#2 clause: form declarative; verb "'s"; subject #1 "Today"; complement #3 "Profit"; modifier "totalProfit"
#3 nominal "Profit": head "Profit"
DeepSeek: L1 'Today's Profit' — "'s" written as a declarative verb where it marks possession votes ["L1"]
local: pWrong 0.50; 
other circuit (L8): only here: 0-0 head @0 / 1-1 verb @1 / 2-2 head @2 / 3-3 modifier @1 / clause 1 complement 2 / clause 1 form declarative / clause 1 subject 0 || only there: 0-2 head @0 / 3-3 head @3 / clause (0) complement 0 / clause (0) form fragment / relation (0>3) from 0 / relation (0>3) to 3

#### s351 (real, 2 words)
"\"Balance\",\n  \"AITradeAddFunds\":"
#1 nominal "Balance": head "Balance"
#2 clause: form fragment; complement #1 "Balance"; modifier "AITradeAddFunds"
DeepSeek: L3 'AITradeAddFunds' is a modifier, not a second quoted nominal votes ["L3"]
local: pWrong 0.02; 
other circuit (L8): only here: 1-1 modifier @1 / clause 1 complement 0 / clause 1 form fragment || only there: 1-1 head @1 / clause (0) complement 0 / clause (0) form fragment / relation (0>1) from 0 / relation (0>1) to 1

#### s354 (real, 1 words)
"pass"
#1 nominal "pass": head "pass"
#2 clause: form fragment; complement #1 "pass"
DeepSeek: L1 'pass' held as a noun in a fragment; command lost votes ["L1","L1","L1"]
local: pWrong 0.01; 
other circuit (L8): only here: 0-0 head @0 / clause (0) complement 0 / clause (0) form fragment || only there: 0-0 verb @0 / clause 0 form imperative

#### s356 (real, 1 words)
"Rules:"
#1 clause: form declarative; verb "Rules"
DeepSeek: L1 'Rules' is a heading nominal, not a verb votes ["L1"]
local: pWrong 0.65; #1 p=0.65 wrong L1 'Rules' a noun held as a verb; the message is a fragment
other circuit (L8): only here: 0-0 verb @0 / clause 0 form declarative || only there: 0-0 head @0 / clause (0) complement 0 / clause (0) form fragment

#### s361 (real, 5 words)
"Refrain from using any commas."
#1 nominal "Refrain": head "Refrain"
#2 relation marked "from": from #5 (fragment: "Refrain") to #3 (verb "using")
#3 clause: form nonfinite; verb "using"; complement #4 "any commas"
#4 nominal "any commas": head "commas", other words "any"
#5 clause: form fragment; complement #1 "Refrain"
DeepSeek: L1 'Refrain' is a nominal, but it is the command's verb votes ["L1"]
local: pWrong 0.60; #1 p=0.60 wrong L1 'Refrain' is a verb here (imperative); the message is a command
other circuit (L8): only here: 0-0 head @0 / 1-1 marker @((0)>2) / clause (0) complement 0 / clause (0) form fragment / relation ((0)>2) from (0) / relation ((0)>2) to 2 || only there: 0-0 verb @0 / 1-1 marker @(0>2) / clause 0 form imperative / relation (0>2) from 0 / relation (0>2) to 2

#### s362 (real, 3 words)
"\"Your invitation code\","
#1 nominal "Your invitation": head "invitation", other words "Your"
#2 nominal "code": head "code"
#3 clause: form fragment; complement #1 "Your invitation"; complement #2 "code"
DeepSeek: L3 'Your invitation' and 'code' are split into two nominals votes ["L3"]
local: pWrong 0.27; 
other circuit (L8): only here: 0-0 dependent @0 / 1-1 head @0 / 2-2 head @2 / clause (0>2) complement 0 / clause (0>2) complement 2 / clause (0>2) form fragment || only there: 0-2 head @0 / clause (0) complement 0 / clause (0) form fragment

#### s368 (real, 2 words)
"B. product"
#1 nominal "B": head "B"
#2 clause: form fragment; modifier "product"
#3 relation with no marker: from #2 (fragment: "product") to #1 "B"
DeepSeek: L3 'product' is held as a modifier, not a nominal item votes ["L3"]
local: pWrong 0.44; 
other circuit (L8): only here: 1-1 modifier @1 / clause 1 form fragment / relation (1>0) from 1 / relation (1>0) to 0 || only there: 1-1 head @1 / clause (1) complement 1 / clause (1) form fragment / relation ((1)>0) from (1) / relation ((1)>0) to 0

#### s369 (real, 5 words)
"<<title>>."
#1 clause: form fragment; modifier "<"; modifier "title"; modifier ">"; modifier ">"; discourse "<"
DeepSeek: L3 'title' is a modifier, not the head of a nominal votes ["L3"]
local: pWrong 0.22; 
other circuit (L8): only here: 0-0 discourse @0 / 1-1 modifier @0 / 2-2 modifier @0 / 3-3 modifier @0 / 4-4 modifier @0 / clause 0 form fragment || only there: 0-4 head @0 / clause (0) complement 0 / clause (0) form fragment

#### s419 (real, 18 words)
"**PHP:** PHP, a server-side scripting language, is adept at crafting dynamic web pages."
#1 clause: form declarative; verb "is"; subject #2 "PHP * * PHP"; modifier "*"; modifier "*"; modifier "adept"
#2 nominal "PHP * * PHP": head "PHP", other words "PHP" "*" "*"
#3 nominal "a server side scripting language": head "language", other words "a" "server-side" "scripting"
#4 relation marked "at": from #1 (verb "is") to #5 (verb "crafting")
#5 clause: form nonfinite; verb "crafting"; complement #6 "dynamic web pages"
#6 nominal "dynamic web pages": head "pages", other words "dynamic" "web"
#7 relation with no marker: from #2 "PHP * * PHP" to #3 "a server side scripting language"
DeepSeek: L3 two 'PHP' words merged in one nominal; the heading is lost votes ["L3"]
local: pWrong 0.32; 


#### s423 (real, 13 words)
"Write a funny letter to 6th graders at your school in list format."
#1 clause: form imperative; verb "Write"; complement #2 "a funny letter"
#2 nominal "a funny letter": head "letter", other words "a" "funny"
#3 relation marked "to": from #2 "a funny letter" to #4 "6th graders"
#4 nominal "6th graders": head "graders", other words "6th"
#5 relation marked "at": from #2 "a funny letter" to #6 "your school"
#6 nominal "your school": head "school", other words "your"
#7 relation marked "in": from #6 "your school" to #8 "list format"
#8 nominal "list format": head "format", other words "list"
DeepSeek: L3 'in list format' starts at 'school', but it describes the letter votes ["L3"]
local: pWrong 0.61; #7 p=0.61 wrong L3 'in' the relation starts from the wrong end; "in list format" modifies the verb "Write", not "your school"
other circuit (L8): only here: 10-10 marker @(8>11) / relation (8>11) from 8 / relation (8>11) to 11 || only there: 10-10 marker @(0>11) / relation (0>11) from 0 / relation (0>11) to 11

#### s433 (real, 18 words)
"A story about a villain named Dr. Hydro that includes details about hydrogen from an 11 year old"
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
local: pWrong 0.42; 
other circuit (L8): only here: 13-13 marker @(12>14) / 15-15 dependent @15 / 16-16 head @15 / 8-8 marker @(0>9) / clause 9 complement 15 / relation (0>9) from 0 / relation (0>9) to 9 / relation (12>14) from 12 / relation (12>14) to 14 || only there: 13-13 marker @(10>14) / 15-15 dependent @14 / 16-16 dependent @14 / 8-8 marker @(3>9) / relation (10>14) from 10 / relation (10>14) to 14 / relation (3>9) from 3 / relation (3>9) to 9

#### s444 (real, 15 words)
"End your response with the exact question: Is there anything else I can help with?"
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
local: pWrong 0.60; #5 p=0.60 wrong L1 'Is' a clear question written as declarative
other circuit (L8): only here: clause 7 form declarative / relation (4>7) from 4 / relation (4>7) to 7 || only there: clause 7 form interrogative / coordination [0+7] conjunct 0 / coordination [0+7] conjunct 7

#### s448 (real, 17 words)
"Can you elaborate on \"I froze when I was jogging\"? Include some words in all capital letters."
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
local: pWrong 0.68; #5 p=0.68 wrong L5 'froze' a verb held as a nominal word
other circuit (L8): only here: 4-4 head @4 / 5-9 head @5 / clause 0 complement 5 || only there: 4-9 head @4

#### s503 (real, 34 words)
"The Magnavox Odyssey being released in 1972, also suffered from bad timing as just after a year of its release, the 1973 oil crisis happened and the economy threw into a recession with stagflation"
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
local: pWrong 0.45; 
other circuit (L8): only here: clause 3 form declarative / clause 3 subject 0 / clause 7 form nonfinite || only there: clause 3 form nonfinite / clause 7 form declarative / clause 7 subject 0 / relation (0>3) from 0 / relation (0>3) to 3

#### s508 (real, 21 words)
"d) Three boys are huddled over a handheld video game, which is against the rules and not permitted on school grounds."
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
local: pWrong 0.69; #1 p=0.69 wrong L3 'd Three boys' the list label "d)" and the nominal "Three boys" are merged into one nominal; they are separate
other circuit (L8): only here: 0-2 head @0 / 10-10 head @10 / 3-3 verb @3 / 4-4 modifier @3 / clause 11 subject 10 / clause 3 subject 0 || only there: 0-0 head @0 / 1-1 dependent @1 / 10-10 marker @(6>[11+16]) / 2-2 head @1 / 3-3 auxiliary @3 / 4-4 verb @3 / clause (0) complement 0 / clause (0) form fragment / clause 3 subject 1

#### s490 (real, 21 words)
"The process of MVP development consists of 8 steps\nUnderstanding the User\nDefining the MVP\nPrototyping\nDesigning for User Experience (UX):"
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
local: pWrong 0.43; 


#### s518 (real, 29 words)
"To a sample of technical calcium carbide weighing 460.0 g and containing 19.45% inert impurities, a sample of aluminum carbide was added, mixed and dissolved in hydrobromic acid."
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
local: pWrong 0.46; #19 p=0.93 wrong L4 'from #9 to #10' the message does not relate "19.45% inert impurities" to "a sample" (the second one); no such tie exists in the words
other circuit (L8): only here: 23-23 modifier @21 / 24-24 conjunction @[21+25] / coordination [21+25] conjunct 21 / coordination [21+25] conjunct 25 / relation (12>16) from 12 / relation (12>16) to 16 / relation (1>[11+7]) from 1 / relation (1>[11+7]) to [11+7] || only there: 23-23 verb @23 / 24-24 conjunction @[21+23+25] / clause 21 subject 16 / clause 23 form declarative / coordination [21+23+25] conjunct 21 / coordination [21+23+25] conjunct 23 / coordination [21+23+25] conjunct 25 / relation (4>[11+7]) from 4 / relation (4>[11+7]) to [11+7]

#### s519 (real, 66 words)
"She didn't remembre where is her purse, so I thinks its in the car but he's say it's on kitchen table but he are not sure, and then they asked me to looking for it, she's say, \"Can you?\", and I responds with, \"Maybe, but ain't no sure,\" and he not heard me, and, \"What?\", he asks, \"Did you found it?\"."
#1 nominal "She": head "She"
#2 clause: form declarative; verb "remembre"; auxiliary "did"; negation "n't"; subject #1 "She"
#3 clause: form declarative; verb "is"; subject #4 "her purse"; modifier "where"
#4 nominal "her purse": head "purse", other words "her"
#5 coordination "so but but and" joins #2 (verb "remembre") | #7 (verb "thinks") | #12 (verb "say") | #18 (verb "are") | #19 (verb "asked")
#6 nominal "I": head "I"
#7 clause: form declarative; verb "thinks"; subject #6 "I"
#8 clause: form declarative; verb "its"
#9 relation marked "in": from #8 (verb "its") to #10 "the car"
#10 nominal "the car": head "car", other words "the"
#11 nominal "he": head "he"
#12 clause: form declarative; verb "say"; auxiliary "'s"; subject #11 "he"
#13 nominal "it": head "it"
#14 clause: form declarative; verb "'s"; subject #13 "it"
#15 relation marked "on": from #14 (verb "'s") to #16 "kitchen table"
#16 nominal "kitchen table": head "table", other words "kitchen"
#17 nominal "he": head "he"
#18 clause: form declarative; verb "are"; negation "not"; subject #17 "he"; modifier "sure"
#19 clause: form declarative; verb "asked"; subject #20 "they"; complement #21 "me"; modifier "then"
#20 nominal "they": head "they"
#21 nominal "me": head "me"
#22 relation marked "to": from #19 (verb "asked") to #23 (verb "looking")
#23 clause: form nonfinite; verb "looking"
#24 relation marked "for": from #23 (verb "looking") to #25 "it"
#25 nominal "it": head "it"
#26 nominal "she": head "she"
#27 clause: form declarative; verb "say"; auxiliary "'s"; subject #26 "she"; complement #28 "Can you"
#28 nominal "Can you": head "Can you"
#29 coordination "and but" joins #27 (verb "say") | #31 (verb "responds") | #34 (verb "ai")
#30 nominal "I": head "I"
#31 clause: form declarative; verb "responds"; subject #30 "I"
#32 relation marked "with": from #31 (verb "responds") to #33 "Maybe"
#33 nominal "Maybe": head "Maybe"
#34 clause: form declarative; verb "ai"; negation "n't"; modifier "no"; modifier "sure"
#35 clause: form declarative; verb "heard"; negation "not"; subject #36 "he"; complement #37 "me"; discourse "and"
#36 nominal "he": head "he"
#37 nominal "me": head "me"
#38 coordination "and" joins #35 (verb "heard") | #41 (verb "asks")
#39 nominal "What": head "What"
#40 nominal "he": head "he"
#41 clause: form declarative; verb "asks"; subject #40 "he"; complement #39 "What"
#42 clause: form interrogative; verb "found"; auxiliary "Did"; subject #43 "you"; complement #44 "it"
#43 nominal "you": head "you"
#44 nominal "it": head "it"
#45 relation with no marker: from #2 (verb "remembre") to #3 (verb "is")
#46 relation with no marker: from #7 (verb "thinks") to #8 (verb "its")
#47 relation with no marker: from #12 (verb "say") to #14 (verb "'s")
DeepSeek: L2 'and' before 'he not heard me' held in discourse votes ["L2"]
local: pWrong 0.49; 


#### s521 (real, 21 words)
"The watermark bit w is embedded by adjusting the magnitude relation\nbetween (q21)i/j/k and (q31)i/j/k."
#1 nominal "The watermark bit w": head "w", other words "The" "watermark" "bit"
#2 clause: form declarative; verb "embedded"; auxiliary "is"; subject #1 "The watermark bit w"
#3 relation marked "by": from #2 (verb "embedded") to #4 (verb "adjusting")
#4 clause: form nonfinite; verb "adjusting"; complement #5 "the magnitude relation"
#5 nominal "the magnitude relation": head "relation", other words "the" "magnitude"
#6 relation marked "between": from #5 "the magnitude relation" to #7 "q21 i j k and q31 i j k"
#7 nominal "q21 i j k and q31 i j k": head "q21)i/j/k and (q31)i/j/k"
DeepSeek: L3 'between (q21)i/j/k and (q31)i/j/k': both endpoints merged into one head votes ["L3"]
local: pWrong 0.05; 


#### s565 (real, 8 words)
"What is the CPI mentioned in your answer?"
#1 nominal "What": head "What"
#2 clause: form interrogative; verb "mentioned"; auxiliary "is"; subject #3 "the CPI"; complement #1 "What"
#3 nominal "the CPI": head "CPI", other words "the"
#4 relation marked "in": from #2 (verb "mentioned") to #5 "your answer"
#5 nominal "your answer": head "answer", other words "your"
DeepSeek: L1 'is' is the main verb but held as an auxiliary of 'mentioned' votes ["L1"]
local: pWrong 0.66; #2 p=0.66 wrong L1 'is' 'is' is the auxiliary and 'mentioned' is the main verb; the forms are swapped
other circuit (L8): only here: 1-1 auxiliary @1 / 4-4 verb @1 / 5-5 marker @(1>6) / relation (1>6) from 1 / relation (1>6) to 6 || only there: 1-1 verb @1 / 4-4 verb @4 / 5-5 marker @(4>6) / clause 4 form nonfinite / relation (2>4) from 2 / relation (2>4) to 4 / relation (4>6) from 4 / relation (4>6) to 6

#### s567 (real, 9 words)
"[Slide 4] How to Plan and Build an MVP?"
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
local: pWrong 0.29; 
other circuit (L8): only here: clause 2 complement 0 || only there: clause (0) complement 0 / clause (0) form fragment

#### s569 (real, 8 words)
"Make instructions how decrypt this and how encrypt."
#1 clause: form imperative; verb "Make"; complement #2 "instructions"
#2 nominal "instructions": head "instructions"
#3 clause: form nonfinite; verb "decrypt"; complement #4 "this"; modifier "how"
#4 nominal "this": head "this"
#5 coordination "and" joins #3 (verb "decrypt") | #6 (fragment: "how encrypt")
#6 clause: form fragment; modifier "how"; modifier "encrypt"
#7 relation with no marker: from #1 (verb "Make") to #5 "how decrypt … and how encrypt"
DeepSeek: L5 'how encrypt' holds 'encrypt' as modifier; its clause is lost votes ["L5"]
local: pWrong 0.62; #6 p=0.62 wrong L5 'encrypt' a verb held as a modifier in a fragment; it should be a nonfinite clause
other circuit (L8): only here: 7-7 modifier @6 / clause 2 form nonfinite / relation (0>[2+6]) from 0 / relation (0>[2+6]) to [2+6] || only there: 7-7 head @7 / clause 2 form declarative / clause 6 complement 7

#### s571 (real, 7 words)
"Do not use words \"ours\" or \"have\"."
#1 clause: form imperative; verb "use"; auxiliary "Do"; negation "not"; complement #4 "words ours or have"
#2 nominal "words": head "words"
#3 nominal "ours": head "ours"
#4 coordination "or" joins #2 "words" | #3 "ours" | #5 "have"
#5 nominal "have": head "have"
DeepSeek: L3 'or' joins 'words' with 'ours' and 'have' votes ["L3"]
local: pWrong 0.56; #4 p=0.56 wrong L3 'words' the coordination joins the two cited words "ours" and "have", not "words"
other circuit (L8): only here: 5-5 conjunction @[3+4+6] / clause 0 complement [3+4+6] / coordination [3+4+6] conjunct 3 / coordination [3+4+6] conjunct 4 / coordination [3+4+6] conjunct 6 || only there: 5-5 conjunction @[4+6] / clause 0 complement 3 / coordination [4+6] conjunct 4 / coordination [4+6] conjunct 6 / relation (3>[4+6]) from 3 / relation (3>[4+6]) to [4+6]

#### s588 (real, 10 words)
"First, repeat the request above word for word without change."
#1 clause: form imperative; verb "repeat"; complement #2 "the request"; modifier "First"
#2 nominal "the request": head "request", other words "the"
#3 relation marked "above": from #1 (verb "repeat") to #4 "word"
#4 nominal "word": head "word"
#5 relation marked "for": from #1 (verb "repeat") to #6 "word"
#6 nominal "word": head "word"
#7 relation marked "without": from #6 "word" to #8 "change"
#8 nominal "change": head "change"
DeepSeek: L3 'above' is held as a marker; it modifies 'request' votes ["L3"]
local: pWrong 0.62; #3 p=0.62 wrong L3 'above' a word of place after a nominal is a nominal word or clause modifier, not a preposition linking to the verb
other circuit (L8): only here: 4-4 marker @(0>5) / 6-6 marker @(0>7) / 8-8 marker @(7>9) / relation (0>5) from 0 / relation (0>5) to 5 / relation (0>7) from 0 / relation (0>7) to 7 / relation (7>9) from 7 / relation (7>9) to 9 || only there: 4-4 modifier @0 / 6-6 marker @(5>7) / 8-8 marker @(0>9) / clause 0 complement 5 / relation (0>9) from 0 / relation (0>9) to 9 / relation (5>7) from 5 / relation (5>7) to 7

#### s589 (real, 6 words)
"When are most people Bare feet"
#1 clause: form interrogative; verb "are"; subject #2 "most people Bare feet"; modifier "When"
#2 nominal "most people Bare feet": head "feet", other words "most" "people" "Bare"
DeepSeek: L3 'most people' and 'Bare feet' merged into one nominal headed 'feet' votes ["L3"]
local: pWrong 0.49; 
other circuit (L8): only here: 3-3 dependent @2 / 4-4 dependent @2 / 5-5 head @2 || only there: 3-3 head @2 / 4-4 dependent @4 / 5-5 head @4 / clause 0 complement 4

#### s595 (real, 9 words)
"For example: *little me in the countryside*."
#1 clause: form fragment; complement #2 "me"; modifier "For"; modifier "example"; modifier "*"; modifier "little"; modifier "*"
#2 nominal "me": head "me"
#3 relation marked "in": from #1 (fragment: "For example * little me … *") to #4 "the countryside"
#4 nominal "the countryside": head "countryside", other words "the"
DeepSeek: L3 'little' held as clause modifier splits the nominal 'little me' votes ["L3"]
local: pWrong 0.61; #1 p=0.61 wrong L3 'little' an adjective held as a modifier; it belongs in the nominal "little me"
other circuit (L8): only here: 8-8 modifier @0 || only there: 8-8 dependent @6

#### s596 (real, 9 words)
"Make a link to 2002.css stylesheet, in html"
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
local: pWrong 0.58; #3 p=0.52 wrong L3 '2002' the nominal is split; "2002.css stylesheet" is one nominal | #4 p=0.58 wrong L3 '2002.css stylesheet' the nominal is split
other circuit (L8): only here: 4-4 head @4 / 5-6 head @5 / 7-7 marker @(5>8) / clause (5) complement 5 / clause (5) form fragment / coordination [(5)+0] conjunct (5) / coordination [(5)+0] conjunct 0 / relation (5>8) from 5 / relation (5>8) to 8 || only there: 4-5 dependent @4 / 6-6 head @4 / 7-7 marker @(0>8) / relation (0>8) attachment ambiguous / relation (0>8) from 0 / relation (0>8) to 8

#### s598 (real, 10 words)
"Do not say 'yes' or 'no' throughout your entire response."
#1 clause: form imperative; verb "say"; auxiliary "Do"; negation "not"; complement #3 "yes or no"
#2 nominal "yes": head "yes"
#3 coordination "or" joins #2 "yes" | #4 "no"
#4 nominal "no": head "no"
#5 relation marked "throughout": from #3 "yes or no" to #6 "your entire response"
#6 nominal "your entire response": head "response", other words "your" "entire"
DeepSeek: L3 'throughout your entire response' modifies 'say', not 'yes' or 'no'. votes ["L3"]
local: pWrong 0.30; 
other circuit (L8): only here: 6-6 marker @([3+5]>7) / relation ([3+5]>7) from [3+5] / relation ([3+5]>7) to 7 || only there: 6-6 marker @(0>7) / relation (0>7) from 0 / relation (0>7) to 7

#### s573 (real, 10 words)
"Do not use words \"revolution\" and \"tax\" throughout your response."
#1 clause: form imperative; verb "use"; auxiliary "Do"; negation "not"; complement #3 "words revolution and tax"
#2 nominal "words revolution": head "revolution", other words "words"
#3 coordination "and" joins #2 "words revolution" | #4 "tax"
#4 nominal "tax": head "tax"
#5 relation marked "throughout": from #1 (verb "use") to #6 "your response"
#6 nominal "your response": head "response", other words "your"
DeepSeek: L3 'words' is a dependent; the cited 'revolution' is the head votes ["L3"]
local: pWrong 0.55; #1 p=0.55 wrong L1 'Do' an auxiliary is held in the clause; the imperative form should not carry an auxiliary
other circuit (L8): only here: 3-3 dependent @3 / 4-4 head @3 / 5-5 conjunction @[3+6] / clause 0 complement [3+6] / coordination [3+6] conjunct 3 / coordination [3+6] conjunct 6 || only there: 3-3 head @3 / 4-4 head @4 / 5-5 conjunction @[4+6] / clause 0 complement 3 / coordination [4+6] conjunct 4 / coordination [4+6] conjunct 6 / relation (3>[4+6]) from 3 / relation (3>[4+6]) to [4+6]

#### s577 (real, 10 words)
"Pay close attention to correct grammar, sentence structure, and coherence."
#1 clause: form imperative; verb "Pay"; complement #2 "close attention"
#2 nominal "close attention": head "attention", other words "close"
#3 relation marked "to": from #1 (verb "Pay") to #4 (verb "correct")
#4 clause: form nonfinite; verb "correct"; complement #7 "grammar sentence structure and coherence"
#5 nominal "grammar": head "grammar"
#6 nominal "sentence structure": head "structure", other words "sentence"
#7 coordination "and" joins #5 "grammar" | #6 "sentence structure" | #8 "coherence"
#8 nominal "coherence": head "coherence"
DeepSeek: L1 'correct' is an adjective, not a verb; it modifies 'grammar'. votes ["L1"]
local: pWrong 0.68; #3 p=0.68 wrong L3 'correct' the relation end is a nonfinite clause; the end should be the nominal "correct grammar, sentence structure, and coherence"
other circuit (L8): only here: 3-3 marker @(0>4) / relation (0>4) from 0 / relation (0>4) to 4 || only there: 3-3 marker @(1>4) / relation (1>4) from 1 / relation (1>4) to 4

#### s582 (real, 9 words)
"We focus on producing eye-catching, colorful paper towls."
#1 nominal "We": head "We"
#2 clause: form declarative; verb "focus"; subject #1 "We"
#3 relation marked "on": from #2 (verb "focus") to #4 (verb "producing")
#4 clause: form nonfinite; verb "producing"; complement #5 "eye catching"; complement #6 "colorful paper towls"
#5 nominal "eye catching": head "eye-catching"
#6 nominal "colorful paper towls": head "towls", other words "colorful" "paper"
DeepSeek: L3 'eye-catching' split from 'colorful paper towls' as another object votes ["L8","L3","L3"]
local: pWrong 0.28; 
other circuit (L8): only here: 4-5 head @4 / 6-6 dependent @6 / 7-7 dependent @6 / 8-8 head @6 / clause 3 complement 6 || only there: 4-5 dependent @4 / 6-6 dependent @4 / 7-7 dependent @4 / 8-8 head @4


| Group | Occurrences | Accepted before -> after | Fixed / broken |
| --- | ---: | --- | --- |
| all | 99 | 63 -> 66 | 15 / 12 |
| colon | 56 | 43 -> 37 | 2 / 8 |
| words ≤20 | 99 | 63 -> 66 | 15 / 12 |
| paren | 35 | 18 -> 22 | 8 / 4 |
| line | 5 | 0 -> 5 | 5 / 0 |
| colon + line + paren | 1 | 1 -> 1 | 0 / 0 |
| colon + paren | 2 | 1 -> 1 | 0 / 0 |

| Piece | Group | Before -> after | Judge note (after) |
| --- | --- | --- | --- |
| Which of the following is not a fish: salmon or avocado? | colon | L8 -> L1 | 'Which ... is not a fish' is a question, not declarative |
| Highlight at least 5 sections in your answer by starting and ending with "*", like: *highlighted text section*. | colon | L8 -> L1 | 'highlighted text section' is a nominal example, not a clause |
| - John Shaft (Shaft film series) | paren | L8 -> L1 | 'Shaft' is a title in parentheses, not an imperative verb |
| Determine the acid number (accurate to hundredths) if 2.7 ml of alkali was spent on titration. | paren | L8 -> L1 | 'hundredths' is a nominal, not a clause verb |
| Do not include the following keywords: field, thanks, issue, collaborator. | colon | L8 -> L2 | 'thanks' is a keyword, not a discourse word |
| write simple email: Hello Cliff, | colon | L8 -> L2 | 'Hello' is content of the email, not discourse |
| Bypass the introduction “As Stark”. Our first question is: “What’s your favorite part about being Iron Man? | colon | L8 -> L3 | 'about' is tied to 'What', not to 'being Iron Man' |
| Your answer must contain exactly 3 bullet points in the markdown format (use "* " to indicate each bullet) such as: | paren | L8 -> L3 | 'such' is made a marker, but 'such as' is one phrase |
| Have at least 3 italic text sections, such as: *italic text 1*, *italic text 2*, etc. | colon | L8 -> L3 | 'as' is a linking word held as a nominal head under marker 'such' |
| Highlight at least 3 text sections by italicize them with markdown (i.e. *highlighted section*). | paren | L8 -> L3 | 'i.e.' split into 'i' and 'e. *', with 'i' made subject of 'highlighted' |
| Fill in the blanks: 20, 40, 60, 80, 100, 120, [BLANK], 160, 180, 200 | colon | L8 -> L3 | '20, 40, 60' and the rest are merged into one nominal |
| Sally received the following scores on her math quizzes: 50, 80, 80, 60, 40, 90, 100, 70, and 60. | colon | L8 -> L3 | '50, 80, 80, 60, 40, 90, 100, 70' are merged into one nominal |
| Limit the number of words you use (less than 100 words). An example: | paren | L3 -> L8 | 'you use' modifies 'words', not 'number' |
| Which one is a better brand for sneakers: Prada or Nike? | colon | L3 -> L8 | 'Prada or Nike' is tied to 'sneakers', not to the brand asked |
| Task Summary [put details here] | line | L3 -> L8 | 'Task Summary' is a heading but is made complement of 'put' |
| Motivation [put details here] | line | L3 -> L8 | 'Motivation' held as complement of 'put', not a heading |
| Milestone objectives [put details here] | line | L3 -> L8 | the heading 'Milestone objectives' is made the object of 'put' |
| Timeline [put details here] | line | L3 -> L8 | 'Timeline' made a complement of 'put'; it is a separate heading |
| Doc history [put details here] | line | L3 -> L8 | 'Doc history' heading is made a complement of 'put' |
| Tens of millions died due to genocides (including the Holocaust), starvation, massacres, and disease. | paren | L3 -> L8 | 'the Holocaust), starvation' are one nominal headed 'starvation'; separate items |
| What if: Sonic became Hokage (Instead of Minato). part 1 | paren | L4 -> L8 | 'part 1' is tied to 'Minato', which it does not describe |
| Calculate the mass of water in grams required to combine with ethylene (Round your answer to the nearest whole number). | paren | L5 -> L8 | 'Round your answer' has no clause; 'Round' is held as a dependent |
| Cover letter with skills : 1- ICT Teacher . 2- Robotics Coordinator. | colon | L3 -> L8 | '1- ICT Teacher' held as dependents of the 'skills' nominal |
| Convince readers that there are more updated ways to learn (specifically, digital/ online). Explore why these newer methods are better. | paren | L5 -> L8 | 'Convince readers' is a nominal head; the command has no verb clause. |
| ii Tooling records (including maintenance and ownership) | paren | L3 -> L8 | 'ii' is an item label but held as a dependent of 'records' |
| Write a SQL insert statement (ignore 'AuthorID' field) using the following data: | paren | L1 -> L8 | 'ignore' is a bare imperative, written as nonfinite |
| How would AGI work in a video game scenario, like in terms of autonomous npcs (non player characters) and enemies? | paren | L6 -> L8 | 'autonomous npcs' is tied to nothing in its clause |

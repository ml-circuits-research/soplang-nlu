| Reader | NLU fixed / broken | Normal text fixed / broken (texts) | Non-prose fixed / broken |
| --- | ---: | ---: | ---: |
| abbr | 0 / 0 | 0 / 2 (0 / 2) | 0 / 0 |
| paren | 0 / 0 | 8 / 2 (8 / 2) | 1 / 2 |
| line | 0 / 0 | 4 / 0 (4 / 0) | 1 / 0 |
| paren-line | 0 / 0 | 12 / 2 (12 / 2) | 2 / 2 |
| stack | 0 / 0 | 12 / 4 (12 / 4) | 2 / 2 |

| Part | Set | Text | Before -> after | Judge note on the rejected reading |
| --- | --- | --- | --- | --- |
| abbr | normal | Use markdown to highlight at least one section of your answer, i.e. | L8 -> L3 | 'i.e.' is a linking word, held as a nominal head |
| abbr | normal | Why has the world not yet agreed upon using one set of units (i.e. meters for distances and kilograms for weight) everyw | L8 -> L3 | 'distances and kilograms' coordinated; 'kilograms for weight' is lost |
| paren | normal | Your answer must contain exactly 3 bullet points in the markdown format (use "* " to indicate each bullet) such as: | L3 -> L8 | 'such as' is split, with 'as' held as a nominal head |
| paren | normal | Limit the number of words you use (less than 100 words). An example: | L3 -> L8 | 'An example' is made a complement of 'Limit' across the full stop |
| paren | normal | Solve this step by step, and wrap your entire response (reasoning process and the final answer) with double quotation ma | L8 -> L3 | 'this' is merged with the first 'step' of 'step by step' |
| paren | normal | What if: Sonic became Hokage (Instead of Minato). part 1 | L3 -> L8 | 'part' is made a complement of 'became', which the words deny |
| paren | normal | Events: Goku GT(After Baby Saga), Megaman X(After Megaman X6) | L3 -> L8 | the items 'Goku GT(...)' and 'Megaman X(...)' are merged into one head |
| paren | normal | ii Tooling records (including maintenance and ownership) | L3 -> L8 | 'ii' is an item label but held as a dependent of 'records' |
| paren | normal | Write a SQL insert statement (ignore 'AuthorID' field) using the following data: | L1 -> L8 | 'ignore' is a bare imperative, written as nonfinite |
| paren | normal | Each sentence must identify one element in the work (objects, colors, light, dark, textures, etc.) | L8 -> L3 | 'dark' is made a dependent of 'textures' instead of a list item |
| paren | normal | How would AGI work in a video game scenario, like in terms of autonomous npcs (non player characters) and enemies? | L2 -> L8 | 'like' is held as discourse; its place in the phrase is lost |
| paren | normal | here is the error : TypeError: Failed to convert a NumPy array to a Tensor (Unsupported object type float). | L3 -> L8 | 'a Tensor' and 'Unsupported object type float' merged; head is 'float' |
| paren | nonprose | If a = 10, b = 30, and c = 20, what is the value of (a + b) / c? | L3 -> L8 | 'b = 30' merged into the nominal with 'a = 10' |
| paren | nonprose | active_signal = 'buy' buy_entry_price = mark_price # Record the buy entry price print(f"Buy Entry Price: {buy_entry_pric | L8 -> L3 | 'print' is head of 'the buy entry price'; head should be 'price' |
| line | normal | Task Summary [put details here] | L3 -> L8 | 'Task Summary' is a heading but is made complement of 'put' |
| line | normal | Motivation [put details here] | L3 -> L8 | 'Motivation' held as complement of 'put', not a heading |
| line | normal | Timeline [put details here] | L3 -> L8 | 'Timeline' is a heading, held as a modifier of 'put' |
| line | normal | Doc history [put details here] | L1 -> L8 | 'put details here' written as declarative with the heading as subject |
| line | nonprose | [Movie 2] [Description] | L4 -> L8 | '[Description]' related to 'Movie' though the blocks are separate |

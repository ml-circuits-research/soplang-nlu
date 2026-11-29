# Sol and Astra on the same circuits

300 circuits that gpt-6.2-sol judged in this run (half accepted, half rejected by Sol), judged again by gpt-6.2-astra (effort high, --mode full).

| Sol \ Astra | Astra accepts | Astra rejects |
| --- | ---: | ---: |
| Sol accepted (150) | 143 | 7 |
| Sol rejected (150) | 11 | 139 |

| Measure | Value |
| --- | ---: |
| agreement on the sample (accept / reject) | 94.0% |
| Astra accepts what Sol accepted | 95.3% |
| Astra rejects what Sol rejected | 92.7% |
| agreement weighted to the run's shares (9308 accepted, 9438 rejected by Sol) | 94.0% |
| both reject with the same grade | 134 of 139 |

## Disagreements

- n=1416 (magicbrush) "What if the there is a drawing on the wall?"
  - Sol L3: 'the' in 'the there is a drawing' cannot stand alone as an additional complement of 'is'.
  - Astra L8: (accepted)
- n=3569 (massive) "plan for tomorrow"
  - Sol L8: (accepted)
  - Astra L1: 'plan for tomorrow' opens with the command verb 'plan', which the circuit makes a noun in a fragment.
- n=4002 (massive) "what i am going to do today"
  - Sol L4: 'what i am going to do today' supplies no additional fragment for the circuit to attach the clause to.
  - Astra L8: (accepted)
- n=4810 (massive) "delete the old playlist and create new"
  - Sol L3: 'New' in 'create new' stands for the new playlist, and the modifier key loses that complement.
  - Astra L8: (accepted)
- n=7390 (nvbench) "Show me about the distribution of ACC_Road and School_ID , and group by attribute All_Home in a bar chart, could you list from high to low by the y axis?"
  - Sol L8: (accepted)
  - Astra L3: 'and group by attribute All_Home' coordinates 'group' with 'Show', but the circuit also puts the subsequent question 'could you list' under that conjunction.
- n=8828 (nvbench) "Show the code of the product that is cheapest in each product category and the minimum price with a scatterplot."
  - Sol L3: 'the minimum price' is a second thing to 'Show', but the circuit coordinates it with 'each product category' under 'in'.
  - Astra L8: (accepted)
- n=11103 (presto) "Ask Wells Fargo how much I owe on my loan"
  - Sol L8: (accepted)
  - Astra L3: 'how much I owe' asks for the amount owed, so 'how much' occupies the complement position of 'owe'.
- n=11848 (presto) "Please call my boss, no sister."
  - Sol L8: (accepted)
  - Astra L3: 'my boss, no sister' uses 'no' to introduce a corrected object, but the circuit makes it a determiner of 'sister'.
- n=12615 (smcalflow) "change the presentation time into 11:00 AM to 11:30 AM"
  - Sol L3: '11:00 AM to 11:30 AM' is one range, and the circuit attaches its ending time directly to 'change'.
  - Astra L8: (accepted)
- n=12807 (smcalflow) "Update the meeting I had yesterday at 2 pm to 3pm yesterday."
  - Sol L3: 'to 3pm yesterday' gives the target of 'Update', and the circuit instead starts that relation at '2 pm' and attaches the final 'yesterday' there too.
  - Astra L8: (accepted)
- n=13336 (smcalflow) "Which day is going to be hotter Saturday or Sunday?"
  - Sol L3: 'Saturday or Sunday' supplies the alternatives for 'Which day', but the circuit makes them a complement of 'be'.
  - Astra L8: (accepted)
- n=13468 (smcalflow) "Can you delete the lunch event on February 5 and replace it with a meeting for work?"
  - Sol L1: 'replace it' shares the question frame opened by 'Can you', and the circuit gives 'replace' a separate interrogative form.
  - Astra L8: (accepted)
- n=15474 (banking77) "How can I fix a problem where my virtual card is rejected?"
  - Sol L1: 'my virtual card is rejected' uses 'is' as the passive auxiliary and 'rejected' as the main verb.
  - Astra L8: (accepted)
- n=15904 (massive) "please add an appointment at nine am wednesday at doctor greens office"
  - Sol L3: 'wednesday' supplies a separate day alongside the clock time 'nine am'.
  - Astra L8: (accepted)
- n=16511 (massive) "set alarm of only monday morning six am"
  - Sol L6: 'six am' gives the hour within 'only monday morning', but the circuit leaves that pairing unwritten.
  - Astra L8: (accepted)
- n=16729 (mtop) "give me Action news local highlights today"
  - Sol L8: (accepted)
  - Astra L3: 'Action news local highlights' has 'highlights' as the head of the requested material, which the undivided head obscures.
- n=16745 (mtop) "Play 80s pop music On Pandora."
  - Sol L8: (accepted)
  - Astra L3: '80s pop music' describes music by period and genre, but the circuit puts both descriptions in the head.
- n=17123 (nvbench) "Show different type codes of products and the number of products with each type code in a bar chart, I want to display bar from low to high order."
  - Sol L8: (accepted)
  - Astra L3: 'high order' has 'order' as its head, but the circuit makes it a dependent of 'high'.

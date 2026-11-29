"""Finds the points where a long text may be cut into parts for formalization: points that no wire would cross.
  <spaCy python> -I tests/benchmark/syntax/codex/long-cuts.py <in.jsonl> <out.jsonl> [--model en_core_web_lg]
in:  {"id", "text"} per line.  out: {"id", "words", "cuts": [{"at": <character offset>, "words_before": n}]}.
The candidates come from the reader's own structure, not from punctuation: spaCy's sentences, each with its own root.
A candidate is kept only when
  - no dependency arc spans it (checked on the parse, not assumed from the sentence split), and
  - it is not inside a span that must stay whole: a quotation or a bracket opened before it and closed after it
    (a quoted sentence is the complement of the verb that introduces it, so a cut there would cut a wire).
Punctuation is used only as that evidence of a span, never to make a cut. CPU only; one process.
"""
import json, re, sys

args = sys.argv[1:]
src, dst = args[0], args[1]
model = args[args.index('--model') + 1] if '--model' in args else 'en_core_web_lg'
import spacy  # noqa: E402

nlp = spacy.load(model, exclude=['ner', 'lemmatizer'])
WORD = re.compile(r"[^\W_]+(?:['’][^\W_]+)*")
OPEN, CLOSE = {'(': ')', '[': ']', '“': '”'}, {')': '(', ']': '[', '”': '“'}


def spans_open(text, at):
    """True when a quotation or bracket opened before `at` is still open there (and closed later)."""
    stack, straight = [], False
    for ch in text[:at]:
        if ch in OPEN: stack.append(ch)
        elif ch in CLOSE and stack and stack[-1] == CLOSE[ch]: stack.pop()
        elif ch == '"': straight = not straight
    if straight and '"' in text[at:]: return True
    return any(OPEN[o] in text[at:] for o in stack)


rows = [json.loads(line) for line in open(src, encoding='utf8') if line.strip()]
with open(dst, 'w', encoding='utf8') as out:
    for row, doc in zip(rows, nlp.pipe((r['text'] for r in rows), batch_size=32)):
        text = row['text']
        cuts = []
        for sent in list(doc.sents)[1:]:
            i = sent.start                                   # the cut is before token i
            crossing = any((t.i < i) != (t.head.i < i) for t in doc)
            at = doc[i].idx
            if crossing or spans_open(text, at): continue
            cuts.append({'at': at, 'words_before': len(WORD.findall(text[:at]))})
        out.write(json.dumps({'id': row['id'], 'words': len(WORD.findall(text)), 'cuts': cuts}, ensure_ascii=False) + '\n')

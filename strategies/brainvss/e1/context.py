"""brainVSS E1: the members of an open wire as they stand at a decision. One function for the training records
(prep.py --live) and for the reader (decode.py), so that every gate and every key is trained on the state it reads.

Why (ROOT-CAUSE.md, cause 1): prep.py used to describe a wire by the longest prefix of the rows of the label's FINAL
tree that were already members. A conjunct waits in its holder (at the key its coordination will take) until the
coordination opens and gathers it; in the final tree it belongs to the coordination, so the holder's record did not
show it, while the reader, which builds its context from the live state, does."""


def sub_min(S, h):
    """the first word position of the wire's subtree (10**9: no word yet)"""
    nd = S.node(h); a = min([p for p, _ in nd.words] + [10 ** 9])
    for c in nd.children: a = min(a, sub_min(S, c))
    return a


def live_members(S, h):
    """[(position, 1 for a held wire / 0 for a word, key, the word's position or the held wire's handle)]: the wire's
    own words and the wires it holds now, in the order of the text (a word before a wire that starts at the same place)"""
    nd = S.node(h)
    out = [(p, 0, k, p) for p, k in nd.words] + [(sub_min(S, c), 1, S.nodes[c].key, c) for c in nd.children]
    out.sort(key=lambda x: (x[0], x[1]))
    return out

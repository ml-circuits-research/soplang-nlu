"""brainVSS E7: S*(circuit), the fixed target star of a circuit, compiled exactly as B0 compiles a message
(strategies/brainvss/b0/b0.py, wire_stars and the text star of a one-message text without blocks); no learned part.
  word term of wire X:   R_key (x) T_word (x) Z^(p - a_X) (x) f(w_p)
  child / pointer term:  R_key (x) T_type(Y) (x) Z^(a_Y - a_X) (x) c(Y);   ambiguity: R_att (x) V_amb
  c(X) = rho(phase(C_X));  message star S* = rho(phase(sum_top R_top (x) T_type(Y) (x) Z^(a_Y) (x) c(Y)))
The tree is e7/tree.mjs's (B0's export format). One addition: a pointer back to a wire whose star is being compiled
(a cycle through pointers, on which B0's recursion fails) is left out."""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from stars import Space, TYPES


def T_of(S, t):
    v = S.T.get(t)
    if v is None: v = S.T.get(t.split('.')[0]) if t.split('.')[0] in S.T else S.T['clause.fragment' if t.startswith('clause') else t]
    return v


def compile_tree(S, tree):
    """-> (message star (D,) complex64, wire stars list); B0's wire_stars with the words of the tree"""
    W = tree['wires']; st = [None] * len(W)
    words = tree['words']; busy = set()

    def star(i, guard=0):
        if st[i] is not None: return st[i]
        if guard > 60: raise RecursionError
        busy.add(i)
        w = W[i]; a = w['a']; C = np.zeros(S.D, np.complex64)
        for p, k in w['w']: C = C + S.R[k] * S.TW * S.Z(p - a) * S.f(words[p])
        for k, c in w['c'] + w['p']:
            if c in busy: continue          # a pointer back to a wire being compiled (a cycle B0 cannot compile): left out
            C = C + S.R[k] * T_of(S, W[c]['t']) * S.Z(W[c]['a'] - a) * star(c, guard + 1)
        busy.discard(i)
        if w['amb']: C = C + S.R['att'] * S.amb
        st[i] = S.condense(C)
        return st[i]
    for i in range(len(W)): star(i)
    C = np.zeros(S.D, np.complex64)
    for t in tree['top']: C = C + S.R['top'] * T_of(S, W[t]['t']) * S.Z(W[t]['a']) * st[t]
    return S.condense(C), st


def cos(x, y):
    """sim of two unit-modulus stars: Re<x, y> / D"""
    return float(np.real(np.vdot(y, x))) / len(x)

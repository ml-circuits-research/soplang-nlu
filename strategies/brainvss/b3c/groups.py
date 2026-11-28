"""brainVSS B3c: the critic's groups (positives and negatives) of every message, compiled into stars.

  python groups.py <messages.jsonl> <out dir> [--shard i --shards k] [--limit N]

Per message (export.mjs: accepted circuits `acc`, label first, and rejected circuits `rej`, as holding trees):
  pos       every wire, at every depth, of every accepted circuit (its group: own words and child groups; pointers are
            not members). A group's identity is its word set: one group per word set per message (the first met).
  A         the word sets of all accepted wires of the message.
  rejected  every wire of a rejected circuit whose word set is not in A
  add       one word added at the left or right end of an accepted wire (as an own word)
  remove    one word removed at the left or right end (from the wire, or from the child that holds it)
            per accepted wire, the four variants are tried in a random order; the first whose word set is not in A is
            kept (kind add or remove)
  merge     two neighbouring children of one wire (or two neighbouring top wires) made one group: own words and
            children pooled; every pair, kept if not in A
  split     one accepted wire of two or more words cut in two at a random point between two of its words that no
            child straddles; both halves kept if not in A
  random    (added for the grouping search, which scores every span) two random contiguous spans per message whose
            word set is not in A; their children are the largest label wires inside the span, the rest own words
Negatives are deduplicated by word set, in the order above. Depth = the depth (top wire = 1) of the wire a group comes
from (merge: the merged siblings'; random: 0). Held-out messages (fresh f) use the same procedure.

Files per shard (prefix out/shard<i>.): g.npy, c.npy (VSA group and context stars), bg.npy, bc.npy (control), as uint8
angles (N x 1024); size.npy (N x 8, float16); meta.npy (N x 6, int32: message index, kind, depth, heldout, area, n words).
"""
import argparse, json, os, sys, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from stars3c import Stars, Message, q8, NSIZE, D

KINDS = ['pos', 'rejected', 'add', 'remove', 'merge', 'split', 'random']


def tree_nodes(tree):
    """[(node, depth)] for every wire of a holding tree; node = (own positions, child nodes ordered by origin)"""
    W = tree['wires']; memo = {}
    def node(i):
        if i in memo: return memo[i]
        w = W[i]
        kids = sorted([k for k in (node(c) for _, c in w['c']) if yld(k)], key=lambda nd: min_pos(nd))   # a wire with no word below it is no group
        nd = (tuple(sorted(p for p, _ in w['w'])), tuple(kids)); memo[i] = nd
        return nd
    depth = {}
    def walk(i, d):
        depth[i] = d
        for _, c in W[i]['c']: walk(c, d + 1)
    for t in tree['top']: walk(t, 1)
    return [(node(i), depth.get(i, 0)) for i in range(len(W))], [node(t) for t in tree['top'] if yld(node(t))]


def min_pos(nd):
    own, kids = nd
    return min(list(own) + [min_pos(k) for k in kids] + [10 ** 9])


def yld(nd):
    own, kids = nd
    s = set(own)
    for k in kids: s |= yld(k)
    return s


def remove(nd, p):
    """nd without position p (None if empty)"""
    own, kids = nd
    if p in own:
        own = tuple(x for x in own if x != p)
    else:
        nk = []
        for k in kids:
            if p in yld(k):
                k = remove(k, p)
                if k is None: continue
            nk.append(k)
        kids = tuple(nk)
    if not own and not kids: return None
    if not own and len(kids) == 1: return kids[0]        # a group of one child is that child
    return (own, kids)


def split(nd, cut):
    """the two halves of nd: positions < cut and >= cut; None if a child straddles the cut"""
    own, kids = nd
    L = (tuple(p for p in own if p < cut), [k for k in kids if max(yld(k)) < cut])
    R = (tuple(p for p in own if p >= cut), [k for k in kids if min(yld(k)) >= cut])
    if len(L[1]) + len(R[1]) != len(kids): return None
    out = []
    for o, k in (L, R):
        if not o and len(k) == 1: out.append(k[0])
        elif o or k: out.append((o, tuple(k)))
        else: return None
    return out


def message_groups(m, rng):
    n = len(m['words'])
    pos, negs, A = [], [], set()
    label_nodes = None
    for ti, tree in enumerate(m['acc']):
        nodes, tops = tree_nodes(tree)
        if ti == 0: label_nodes = (nodes, tops)
        for nd, d in nodes:
            Y = frozenset(yld(nd))
            if not Y: continue
            if Y not in A: A.add(Y); pos.append((nd, 'pos', d))
    seen = set(A)
    def neg(nd, kind, d):
        if nd is None: return False
        Y = frozenset(yld(nd))
        if not Y or Y in seen: return False
        seen.add(Y); negs.append((nd, kind, d)); return True
    for tree in m['rej']:
        for nd, d in tree_nodes(tree)[0]: neg(nd, 'rejected', d)
    acc_nodes = []
    for tree in m['acc']:
        nodes, tops = tree_nodes(tree); acc_nodes.append((nodes, tops))
    for nodes, tops in acc_nodes:
        for nd, d in nodes:
            Y = yld(nd)
            if not Y: continue
            a, e = min(Y), max(Y); own, kids = nd
            var = []
            if a > 0 and (a - 1) not in Y: var.append(('add', (tuple(sorted(own + (a - 1,))), kids)))
            if e < n - 1 and (e + 1) not in Y: var.append(('add', (tuple(sorted(own + (e + 1,))), kids)))
            if len(Y) >= 2: var += [('remove', remove(nd, a)), ('remove', remove(nd, e))]
            for j in rng.permutation(len(var)):
                if neg(var[j][1], var[j][0], d): break
    for nodes, tops in acc_nodes:
        sibs = [(tops, 1)] + [(nd[1], d + 1) for nd, d in nodes if len(nd[1]) >= 2]
        for kids, d in sibs:
            ks = sorted(kids, key=min_pos)
            for x, y in zip(ks, ks[1:]):
                neg((tuple(sorted(x[0] + y[0])), tuple(sorted(x[1] + y[1], key=min_pos))), 'merge', d)
    for nodes, tops in acc_nodes:
        for nd, d in nodes:
            Y = sorted(yld(nd))
            if len(Y) < 2: continue
            cuts = [c for c in Y[1:] if split(nd, c) is not None]
            if not cuts: continue
            for half in split(nd, cuts[rng.integers(len(cuts))]): neg(half, 'split', d)
    if n >= 2 and label_nodes:
        lab = sorted([(nd, yld(nd)) for nd, _ in label_nodes[0] if yld(nd)], key=lambda x: -len(x[1]))
        for _ in range(2):
            for _try in range(6):
                i, j = sorted(rng.integers(0, n, 2))
                span = set(range(i, j + 1))
                if frozenset(span) in seen: continue
                kids, covered = [], set()
                for nd, Y in lab:            # largest first: the largest label wires inside the span
                    if Y <= span and not (Y & covered): kids.append(nd); covered |= Y
                own = tuple(sorted(span - covered)); kids = tuple(sorted(kids, key=min_pos))
                nd = kids[0] if (not own and len(kids) == 1) else (own, kids)
                if neg(nd, 'random', 0): break
    return pos + negs


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('messages'); ap.add_argument('out')
    ap.add_argument('--shard', type=int, default=0); ap.add_argument('--shards', type=int, default=1)
    ap.add_argument('--limit', type=int, default=0)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    st = Stars(D)
    cap = 1 << 20; N = 0
    arr = {k: np.zeros((cap, D), np.uint8) for k in ('g', 'c', 'bg', 'bc')}
    size = np.zeros((cap, NSIZE), np.float16); meta = np.zeros((cap, 6), np.int32)
    t0 = time.time(); counts = {}
    with open(a.messages) as fh:
        for mi, line in enumerate(fh):
            if a.limit and mi >= a.limit: break
            if mi % a.shards != a.shard: continue
            m = json.loads(line)
            rng = np.random.default_rng([20261128, mi])
            M = Message(st, m['words'], m['gaps'])
            for nd, kind, d in message_groups(m, rng):
                Y = yld(nd)
                if N == cap:
                    cap *= 2
                    for k in arr: arr[k] = np.resize(arr[k], (cap, D))
                    size = np.resize(size, (cap, NSIZE)); meta = np.resize(meta, (cap, 6))
                arr['g'][N] = q8(M.star(nd)); arr['c'][N] = q8(M.context(Y))
                bg, bc = M.bow(Y); arr['bg'][N] = q8(bg); arr['bc'][N] = q8(bc)
                size[N] = M.sizes(nd, Y)
                meta[N] = (mi, KINDS.index(kind), d, int(m['heldout']), int(m['area'] == 'general'), M.n)
                key = ('fresh-f ' if m['heldout'] else 'train ') + kind
                counts[key] = counts.get(key, 0) + 1
                N += 1
            if mi % 20000 == 0: print(mi, N, round(time.time() - t0), flush=True)
    pre = os.path.join(a.out, 'shard%d.' % a.shard)
    for k in arr: np.save(pre + k + '.npy', arr[k][:N])
    np.save(pre + 'size.npy', size[:N]); np.save(pre + 'meta.npy', meta[:N])
    json.dump({'groups': N, 'seconds': round(time.time() - t0), 'counts': dict(sorted(counts.items()))}, open(pre + 'count.json', 'w'), indent=1)
    print(json.dumps({'groups': N, 'seconds': round(time.time() - t0), 'counts': dict(sorted(counts.items()))}, indent=1))


if __name__ == '__main__':
    main()

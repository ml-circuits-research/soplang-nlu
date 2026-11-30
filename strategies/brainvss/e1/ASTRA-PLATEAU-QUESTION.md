# Question to Codex Astra: why has the brainVSS reader stopped improving?

This page is the self-contained prompt given to Codex Astra on 2026-11-30 (Codex cannot read files here, so the story,
the numbers and the code excerpts are all inline). The answer is [ASTRA-PLATEAU.md](ASTRA-PLATEAU.md). Kind: Reference
(a review request).

---

You are an independent senior reviewer of a machine-learning experiment. Please read everything below and answer the
five questions at the end. Be concrete: name the line of code, the loss term or the schedule detail you mean, and say
how confident you are. Disagree with us where you think we are wrong. Say what you would *not* do.

## 1. What the system is

**brainVSS E1** is a syntax reader built on VSA (phase vectors of dimension D = 1024; binding = element-wise product of
unit complex numbers; bundling = sum then phase-normalise; cleanup = soft attention against learned or fixed stars). It
reads a message word by word with an explicit **stack of open wires** and writes a **circuit** (a DAG of wires of four
types: clause, nominal, relation, coordination, each with keyed slots such as head, dependent, subject, verb, to,
conjunct...). At each word the reader:

1. asks the **close gate** of the wire on top ("close it before this word, or stay"); after a close it asks again for the
   next wire (one close per decision, so a word that closes k wires takes k+1 decisions);
2. asks the **open gate** (none / nominal / relation / clause / coordination / reopen) — up to 3 opens before a word;
3. **places** the word at a key of the wire on top (the route book: five "drawings" — opener, pair, path, backward,
   beacon — vote on an address that is cleaned up against the key stars);
4. plus smaller decisions: gather (which closed stars a coordination takes), claim (a held-aside star), point/reopen
   (rVSS's moves to attach to an earlier wire), close atoms (clause form, relation ambiguity).

Every decision is scored by one function, `core()`, from a context record. The design follows the owner's book
"Meaning as a Path": a route book that votes on a key, cleanup, a beacon (which keys of the wire are still empty), stars
condensed from constellations, gates for open/close, stars held aside. The reader must stay in that spirit (VSA stars,
route book, gates), but changes are allowed when the data supports them.

**Word kinds.** Each word's kind is a soft cleanup of a window (±3 words) of fixed random word stars, punctuation stars
and station-HMM posteriors over 64 learned kind stars, plus a second level of 64. The gates see a word only through its
kind (no word identity enters the gates directly). The top kind gets about 0.11-0.16 of the probability (rVSS's kinds
are as soft: 0.14).

**The gates** (close, open, gather, reopen, point) = sum of:
- G1: a 256-slot key-value memory over the bound pair code `type(X) * kind(opener) * perm(kind(incoming)) * Zs(distance)`;
- G2: the same with the previous member of X instead of the opener;
- gl: a linear map of the word kind posteriors, X's type, the incoming star's type, the beacon state (empty keys of X),
  held-aside count, rank, distances;
- G3: a memory over a "stack summary" star (top wire, holder, next ancestor, each as role-bound stars bound to a depth
  star, bundled) bound with the incoming kind; G4, G5: memories over the next word's and the word after's kind;
- gs: a linear map (zero init) of 56 "vote features": the route book is run 8 times with the incoming word tried in the
  top wire and in its holder, as a word or as the opener of a nominal / relation / clause; the features are the best
  key's log-probability, its margin, and each drawing's best match;
- (experimental, off unless flagged) star_gates: the wire's own kind-track star read linearly.

All of the kinds, the route book and the gates are learned jointly, with one Adam optimizer at one learning rate.

**The comparison reader, rVSS**: a VSA reader with the same stack executor, a learned move classifier (one softmax over
45 moves), reading a bundle of view terms linearly. Held-out rVSS (8 epochs, Adam with two parameter groups: phase
tables lr 0.02, scalars lr 0.005, one OneCycle schedule over the whole run, pct_start 0.05) groups 73.5% of the fresh
held-out sample right; spaCy 77.7 / 87.6% exact (webmeet / general).

**Measures.** *Exact*: the circuit equals the label's. *Grouping*: the multiset of the wires' word sets equals the
label's. *Every move right* (teacher-forced proxy): on the dev split, every decision of a message taken on the label's
own state is right; it tracked free exact before (42.0% vs 40.9%). *Close errors inside the text, first / later*: the
close decisions at a word before the last word, the first one at a word / a later one at the same word (missed = label
closes, gate stays; premature = label stays, gate closes). *Key errors*: wrong word placements (PLACE records).
**dev** = 2,443 messages of the training set's held-out split; **fresh f** = 2,581 messages of a fresh sample (final
measures only). Labels come from one distillation (LLM judge + spaCy), about 244k training messages.

## 2. The history (everything every agent found)

### 2.1 Before the current stage

| Run (dev, greedy: exact / grouping / label coordinations found exactly) | Result |
| --- | --- |
| e1c-s1 (gates see the holder, lookahead and votes; 5 epochs on old records v3) | 42.45 / 51.74 / 40.4 |
| e1c-cont-s1 (+1 epoch on old records, control) | 44.29 / 53.01 |
| e1c-gm1024-s1 (pair memories 1,024 slots instead of 256) | 44.0 / 52.89 — capacity of the slots is not the limit |
| e1l-s1 (records v4: contexts from the live state, a train/read mismatch fixed; +1 epoch) | 46.09 / 55.46 / 56.1 |
| e1l-k3 (+1 epoch on v4) | 47.48 / 57.31 / 57.5 |
| e1rp-k3 (records v5: reopen/point + the message level described like a wire) | 46.3 / 55.83 / 65.3 |
| e1one-k3 (close/open/place also in one softmax) | 46.7 / 56.65 / 58.0 |
| head re-keyed when a nominal closes (decode only, dev500) | grouping 56.4 vs 57.8 (3 fixed, 10 broken) |
| coordination drawing (a seventh memory comparing candidate conjuncts) | no change |
| E1c "rank 2": a local softmax over structural alternatives instead of per-gate losses | worse (dev 22.3% / 35.3% vs 42.5%) |
| **e1l-k4** (+1 epoch on v4; the start of the current stage) | **48.30 / 58.33 / 58.5**; fresh f grouping 66.0% (held-out rVSS 73.5%) |

More epochs on the old records gave +39 and +17 "every move right" per epoch (diminishing).

**Root-cause analysis (four independent agents, on E1c, fresh f).** The gap to rVSS is grouping (when wires open and
close), not types or keys. The number of closes at a word is wrong first in 672 messages vs rVSS's 407. In 797 of
1,002 first divergences the top wire is a nominal. E1c's close errors are 1.6-1.8x rVSS's at every depth and every
number of closes; stopping a run of closes is the weak point (after one close, staying so that a coordination can open:
fixed later by v4). **Oracle**: with every gate decision given right, grouping 85.3% (base 61.4%; rVSS 73.5%); with
word keys also right, 88.4%. Closes alone +10.7 points, opens alone +7.5.

Probes on E1c's close gate (teacher forcing): the gate itself is wrong on 2.39% of close decisions; a plain 2-layer
network on the same inputs 2.99%; with rVSS's view parts added 2.95%; with rVSS's kinds 2.86 / 2.70%. Perfect word
kinds (gold-key one-hots of the incoming word, the opener and the previous member) remove at most 44 of 824 close
errors. Errors sit where the pair-memory attention is diffuse: close error 0.69% when both G1 and G2 attend sharply,
6.64% when both are diffuse; 724 of 829 close errors where at least one is diffuse. Removing every vote feature adds 61
close and 103 open errors (so the votes help). The cosine loss's gradient on the gates is aligned with their
cross-entropy (cos +0.42 to +0.94). An earlier wrong word key can bar a needed close (a nominal closes only with a
head): 78-80 cases, but relaxing that constraint at decoding changes 0 of 2,443 decodes. Label noise on boundaries is
small: minority boundary outcome within a 4-word pattern 2.41% (judge), 3.13% (spaCy); multi-sentence messages kept as
one top wire: 22% of judged labels.

### 2.2 What was done since the root-cause analysis

1. **Every train/read mismatch fixed: records v6** (`prep.py --live --rp --mwire --parity2`) and a standing parity test
   that hands every training record's state to the reader's own code and its real loop forced to the label.
   - On 1,000 fresh-f messages, before the fix (v5): 3,731 context fields, 549 decision scores (> 0.05, largest 6.1)
     and 40,884 legal-option sets differed between training and reading. After (v6): 0 / 0 (largest 0.001) / 0; the
     reader's loop forced to the label matches 145,667 records with 0 differences. (On 1,000 training messages before:
     5,464 / 1,199 / 57,949.)
   - Mismatches fixed included: close legality (5,272 close records where the reader never asks the gate; 4,618
     alternative-close records on states the reader never asks), end-of-message control (1,110 end-of-message open
     softmaxes over other options than the reader's), the gather key mask, a future leak in closed stars' kinds
     (differences up to 0.44 on ~400 records per field), 29,884 open softmaxes over other options than the reader's,
     float16 vs float32 station posteriors (gate scores up to 0.19 apart).
   - The move set was completed (reopen, point, an open after the last word, the message level as a wire). Labels the
     reader's rules can replay: dev 87.6% (no reopen/point) -> 96.5% (v5) -> 98.9% (v6); fresh f 92.4 / 98.5 / 99.4%.
   - v6 also asks the close gate where v4 forced the answer: closes after the last word (where a coordination could
     still open) — 5,813 such close records on dev.
2. **Validity rules** (one rule set for records and reader): no invalid circuit can be emitted (dev300: invalid 9 -> 0,
   exact 49.33 -> 49.67%, 1 fixed / 0 broken).
3. **Training made 1.41x faster**, exactly (same numbers up to float rounding).
4. **Results on records v6, continuing e1l-k4** (each row is a separate run of `train.py --epochs 1` (or 470 steps) with
   `--lr 0.005 --bs 128 --seed 1`, initialised from the previous model's weights; the Adam state is not carried over and
   the OneCycle schedule restarts each run; 1,871 steps per epoch). Dev = 2,443 messages, teacher forced:

| Run | Every move right | Close errors inside the text, first / later (missed+premature) | Key errors (PLACE, of 29,379) | Child-key errors (CHILD, of 19,680) | Close atoms wrong (FORM, of 9,681) |
| --- | ---: | --- | ---: | ---: | ---: |
| e1l-k4 on its own v4 records | 1,167 | 517 / 291 (first: 237 missed + 280 premature) | 438 | n/a | n/a |
| step zero on v6 (e1l-k4, no training) | 263 | 505 / 299 (+2,719 missed after the last word) | 438 | 493 | 465 |
| quarter epoch (e2-base, 470 steps) | 1,175 | 533 / 326 | 476 | 190 | 463 |
| e2-k5 (+1 epoch) | 1,207 | 529 / 304 (first: 226 missed + 303 premature; later 120 + 184) | 497 | 174 | 453 |
| e2-k6 (+2 epochs) | 1,151 | 536 / 291 (first: 234 + 302; later 119 + 172) | 540 | 197 | 473 |

   The closes after the last word were learned at once (2,719 errors -> 3 in 470 steps). Dev total loss 3.786 at step
   zero (close 0.501, reopen 1.344, point choice 1.483, every other part < 0.11) -> 0.779 after the quarter epoch.
   Denominators on dev: first close at a word 6,049 closes / 8,706 stays; a later close at the same word 5,665 closes /
   4,890 stays.

   **Free greedy decode of the full dev at e2-k6**: exact 47.69%, grouping 57.35%, label coordinations found 70.8%.
   The old model e1l-k4 on full dev: 48.30% / 58.33% / 58.5%. Reference on fresh f: e1l-k4 grouping 66.0%, held-out
   rVSS 73.5%.

   **Training-batch statistics logged every 50 steps** (means over the 38 log lines of each run, first half / second
   half of the epoch; the batch accuracies include the easy closes after the last word):

| Run | key loss | close loss | open loss | cos loss | PLACE acc | CLOSE acc | OPEN acc |
| --- | --- | --- | --- | --- | --- | --- | --- |
| e1l-k4 (records v4) | 0.0433 / 0.0424 | 0.0570 / 0.0586 | 0.0353 / 0.0334 | 0.0343 / 0.0322 | 0.9849 / 0.9848 | 0.9791 / 0.9785 | 0.9904 / 0.9903 |
| e2-k5 (v6) | 0.0527 / 0.0506 | 0.0695 / 0.0740 | 0.0390 / 0.0365 | 0.0491 / 0.0467 | 0.9835 / 0.9835 | 0.9744 / 0.9733 | 0.9884 / 0.9885 |
| e2-k6 (v6) | 0.0495 / 0.0542 | 0.0680 / 0.0764 | 0.0335 / 0.0358 | 0.0457 / 0.0463 | 0.9834 / 0.9829 | 0.9739 / 0.9711 | 0.9902 / 0.9891 |

   For comparison the dev (teacher-forced) accuracies at the end of e2-k5: PLACE 0.9831, CLOSE 0.9732, OPEN 0.9900;
   e2-k6: 0.9816, 0.9734, 0.9899. Last logged batch of e2-k6: key 0.0687 close 0.0615 open 0.0344 gather 0.0438
   reopen 0.1227 point 0.0004 pointc 0.0000 form 0.1318 cos 0.0439 (gather, reopen, pointc fluctuate between 0.00 and
   0.25 from batch to batch: few records per batch).

5. **Screens of a quarter epoch (470 steps) from e2-k5** (each its own OneCycle cycle):

| Screen | Every move right | Close errors in text, first / later | Key errors |
| --- | ---: | --- | ---: |
| base (lr 0.005) | 1,198 | 522 / 310 | 488 |
| gates also read wire stars through a zero-start complex linear read (`--starread-lin`); the read's weight norm grew to 22.9, so it trained | 1,198 | 521 / 311 | 486 |
| peak learning rate 0.001 instead of 0.005 | 1,209 | 542 / 310 | 494 |

6. **Earlier** (on older records): larger pair memories (1,024 slots), one softmax over moves, head re-keyed at close,
   coordination drawing: all neutral or worse at equal budget. A prototype version of the wire-star read (`--starread
   4`) stayed silent (part weights started at 0; with random prototypes neither got a useful gradient).
7. **Oracle**: with every gate decision right, grouping is 85%; with word keys also right, 88%. **The close decisions
   inside the text stay at about 830 errors on dev whatever is done** (v4: 808; v6 runs and screens: 827-852).
8. **Running now**: the same architecture trained from scratch on records v6 (2 epochs at lr 0.01, then one epoch per
   stage). The whole lineage so far was fine-tuned from a model trained 5 epochs on records whose contexts and legal
   options differed from reading (v3 for the first epochs, then v4).

### 2.3 Known execution caveats (our own list)

- One seed per variant; screens differ by a few tens of messages; we have no seed-to-seed spread for these numbers.
- Budgets: E1's stack parts have about 5-6 epochs in all vs rVSS's 8, and with a schedule restart at every epoch.
- Every-move-right and close counts come from `train.py`'s own evaluation and from a separate script; they differ by
  a few messages (e2-k5: 1,207 vs 1,200).
- The dev split is inside the held-out rVSS's training data (rVSS is compared on fresh f only).

## 3. The code (excerpts, unchanged apart from omitted branches)

### 3.1 model.py: the gate memory, the kinds, core(), route(), the stack summary and stack_gates()

```python
# polar(x) = exp(i x); Mem (B1) = the same key-value memory with phase values, output phase-normalised
class GateMem(nn.Module):
    """a key-value memory over pair codes whose values are gate numbers (attention over M learned key stars)"""
    def __init__(self, D, M, nout):
        super().__init__(); self.Q = nn.Parameter(torch.rand(M, D) * 6.283); self.V = nn.Parameter(torch.zeros(M, nout))
        self.beta = nn.Parameter(torch.tensor(20.0)); self.D = D; self.fast = False
    def forward(self, q):
        if self.fast: a = torch.softmax(self.beta * re_mm(q, polar(self.Q)) / math.sqrt(self.D), -1)        # --fast-real
        else: a = torch.softmax(self.beta * (q @ polar(self.Q).conj().T).real / math.sqrt(self.D), -1)
        return a @ self.V
    ...
    # in __init__: self.G1, self.G2 = GateMem(D, 256, NG), GateMem(D, 256, NG); self.gl = nn.Linear(..., NG)
    # --stack: self.G3, self.G4, self.G5 = GateMem(D, M, NG) x3; self.gs = nn.Linear(8 * 7, NG) zero-initialised
    # TYP = [nominal, relation, coordination, clause, word]; XT = [nominal, relation, coordination, clause, M(essage)]
    # NG = 14 gate outputs with --rp: close, open x5 (none, nominal, relation, clause, coordination), gather, reopen, reopen choice, point x4, point choice

    def kinds(self, wid, left, right, post, gb, ga):
        """kinds of a run of messages' tokens (left/right: tokens to the message's start/end)"""
        hv = self._mix(post, self.Hs)
        n = len(wid); ar = torch.arange(n, device=wid.device)
        x = self.lamg[0] * self.G[gb][:, self.rho[2]] + self.lamg[1] * self.G[ga][:, self.rho[4]]
        for j, d in enumerate(range(-3, 4)):
            ok = ((left >= -d) if d < 0 else (right >= d) if d > 0 else torch.ones_like(left, dtype=torch.bool))[:, None]
            idx = (ar + d).clamp(0, n - 1)
            x = x + self.lam[j] * self.W[wid[idx]][:, self.rho[j]] * ok + self.lamh[j] * hv[idx][:, self.rho[j]] * ok
        x = x / x.abs().clamp_min(1e-6)
        Kc = polar(self.K)
        pi = torch.softmax(self.beta_k * self._re(x, Kc) / self.D, -1)
        kap = self._mix(pi, Kc)
        x2 = 0
        for j, d in enumerate(range(-3, 4)):
            ok = ((left >= -d) if d < 0 else (right >= d) if d > 0 else torch.ones_like(left, dtype=torch.bool))[:, None]
            idx = (ar + d).clamp(0, n - 1)
            x2 = x2 + self.lam2[j] * kap[idx][:, self.rho[j]] * ok
        x2 = x2 / x2.abs().clamp_min(1e-6)
        K2c = polar(self.K2)
        pi2 = torch.softmax(self.beta_k2 * self._re(x2, K2c) / self.D, -1)
        return kap + self.g2 * self._mix(pi2, K2c), pi

    def core(self, c):
        """c: dict of per-record tensors (see resolve() and decode.py):
        ks (N,D) incoming star kind; pis (N,C), piYs (N,CK) its word / constellation kind posterior; st (N) star type;
        xt (N) X type (4 = message); ko (N,D) X's opener kind; kprev, Rprev (N,D) previous member's kind and key star;
        dpos, dprev (N); pathpre (N,D) th_T + steps of X's members so far; empty (N,NK); claimed (N); picur (N,C) the
        current word's kind; nheld, rank (N); allowed (N,NK)
        -> key logits (N,NK), addr (N,D), gate outputs (N,NG)"""
        D = self.D
        logits, addr, Dr, g, q1, q2, tX, qs = self.route(c)
        oh_x = nn.functional.one_hot(c['xt'], 5).float(); oh_s = nn.functional.one_hot(c['st'], 5).float()
        gin = torch.cat([c['pis'], c['piYs'], c['picur'], oh_x, oh_s, c['empty'].float(), nn.functional.one_hot(c['nheld'].clamp(0, 3), 4).float(),
                         nn.functional.one_hot(c['rank'].clamp(0, 7), 8).float(), (c['dpos'].float().clamp(-12, 12) / 12)[:, None],
                         (c['dprev'].float().clamp(-12, 12) / 12)[:, None]], 1)
        gates = self.G1(q1) + self.G2(q2) + self.gl(gin)
        if self.pairlin: gates = gates + self.pl(torch.cat([q1.real, q1.imag, q2.real, q2.imag], 1))
        if self.stack and 'gate' in c: gates = gates + self.stack_gates(c, tX, qs)
        if self.coord and 'coordrec' in c: gates = gates + self.coord_gates(c)
        return logits, addr, gates, Dr, g

    def route(self, c):
        """B1's route book on the contexts c -> key logits, addr, the drawings, the vote weights, the two pair codes"""
        D = self.D
        tX = self.TX[c['xt']]
        qs = c['ks'][:, self.qperm]
        q1 = tX * c['ko'] * qs * self.Zs(c['dpos'])
        q2 = tX * c['kprev'] * qs * self.Zs(c['dprev'])
        Dr = [self._mem(self.A, q1), self._mem(self.B, q2) * c['Rprev']]
        step = c['pis'] @ self.thP + c['piYs'] @ self.thPC
        Dr.append(polar(c['pathpre'] + step))
        back = torch.zeros_like(q1); cl = torch.nonzero(c['claimed'] > 0)[:, 0]
        if len(cl): back = back.index_copy(0, cl, self._mem(self.Lm, q1[cl]))
        Dr.append(back)
        att = torch.softmax(self.beta_b * self._re(tX * self.Zs(c['dpos']), self._pol('QB')) / math.sqrt(D), -1)
        wk = self.b[c['xt']] + att @ self.VB
        bv = self._mix(c['empty'].float() * wk, self.R)
        Dr.append(bv if self.beacon_raw else bv / bv.abs().clamp_min(1e-6))
        Dr = torch.stack(Dr, 1)
        oh_x = nn.functional.one_hot(c['xt'], 5).float(); oh_s = nn.functional.one_hot(c['st'], 5).float()
        g = torch.softmax(self.g(torch.cat([c['pis'], c['piYs'], oh_x, oh_s], 1)), -1)
        addr = (g.to(torch.complex64)[:, :, None] * Dr).sum(1)
        addr = addr / addr.abs().clamp_min(1e-6)
        sim = self._re(addr, self.R) / math.sqrt(D)
        logits = (self.beta * sim).masked_fill(~c['allowed'], -1e9)
        return logits, addr, Dr, g, q1, q2, tX, qs

    def summary(self, xt, ko, last, child, empty, j):
        """a wire's state as one star: role stars bound to its type, opener kind, last member, last condensed child (bound
        to its key) and beacon (its empty keys), normalised, bound to the depth star j; zero when there is no wire"""
        bv = self._mix(empty.float(), self.R)
        bv = torch.where(empty.any(1)[:, None], bv / bv.abs().clamp_min(1e-6), torch.zeros_like(bv))
        s = self.ROLE[0] * self.TX6[xt] + self.ROLE[1] * ko + self.ROLE[2] * last + self.ROLE[3] * child + self.ROLE[4] * bv
        s = s / s.abs().clamp_min(1e-6) * self.DEPTH[j]
        return s * (xt != XNONE)[:, None]
    ...
    def stack_gates(self, c, tX, qs):
        D = self.D; gi = torch.nonzero(c['gate'])[:, 0]
        out = torch.zeros(len(c['xt']), self.ng, device=qs.device)
        if not len(gi): return out
        sel = lambda d: {k: v[gi] for k, v in d.items() if torch.is_tensor(v) and v.dim() >= 1 and len(v) == len(c['xt'])}
        cc = sel(c)
        SX = self.summary(cc['xt'], cc['ko'], cc['kprev'], cc['child_X'], cc['empty'], 0)
        SH = self.summary(cc['xt_H'], cc['ko_H'], cc['kprev_H'], cc['child_H'], cc['empty_H'], 1)
        SA = self.summary(cc['xt_A'], cc['ko_A'], cc['last_A'], cc['child_A'], cc['empty_A'], 2)
        qst = SX + SH + SA; qst = qst / qst.abs().clamp_min(1e-6)
        q = qs[gi]; t = tX[gi]
        g = self.G3(qst * q) + self.G4(t * q * cc['kn1'][:, self.rho[5]]) + self.G5(t * q * cc['kn2'][:, self.rho[6]])
        # the route book's votes for the incoming word in the top and in the holder, as a word or as an opener of a type
        kap_s = cc['ks'] * self.T[4].conj()
        feats = []
        Rc = self.R.conj().T / math.sqrt(D)
        for dest in (() if self.fast_votes else ('X', 'H')):
            sfx = '' if dest == 'X' else '_H'
            xt = cc['xt' + sfx]; ok = xt != XNONE; xtc = torch.where(ok, xt, torch.full_like(xt, 4))
            base = dict(ko=cc['ko' + sfx], kprev=cc['kprev' + sfx], Rprev=cc['Rprev' + sfx], dpos=cc['dpos' + sfx], dprev=cc['dprev' + sfx],
                        pathpre=cc['pathpre' + sfx], empty=cc['empty' + sfx] & ok[:, None], pis=cc['pis'], piYs=torch.zeros_like(cc['piYs']),
                        claimed=torch.zeros_like(cc['claimed']), xt=xtc)
            for tau in (4, 0, 1, 3):
                al = (self.dom[xtc] & (self.wkey[None] if tau == 4 else self.comp[tau][None])) & ok[:, None]
                d = dict(base, ks=self.T[tau] * kap_s, st=torch.full_like(xtc, tau), allowed=al)
                lg, _, Dr, _, _, _, _, _ = self.route(d)
                valid = al.any(1)
                lsm = torch.log_softmax(lg, -1); top = lsm.topk(2, -1).values
                best = top[:, 0]; marg = (top[:, 0] - top[:, 1]).clamp(max=10)
                ds = ((Dr @ Rc).real.masked_fill(~al[:, None, :], -10)).max(-1).values.clamp(min=-1)
                f = torch.cat([best[:, None] / 5, marg[:, None] / 5, ds], 1) * valid[:, None]
                feats.append(f)
        if self.fast_votes: feats = self.votes(cc, kap_s)
        g = g + self.gs(torch.cat(feats, 1))
        if self.starread: g = g + self.star_gates(cc, t, q)
        return out.index_copy(0, gi, g)
```

### 3.2 train.py: forward (soft receivers, cosine), the losses, the optimiser and schedule

```python
def forward(model, b, want_cos=True):
    kap, pi = model.kinds(b['wid'], b['left'], b['right'], b['post'], b['gb'], b['ga'])
    piY = model.child_kinds(b, kap)
    c = model.resolve(b, kap, pi, piY)
    logits, addr, gates, Dr, g = model.core(c)
    rec = b['rec']; kind = rec[:, C_KIND]
    out = dict(kap=kap, pi=pi, piY=piY, c=c, logits=logits, addr=addr, gates=gates)
    ol = gates[:, 1:6].masked_fill(~open_mask(b), -1e9)
    if model.rp:        # --rp: the open gate's sixth option, reopen (not after the last word)
        isend = b['right'][rec_cur(b)] == 0
        ol = torch.cat([ol, gates[:, G_REOPEN:G_REOPEN + 1].masked_fill(isend[:, None], -1e9)], 1)
        out['point'] = torch.cat([torch.zeros_like(gates[:, :1]), gates[:, G_POINT:G_POINT + 4]], 1)
    if rec.shape[1] > C_OMASK:      # records v6 (prep.py --parity2): the reader's legal open options, a bit each (context.open_legal)
        raw = torch.cat([gates[:, 1:6], gates[:, G_REOPEN:G_REOPEN + 1]], 1) if model.rp else gates[:, 1:6]
        bits = rec[:, C_OMASK]; lg = ((bits[:, None] >> torch.arange(raw.shape[1], device=rec.device)[None]) & 1).bool()
        ol = torch.where((bits > 0)[:, None], raw.masked_fill(~lg, -1e9), ol)
    out['open'] = ol
    fr = torch.nonzero(kind == K['FORM'])[:, 0]
    X = rec[fr, C_X].clamp_min(0); op = rec[fr, C_OPEN]
    X = torch.where(rec[fr, C_SWIRE] >= 0, rec[fr, C_SWIRE], X)      # records v6: the wire's kind as it stands at this close (prep.py kindwire)
    out['form_idx'] = fr
    out['form'] = model.form(piY[X], pi[rec[fr, C_CUR]], pi[op.clamp_min(0)] * (op >= 0)[:, None], c['empty'][fr], rec[fr, C_XT], rec[fr, C_RANK].long())
    # soft receivers: log-probability of each term's gate path
    cl = gates[:, 0]
    fo, frec = b['f_out'], b['f_rec']
    isclose = (kind[frec] == K['CLOSE']) | (kind[frec] == K['ALTCLOSE'])
    lp_close = torch.where(fo == 1, nn.functional.logsigmoid(cl[frec]), nn.functional.logsigmoid(-cl[frec]))
    lp_open = torch.log_softmax(ol[frec], -1).gather(1, fo.clamp(0, 4)[:, None])[:, 0]
    lpf = torch.where(isclose, lp_close, lp_open)
    tlw = torch.zeros(len(b['term_rec']), device=cl.device).index_add(0, b['f_term'], lpf)
    out['term_w'] = tlw.exp()
    if want_cos:
        cstar, Cs = compile_star(model, b)
        NW = len(b['wt'])
        wrec = torch.zeros(len(rec), device=cl.device)
        gold = ((kind == K['CHILD']) | (kind == K['CLAIM']) | (kind == K['CONJ'])) & (rec[:, C_ROW] >= 0)
        wrec = wrec + gold.float()
        wrec = wrec.index_put((b['term_rec'],), out['term_w'], accumulate=True)
        sel = torch.nonzero((wrec > 0) & (rec[:, C_X] >= 0))[:, 0]
        Xs = rec[sel, C_X]; sw = rec[sel, C_SWIRE]; isw = sw < 0
        star = torch.where(isw[:, None], model.W[b['wid'][rec[sel, C_STOK].clamp_min(0)]], cstar[sw.clamp_min(0)])
        Ty = torch.where(isw[:, None], model.T[4].expand(len(sel), -1), model.TF[b['wtf'][sw.clamp_min(0)]])
        E = Ty * model.Z(rec[sel, C_PS] - b['wa'][Xs]) * star
        Ct = torch.zeros(NW, model.D, dtype=torch.complex64, device=cl.device).index_add(0, Xs, wrec[sel].to(torch.complex64)[:, None] * addr[sel] * E)
        Ct = Ct + b['wamb'][:, None] * model.AMB
        cos = (Ct * Cs.conj()).sum(1).real / (Ct.abs().pow(2).sum(1).sqrt() * Cs.abs().pow(2).sum(1).sqrt()).clamp_min(1e-6)
        out['cos'] = cos
    return out

def losses(out, b, no_gate_loss=False, joint=False, norm=False, one=False):
    rec = b['rec']; kind = rec[:, C_KIND]; lab = rec[:, C_LAB]; w = b['rweight']
    def wmean(v, m):
        m = m.float() * w; return (v * m).sum() / m.sum().clamp_min(1e-6)
    L = {}
    km = torch.zeros_like(lab, dtype=torch.bool)
    for kk in KEYREC: km |= kind == kk
    km &= lab >= 0
    L['key'] = wmean(nn.functional.cross_entropy(out['logits'], lab.clamp(0, NK - 1), reduction='none'), km)
    cm = kind == K['CLOSE']
    om = kind == K['OPEN']
    gm = kind == K['GATHER']
    if joint:
        L['joint'], covered = joint_loss(out, b, norm=norm)
        cm = cm & ~covered; om = om & ~covered          # the gate decisions no word's softmax covers (after the last word)
    if not no_gate_loss:
        L['close'] = wmean(nn.functional.binary_cross_entropy_with_logits(out['gates'][:, 0], lab.float().clamp(0, 1), reduction='none'), cm)
        L['open'] = wmean(nn.functional.cross_entropy(out['open'], lab.clamp(0, out['open'].shape[1] - 1), reduction='none'), om)
    else:   # the type of what opens, given that something opens
        tl = out['open'][:, 1:]
        L['open type'] = wmean(nn.functional.cross_entropy(tl, (lab - 1).clamp(0, 3), reduction='none'), om & (lab > 0))
    L['gather'] = wmean(nn.functional.binary_cross_entropy_with_logits(out['gates'][:, 6], lab.float().clamp(0, 1), reduction='none'), gm)
    if one:             # --one-softmax, beside the per-gate cross-entropies
        ri, lg, tg = one_logits(out, b); ww = w[ri]
        L['one'] = (nn.functional.cross_entropy(lg, tg, reduction='none') * ww).sum() / ww.sum().clamp_min(1e-6)
    if 'point' in out:      # --rp
        L['reopen'] = wmean(nn.functional.binary_cross_entropy_with_logits(out['gates'][:, G_RCHOICE], lab.float().clamp(0, 1), reduction='none'), kind == K['REOPEN'])
        L['point'] = wmean(nn.functional.cross_entropy(out['point'], lab.clamp(0, 4), reduction='none'), kind == K['POINT'])
        L['pointc'] = wmean(nn.functional.binary_cross_entropy_with_logits(out['gates'][:, G_PCHOICE], lab.float().clamp(0, 1), reduction='none'), kind == K['POINTC'])
    fr = out['form_idx']
    if len(fr):
        fw = w[fr]; L['form'] = (nn.functional.cross_entropy(out['form'], lab[fr].clamp_min(0), reduction='none') * fw).sum() / fw.sum()
    if 'cos' in out:
        ww = b['wweight']; L['cos'] = ((1 - out['cos']) * ww).sum() / ww.sum()
    return L
    ...
# main(): every run is one invocation; --init loads the previous weights only (no optimizer state)
    opt = torch.optim.Adam(model.parameters(), lr=a.lr)
    order = trainset.copy()
    if a.limit: order = np.random.permutation(trainset)[:a.limit]
    steps_total = int(math.ceil(len(order) / a.bs) * a.epochs)
    if a.max_steps: steps_total = min(steps_total, a.max_steps)
    if a.eval_only: steps_total = 0
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=a.lr, total_steps=steps_total, pct_start=min(0.3, max(0.05, 3 / steps_total))) if steps_total else None
    step = 0; t1 = time.time(); log = []
    while step < steps_total:
        np.random.shuffle(order)
        for s in range(0, len(order), a.bs):
            if step >= steps_total: break
            b = TR.batch(order[s:s + a.bs], dev)
            out = forward(model, b)
            L = losses(out, b, a.no_gate_loss, a.joint, a.joint_norm, a.one_softmax)
            loss = sum(L.values())
            opt.zero_grad(); loss.backward(); opt.step(); sched.step()
            step += 1
```

### 3.3 context.py: when the close gate is asked (one rule for the records and the reader)

```python
def can_close(S, h):
    """the schema's declared close conditions (not learned): a nominal closes with a head, a relation with a to, a
    coordination with two conjuncts of one type, any other wire when it holds something"""
    nd = S.node(h)
    if nd.t == 'nominal': return any(k == 'head' for _, k in nd.words)
    if nd.t == 'relation': return any(S.nodes[c].key == 'to' for c in nd.children)
    if nd.t == 'coordination':
        cj = [S.nodes[c].t for c in nd.children if S.nodes[c].key == 'conjunct']
        return len(cj) >= 2 and len(set(cj)) == 1
    return bool(nd.words or nd.children)


def closable(S):
    """the wire on top can be closed at all: not the message level, nothing held aside, not empty"""
    E = S.top()
    return E.h != 'M' and not E.held and bool(S.node(E.h).words or S.node(E.h).children)


def gather_cands(S):
    """the closed stars a coordination opened on top may gather: the top's closed children (not a coordination's own
    conjuncts) and the stars held aside at the top, newest first"""
    E = S.top(); X = S.node(E.h)
    c = [x for x in X.children if S.nodes[x].status == 'closed' and not (X.t == 'coordination' and S.nodes[x].key == 'conjunct')] + list(E.held)
    c.sort(key=lambda x: -sub_min(S, x))
    return c


def close_gate(S, nopen, parity2=False):
    """how the reader treats the close of the wire on top: 'gate' (the close gate is asked), 'forced' (it closes without
    a gate), None (it cannot close). Inside the text: the gate when the wire is closable and can_close. After the last
    word: forced; with parity2 the gate is asked when a coordination could still open there (the oracle's unmarked
    coordination at the end, inside a still-open clause)"""
    if not closable(S): return None
    h = S.top().h
    if not close_ok(S, h): return None
    # parity2: a single-valued key may hold several stars during reading (conjuncts waiting for their coordination, which
    # may open later or after a reopen of the wire: the late oracle's convention); the reader's old rule refused the
    # second star instead, which made 57 dev labels unreadable. After the last word a wire with such a key must let a
    # coordination gather them before it closes, when one can open there
    if S.p < S.n: return 'gate' if can_close(S, h) else None
    if parity2 and nopen < 3 and gather_cands(S):
        if dup_single(S, h): return None          # a coordination must gather them first
        if can_close(S, h): return 'gate'
    return 'forced'

```

### 3.4 decode.py step_word(): the close phase (greedy = beam 1, branching within 3 nats inside a word)

```python
            if phase == 'C':
                # context.close_gate: the same rule as the training records (inside the text: the gate when closable and
                # can_close; after the last word forced, or with --parity2 the gate when a coordination could still open)
                cg = close_gate(S, H.nopen, self.parity2)
                if cg == 'forced': todo += [(G, 'C') for G in self.do_close(H, branch=False)]; continue
                if at_end and cg is None:
                    # --end-open (ROOT-CAUSE.md, cause 2): the message level may still open a coordination over its closed
                    # wires (the open gate is asked there, as in the training records); else the message ends here
                    if not end_asks_open(S, H.nopen, getattr(self, 'end_open', False)): H.done = True; out.append(H); continue
                    todo.append((H, 'O')); continue
                if self.one and cg == 'gate':
                    todo.append((H, 'J')); continue          # --one-softmax: close competes with place and the opens
                if cg == 'gate':
                    lp, gates = self.run([self.ctx(H, h, ('w', min(S.p, n)), 'PLACE')])
                    # stable log-sigmoids, as train.py (REVIEW-PACK item 12: log1p(exp(g)) overflows for a large g)
                    g = float(gates[0, 0]); lc, ls = float(torch.nn.functional.logsigmoid(torch.tensor(g))), float(torch.nn.functional.logsigmoid(torch.tensor(-g)))
                    J = self.joint
                    if lc > ls - branch_lim:
                        G = H.clone()
                        if J: G.raw += lc if self.jnorm else g
                        else: G.logp += lc
                        todo += [(K, 'C') for K in self.do_close(G, branch=True)]
                    if ls > lc - branch_lim:
                        G = H.clone()
                        if not J: G.logp += ls
                        elif self.jnorm: G.raw += ls
            ...
```

## 4. The questions

1. Given all of this, what is the most likely reason the close/open decisions inside the text do not improve (about
   830 close errors on dev whatever is done, while the oracle says perfect gates would give 85% grouping)? Be specific
   about the model code (gates = two key-value memories over bound pair codes + a linear part + stack summaries + vote
   features, kinds learned jointly, a multi-part loss including a cosine term) and about the training (OneCycle
   restarted at every epoch with a fresh Adam, equal loss weights, one learning rate for phase tables and scalars, the
   kinds' softness).
2. Is there an error of execution or of reasoning in what we did: the comparisons, the proxies ("every move right",
   close-error counts), the stop decisions?
3. What is the single most informative next experiment, and what would each of its outcomes mean? Is training the same
   architecture from scratch on v6 (running now) the right control?
4. Why do key errors (PLACE) rise as the model trains on v6 (438 -> 476 -> 497 -> 540) while the loss falls?
5. One or two design changes you would make to the gates, within the spirit of the book (VSA stars, route book,
   gates), with the reasoning and the cheapest test that would show whether they help.

Please answer in English, in plain words, under the five numbered headings, then a short list "what we should not do".

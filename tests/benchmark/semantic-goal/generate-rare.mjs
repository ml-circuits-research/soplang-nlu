// Synthetic candidates for the RARE semantic-goal types whose mined candidates run out (owner 2026-12-08): the local
// Qwen writes a short dialogue (2-6 turns) between a user and an assistant, with a random setting, persona, register and
// topic, ending with a user turn that expresses the target type in one of the wanted WAYS. That last turn is the
// candidate (input); the earlier turns are its context, the assistant's replies included (prefix "response:").
// write-rare.mjs mixes these candidates with the mined ones; they then go through exactly the same path: the yes/no
// pre-check, Qwen writes every goal of the turn, the checks, one rewrite, the Qwen wire judge, storage.
// Stored rows: webmeet-dataset semantic-goal/train/synthetic-qwen/ (written_by qwen-gen+qwen-write, column `generator`
// with the target type, way, seed and draws). Training only: never eval/. Since 2026-12-08 the call asks pworker's
// virtual model sg-writer; when another engine than qwen answers, generator.model names it and generator.engine holds it
// (written_by then <engine>-gen+...; the folder stays synthetic-qwen).
// Local Qwen only, through pworker (SOP_LLM_URL); no DeepSeek, no Codex.
// The lists are generic (settings, personas, registers); the cue examples of the WAYS are function-word phrases and
// common verbs only, shown as examples that the dialogue must NOT copy word for word.
import {createHash} from 'node:crypto'
import {QWEN, isQwen, mergeEngines} from '../llm-engine.mjs'

export const SOURCE = 'synthetic-qwen'
export const GEN_WRITER = 'qwen-gen'   // the local Qwen's name; another engine: writerOf(engine, 'gen') (generator.engine)

// The ways of expression per type: what the user does, and example phrasings (never to be copied verbatim).
export const WAYS = {
  declaration: [
    {way: 'settles a choice among options the assistant offered, and the saying itself makes the choice', cues: ["I'll go with", "I'll take"]},
    {way: 'a formal performative that carries the act out by being said', cues: ['I hereby', 'I officially']},
    {way: 'joins or signs up for something that was proposed', cues: ['count me in', "I'm in"]},
    {way: 'accepts or declines an offer or terms by saying so', cues: ['I accept', 'I decline']},
    {way: 'cancels, withdraws or quits something by saying so', cues: ['I cancel', 'I withdraw', 'I quit']},
    {way: 'names, appoints or approves something by saying so', cues: ['I name', 'I approve', 'let it be']},
  ],
  preference: [
    {way: 'says what they would rather have, a soft wish that can be broken if nothing fits', cues: ["I'd rather", 'I would rather']},
    {way: 'states a liking that ranks the options', cues: ['I prefer', 'I like … better']},
    {way: 'ranks one option over another', cues: ['… over …', '… rather than …', '… instead of …']},
    {way: 'states a dislike that should be avoided if possible', cues: ["I can't stand", "I'm not a fan of", 'I hate']},
    {way: 'says what would be ideal, without making it a must', cues: ['ideally', 'if possible', 'preferably']},
  ],
  intention: [
    {way: 'states their own plan for later', cues: ["I'm planning to", 'my plan is to']},
    {way: 'states what they are going to do', cues: ["I'm going to", 'I intend to']},
    {way: 'a future plan told with the present progressive and a time', cues: ["I'm … next week", "I'm … tomorrow"]},
    {way: 'a plan still being weighed but meant', cues: ["I'm thinking of", 'I want to … soon, so']},
    {way: 'a decided plan, stated as a fact about their future', cues: ["I've decided to", "I'll be … in"]},
  ],
  disagreement: [
    {way: 'rejects a claim the assistant made', cues: ["that's not right", "that isn't true"]},
    {way: 'says they do not share the view just given', cues: ["I don't think so", 'I disagree']},
    {way: 'rejects an option the assistant proposed', cues: ['not that one', 'no, not …']},
    {way: 'rejects a suggestion as unworkable for them', cues: ["that won't work", "that doesn't work for me"]},
    {way: 'rejects how the assistant understood them', cues: ["that's not what I", 'no, I never said']},
  ],
  topic: [
    {way: 'adds one more matter at the end', cues: ['one more thing', 'also, before I forget']},
    {way: 'switches openly to another subject', cues: ['changing the subject', 'on another note']},
    {way: 'opens a side subject in passing', cues: ['by the way', 'oh and']},
    {way: 'returns to an earlier subject', cues: ['anyway, back to', 'going back to']},
    {way: 'closes the current subject and moves on', cues: ["that's settled, now", "let's move on to"]},
  ],
}

export const SETTINGS = ['planning a trip', 'choosing something to buy', 'fixing a problem in some code', 'writing an email',
  'cooking a meal', 'studying for an exam', 'organising a meeting', 'a repair at home', 'a training routine', 'a monthly budget',
  'booking a table or a room', 'a support request about a service', 'learning a language', 'a garden', 'a gift for someone',
  'moving to a new place', 'a team project at work', 'choosing a course', 'renting a flat', 'a job application',
  'a problem with a car or bike', 'a party', 'editing a document', 'setting up a device', 'writing a story', 'a club or volunteer event',
  'an appointment', 'caring for a pet', 'a school assignment', 'a subscription or account', 'a presentation', 'a weekend plan']
export const PERSONAS = ['a student', 'a retired teacher', 'a small-business owner', 'a nurse working night shifts', 'a software developer',
  'a parent of two', 'a freelance designer', 'a teenager', 'a project manager', 'a farmer', 'a musician', 'a shop assistant',
  'a researcher', 'a truck driver', 'an accountant', 'a new employee', 'a grandparent', 'a sports coach', 'a cook', 'a translator',
  'someone new to the country', 'an office worker', 'a writer', 'a mechanic']
export const REGISTERS = ['casual', 'formal and polite', 'terse, very few words', 'rambling, with side remarks', 'non-native English, simple grammar',
  'a few typos and missing capitals', 'impatient', 'enthusiastic', 'hesitant, with hedges', 'lowercase chat style', 'friendly and chatty',
  'businesslike']
// how many turns the dialogue has; the last is always the user's target turn
export const LENGTHS = [2, 3, 3, 4, 4, 5, 6]

/** A small deterministic generator from a seed string (mulberry32 over the first 32 bits of its SHA-256). */
export function rng(seed) {
  let a = parseInt(createHash('sha256').update(seed).digest('hex').slice(0, 8), 16)
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const pick = (r, list) => list[Math.floor(r() * list.length)]

/** The random draws of one dialogue. */
export function draw(type, seed) {
  const r = rng(seed), w = pick(r, WAYS[type])
  return {type, way: w.way, cues: w.cues, seed, setting: pick(r, SETTINGS), persona: pick(r, PERSONAS), register: pick(r, REGISTERS),
    turns: pick(r, LENGTHS), otherAct: r() < 0.5}
}

export const genPrompt = d => {
  const roles = Array.from({length: d.turns}, (_, i) => (d.turns - 1 - i) % 2 === 0 ? 'user' : 'assistant')
  return `Write a short, realistic chat between a user and an AI assistant.
- Setting: ${d.setting}. The user is ${d.persona}. The user's style: ${d.register}. Invent the concrete details (names, things, numbers) yourself.
- Exactly ${d.turns} turns, in this order: ${roles.join(', ')}.
- The LAST user turn must clearly contain this act: ${d.type} — the user ${d.way}. Phrasings of this kind are for example ${d.cues.map(c => `"${c}"`).join(', ')}, but do NOT copy them: say it in this user's own words and style.${d.otherAct ? '\n- The last user turn also says one other short thing (a question, a request, a reason or a fact), as people do.' : ''}
- The earlier turns lead up to the last one naturally. Assistant turns are short (1-3 sentences). User turns are 1-40 words.
Answer with one JSON object only, nothing else: {"turns": [{"role": "user" or "assistant", "text": "..."}, ...]}
`
}

/** The candidate row of a dialogue answer, or null when it is malformed. */
export function rowOf(d, answer, engine = QWEN) {
  const m = /\{[\s\S]*\}/u.exec(answer ?? '')
  if (!m) return null
  let v; try { v = JSON.parse(m[0]) } catch { return null }
  const turns = (v.turns ?? []).filter(t => t && typeof t.text === 'string' && t.text.trim())
  if (turns.length < 2 || turns.at(-1).role !== 'user') return null
  for (let i = 1; i < turns.length; i++) if (turns[i].role === turns[i - 1].role) return null
  const input = turns.at(-1).text.trim(), words = input.split(/\s+/u).length
  if (words > 80) return null
  const context = turns.slice(0, -1).map(t => (t.role === 'assistant' ? 'response: ' : '') + t.text.trim().replace(/\n\s*\n/gu, '\n')).join('\n\n')
  const source_id = 'qwen-gen-' + createHash('sha256').update(d.seed).digest('hex').slice(0, 16)
  return {source: SOURCE, source_id, context, input, words, type: d.type, synthetic: true,
    generator: {model: isQwen(engine) ? 'qwen4-35b-a3b (local)' : `${engine} (pworker)`, ...(isQwen(engine) ? {} : {engine: mergeEngines(engine)}), date: '2026-12-08', type: d.type, way: d.way, seed: d.seed, setting: d.setting, persona: d.persona, register: d.register, turns: turns.length}}
}

// ---- near duplicates: word 3-gram shingles (Jaccard >= 0.6) or, for short turns, the word set (Jaccard >= 0.8)
const normWords = t => t.toLowerCase().replace(/[’‘]/gu, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').split(/\s+/u).filter(Boolean)
const jaccard = (a, b) => { if (!a.size || !b.size) return 0; let n = 0; for (const x of a) if (b.has(x)) n++; return n / (a.size + b.size - n) }
const shape = t => { const w = normWords(t); return {set: new Set(w), grams: new Set(w.slice(0, Math.max(0, w.length - 2)).map((x, i) => `${x} ${w[i + 1]} ${w[i + 2]}`)), n: w.length} }
export function dedupper(existing = []) {
  const seen = existing.map(shape)
  return text => {
    const s = shape(text)
    for (const o of seen) if (jaccard(s.set, o.set) >= 0.8 || (s.grams.size && o.grams.size && jaccard(s.grams, o.grams) >= 0.6)) return false
    seen.push(s)
    return true
  }
}

/**
 * Generated candidates: quota {type: n}. qwen: the caller's Qwen (pworker). fresh(text) -> false for a near duplicate.
 * Over-asks once for what was malformed or duplicate. -> [row]
 */
export async function generate(quota, {qwen, call = null, batch, jobs = 8, fresh, pool}) {
  const out = [], stats = {asked: 0, malformed: 0, duplicates: 0}
  for (let round = 0; round < 3; round++) {
    const want = Object.entries(quota).flatMap(([t, n]) => Array.from({length: Math.max(0, n - out.filter(r => r.type === t).length)}, () => t))
    if (!want.length) break
    const drafts = want.map((t, k) => draw(t, `gen\0${batch}\0${round}\0${t}\0${k}`))
    stats.asked += drafts.length
    const got = []
    // call (fix-rejected.mjs llm): {content, engine}; a bare qwen(prompt) gives the text only (the engine is then qwen)
    const ask = async d => call ? await call(genPrompt(d), {maxTokens: 900, kind: 'goal-write'}) : {content: await qwen(genPrompt(d), 900, 'goal-write'), engine: QWEN}
    await pool(drafts, jobs, async d => { const a = await ask(d), row = rowOf(d, a?.content, a?.engine ?? QWEN); if (!row) stats.malformed++; else got.push(row) })
    for (const row of got.sort((a, b) => a.source_id < b.source_id ? -1 : 1)) {
      if (!fresh(row.input)) { stats.duplicates++; continue }
      out.push(row)
    }
  }
  return {rows: out, stats}
}

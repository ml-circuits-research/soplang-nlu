// The schema of schemas and the generic circuit checker (lib/schema.mjs, docs/reference/namespaces.md).
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync, spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {checkCircuit, checkSchema, loadSchema} from '../lib/schema.mjs'
import {validateSyntax} from '../lib/syntax.mjs'
import {checkForm} from '../lib/semantic-goal.mjs'

const read = name => readFileSync(new URL(`../schemas/${name}/schema.sop`, import.meta.url), 'utf8')
const codes = findings => findings.map(f => f.code)

test('every schema of the package passes the schema of schemas, the core schema included', () => {
  for (const name of ['core', 'syntax', 'semantic-goal', 'nlu']) assert.deepEqual(checkSchema(read(name)), [], name)
})

test('checkSchema reports names, ids, namespaces, kinds and declarations that break the rules', () => {
  const bad = [
    '@x core.module name=x exports=a exports=zz',
    '@x.a core.type of=x.a',
    '@x.a.k core.slot of=x.a key=k kind=ref',
    '@y.b core.type of=y.b',
    '@x.a.Q core.slot of=x.q key=Q type=x.a',
    '@x.a.m core.slot of=x.a key=m kind=word',
  ].join('\n')
  const found = codes(checkSchema(bad))
  for (const code of ['unknown-value', 'ref-without-type', 'bad-name', 'unknown-of', 'wrong-id', 'type-without-ref', 'no-kind', 'unknown-export'])
    assert.ok(found.includes(code), code)
  assert.deepEqual(codes(checkSchema('@a core.type of=a.b')), ['module-count'])
})

test('a type gets the keys of the types it extends, and only exported types are wire types', () => {
  const schema = loadSchema(read('semantic-goal'))
  assert.equal(schema.module.name, 'semantic-goal')
  assert.ok(schema.types['semantic-goal.query'].order.includes('concept'))
  assert.equal(schema.types['semantic-goal.wire'].exported, false)
  assert.deepEqual(codes(checkCircuit('@w semantic-goal.wire concept="x"', schema)), ['unknown-type'])
  assert.deepEqual(codes(checkCircuit('@q semantic-goal.query concept="x" theme=$t\n@t semantic-goal.info concept="y"', schema)), [])
})

test('checkCircuit reports types, keys, value kinds, references and namespaces', () => {
  const schema = loadSchema(read('syntax'))
  const sop = [
    '@c syntax.clause form=order verb=Move complement=$c subject=$x modifier="a" modifier="b" form=imperative',
    '@n other.nominal head="it"',
    '@m syntax.nominal dependent="the"',
    '@m syntax.nominal head="x" colour="red"',
  ].join('\n')
  assert.deepEqual(codes(checkCircuit(sop, schema)), ['duplicate-id', 'unknown-value', 'wrong-value-kind', 'refers-to-itself',
    'missing-wire', 'repeated-key', 'wrong-namespace', 'missing-key', 'unknown-key'])
  assert.deepEqual(codes(checkCircuit('not a wire', schema)), ['not-a-circuit'])
  assert.deepEqual(codes(checkCircuit('', schema)), ['empty-circuit'])
})

test('validateSyntax and checkForm keep their codes on top of the generic checker', () => {
  // a value of the wrong kind is expected-quoted-words, or missing-wire on a reference key; a reference to its own
  // wire of a type the key does not take is wrong-wire-type; another namespace is unknown-type
  const syntax = validateSyntax('Move it', '@c syntax.clause form=imperative verb=Move complement=$c subject="it"\n@n x.nominal head="it"')
  assert.deepEqual(codes(syntax.findings).slice(0, 4), ['expected-quoted-words', 'wrong-wire-type', 'missing-wire', 'unknown-type'])
  const goal = checkForm('@g semantic-goal.query concept="two words" before="x" quantity=many theme=$z')
  assert.deepEqual(codes(goal), ['several-words', 'linking-word-key', 'unknown-value', 'missing-wire'])
})

test('the command line checks a schema and circuit files', () => {
  const bin = fileURLToPath(new URL('../bin/soplang-nlu', import.meta.url))
  assert.match(execFileSync(process.execPath, [bin, 'check', '--schema', 'semantic-goal'], {encoding: 'utf8'}), /schema sound/u)
  const bad = spawnSync(process.execPath, [bin, 'check', '--schema', 'syntax', fileURLToPath(new URL('../schemas/nlu/schema.sop', import.meta.url))], {encoding: 'utf8'})
  assert.equal(bad.status, 1)
  assert.match(bad.stdout, /wrong-namespace/u)
  assert.equal(spawnSync(process.execPath, [bin, 'check'], {encoding: 'utf8'}).status, 2)
})

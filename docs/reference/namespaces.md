[Home](../README.md) › [Reference](README.md) › Namespaces and the schema of schemas

# Namespaces and the schema of schemas

This page: how a schema is written, the naming and namespace rules every schema follows, and the checker that
enforces them (`lib/schema.mjs`, `bin/soplang-nlu check`). Kind: Reference.

The schemas themselves, one line per wire type: [The schemas](schemas.md). The notation of a wire:
[SOP Lang: exact rules](sop-lang.md).

## A schema is a circuit

A schema is written in SOP Lang as a circuit of three wire types. Their own schema, the **schema of schemas**, is
`schemas/core/schema.sop`; it is checked against itself.

| Wire type | What it declares |
| --- | --- |
| `core.module` | The module: `name`, `version`, `exports` (the types it offers, without the prefix). One per schema. |
| `core.type` | A kind of wire: `of` (its name), `extends` (types whose keys it also has), `closed` (only declared keys allowed; default true), `content` (its content keys, see [Complete wires](#complete-wires)). |
| `core.slot` | One key of a type: `of`, `key`, and either `kind` (string, integer, atom, ref) or `enum` values; `type` (for ref), `many`, `required`, `present`, `head`, `argument` (see [Complete wires](#complete-wires)). |

Value kinds, as a circuit writes them:

| Kind | Written |
| --- | --- |
| `string` | a quoted value, `"Move"` |
| `integer` | a whole number, `12`, `-3` |
| `atom` | a bare name, `imperative`, `user` |
| `ref` | `$id`, a wire of the same circuit; `type=` lists the types it may point to (or a type they extend) |

A slot with `enum=` values takes exactly one of them, written bare. `many=true`: the key may repeat on one wire.
`present=true`: every wire of the type must hold the key (a wire without it is `missing-key`). `required=true` is
the SOP Lang mark of a key a wire is expected to give (an open key when absent).

## Complete wires

A wire can pass every check above and still be a vague piece: a thing with only a quantity, an action with no doer.
Three keys of the schema of schemas say what a complete wire holds (added 2026-12-07, owner's requirement that wires
be complete, intelligible and schema-respecting):

| Key | On | Meaning |
| --- | --- | --- |
| `content` | `core.type`, many | The keys that give a wire its content. A wire of the type that holds none of them is a fragment (`missing-content`). A type with no `content=` takes those of the types it extends. |
| `head` | `core.slot` | The slot whose word is the wire's head word: the verb of an action, the describing word of a state. |
| `argument` | `core.slot`, many | An argument of the head word that this slot fills (`subject`, `object`, `holder`, …). Several slots may fill one argument, and one slot several. |

Which arguments a head word needs is lexicon data, not schema: the layer reads it from its valency table and hands it
to the checker as `options.needs(wire, context)`. The goal layer reads `lexicon/en.valency` (WordNet 3.1 verb frames):
every verb needs a subject, and a verb none of whose frames is intransitive, oblique or predicative needs an object
([Complete wires](../semantic-goal/form.md#complete-wires)).

`required=true` and `present=true` still say what they said: `present` is checked always, the three keys above only
when the checker is asked for complete wires (`options.complete`), so every caller written before keeps its findings.

## The rules

- A schema has exactly one `core.module`, and its id is the module name. Example: `@syntax core.module name=syntax …`.
- A module name, and the last part of a type name, is lowercase words joined by `-` or `_`. Example: `semantic-goal`, `coordination`.
- Every type is named `<module>.<name>`: its namespace prefix is the module name. Its wire has that name as id and `of`. Example: `@syntax.clause core.type of=syntax.clause`.
- A slot wire's id is `<type>.<key>`; keys are lowercase words joined by `_`. Example: `@syntax.clause.form core.slot of=syntax.clause key=form …`.
- A key is declared once per type, counting the keys it gets through `extends`. Example: `semantic-goal.query` has the keys of `semantic-goal.wire`.
- `of`, `extends` and `type=` name types of the same module; `exports` names its types. Example: `exports=clause` names `syntax.clause`.
- `kind=ref` needs at least one `type=`; `type=` only with `kind=ref`; a slot has `kind=` or `enum=`, not both. Example: `key=subject kind=ref type=syntax.nominal`.
- A circuit's wire types are the exported types. A type that is not exported only gives its keys to the types that extend it. Example: `semantic-goal.wire` is not a wire type.

**Standard, New here, Particular.** Namespaced type names and a schema written in the language it describes are
standard (XML namespaces, [JSON Schema](https://json-schema.org/)'s meta-schema). The three `core.*` types come
from SOP Lang. The rule that a circuit uses only exported types is this project's.

## The checker

`lib/schema.mjs`, exported from the package root and as `soplang-nlu/schema`:

| Function | What it does |
| --- | --- |
| `loadSchema(text)` | Reads a schema: `{module: {id, name, version, exports}, types: {name: {closed, extends, exported, slots, order}}, wires}`. A type's `slots` include those of the types it extends; each slot is `{key, kinds, options, targets, many, required, present, head, arguments}`; a type has `content`, its content keys. |
| `checkSchema(text)` | `[]` when the schema passes the schema of schemas and the rules above; otherwise findings. |
| `checkCircuit(circuit, schema, options)` | Checks a circuit (text, or parsed wires) against a loaded schema; returns findings `[{code, wire, key, value}]`. Options for complete wires: `complete` (true: report them), `needs(wire, {byId, seen, referrers, type, head})` (the arguments the head word needs). |

`checkCircuit` codes: `not-a-circuit`, `empty-circuit`, `duplicate-id`, `wrong-namespace` (the type's prefix is not
the module name), `unknown-type` (not an exported type), `unknown-key` (on a closed type), `repeated-key`,
`key-order` (only with `options.order`), `unknown-value` (not an `enum` value, or not one of `options.atoms(key)`),
`wrong-value-kind`, `missing-wire`, `refers-to-itself`, `wrong-wire-type`, `missing-key`; with `options.complete`,
also `missing-content` (a wire with none of its type's content keys) and `missing-argument` (`key`: an argument that
`options.needs` says the head word needs and no slot of the wire fills).

`checkSchema` adds: `module-count`, `module-id`, `bad-name`, `wrong-id`, `unknown-of`, `unknown-extends`,
`unknown-target`, `unknown-export`, `unknown-content` (a `content=` that is no key of the type), `duplicate-key`, `ref-without-type`, `type-without-ref`, `kind-and-enum`,
`no-kind`.

The layer checkers are built on `checkCircuit` and keep their own codes: `validateSyntax` adds the alignment of the
words and the rules of clauses and coordinations ([Library API](library.md#what-validatesyntax-reports));
`checkForm` adds key order, one word per value and the rules of attachments and copied goals
([The form of a goal circuit](../semantic-goal/form.md)). On 2026-12-07 both gave findings identical to their
earlier versions on 193,088 circuits: the judged circuits of eight syntax verdict files and all semantic-goal
verdict files, each with six mutated copies.

## The command line

```
bin/soplang-nlu check --schema schemas/syntax/schema.sop circuit.sop
bin/soplang-nlu check --schema semantic-goal   # by name: the schema only
```

It checks the schema first, then each file as one circuit, and prints one line per finding
(`circuit.sop: missing-key @n2 head`). Exit code 0: sound; 1: findings; 2: usage error. It does not align the words
of a syntax circuit with a message: that needs the text, and `validateSyntax`.

Next: [Library API](library.md) · Up: [Reference](README.md)

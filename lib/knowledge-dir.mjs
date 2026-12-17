// Where the world knowledge and its engine are, given the knowledge directory a caller passes (knowledgeDir,
// SOP_KNOWLEDGE_DIR). Two layouts are accepted:
//
//   a knowledge-worlds checkout   docs/worlds/<world>/{schema.sop, shards}, tools/sopworld/sopworld.mjs, tools/lib/
//   a sop-wireVM checkout         schemas/worlds/<world>/schema.sop and the rest of each world under its worlds
//                                 folder; the knowledge-worlds tools, with the same pinned engine build, under
//                                 tools/knowledge-worlds/
//
// For a sop-wireVM checkout, its own script tools/knowledge-worlds-view.mjs brings the view
// tools/knowledge-worlds/docs/worlds (isolated copies from the two trees, git-ignored there) up to date, and that folder is
// returned: it has the first layout, so every reader of the first layout works on it unchanged. The engine stays
// the pinned build tools/sopworld/sopworld.mjs of the knowledge-worlds tools (no change of engine version).
import {existsSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {execFileSync} from 'node:child_process'

const ENGINE = ['tools', 'sopworld', 'sopworld.mjs']
const resolved = new Map()

export function knowledgeRoot(knowledgeDir) {
  if (typeof knowledgeDir !== 'string' || !knowledgeDir.trim()) return knowledgeDir
  const dir = resolve(knowledgeDir)
  if (resolved.has(dir)) return resolved.get(dir)
  let root = dir
  const tools = join(dir, 'tools', 'knowledge-worlds')
  const view = join(dir, 'tools', 'knowledge-worlds-view.mjs')
  if (!existsSync(join(dir, 'docs', 'worlds')) && existsSync(join(dir, 'schemas', 'worlds')) &&
      existsSync(join(tools, ...ENGINE)) && existsSync(view)) {
    execFileSync(process.execPath, [view], {cwd: dir, stdio: ['ignore', 'ignore', 'pipe']})
    root = tools
  }
  resolved.set(dir, root)
  return root
}

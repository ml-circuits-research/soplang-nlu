const WRAP = new URL('./decisions-wrap.mjs', import.meta.url).href
export async function resolve(specifier, context, next) {
  const r = await next(specifier, context)
  if (r.url.endsWith('/strategies/goal-rules/decisions.mjs') && context.parentURL !== WRAP) return {...r, url: WRAP, shortCircuit: true}
  return r
}

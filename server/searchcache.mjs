// Search results live in Redis for a day. Sketchfab rate-limits per hour, and a product
// that was already matched must not cost another upstream call every time someone opens it.
const BASE = process.env.UPSTASH_REDIS_REST_URL || ''
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || ''
export const hasSearchCache = () => Boolean(BASE && TOKEN)

const key = (q) => `p3d:search:${String(q || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, '-').replace(/^-|-$/g, '')}`

async function call(path) {
  const r = await fetch(`${BASE}/${path}`, { headers: { Authorization: `Bearer ${TOKEN}` } })
  if (!r.ok) throw new Error(`redis ${r.status}`)
  return r.json()
}

export async function getSearch(q) {
  if (!hasSearchCache()) return null
  try {
    const out = await call(`get/${key(q)}`)
    const raw = out?.result
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

export async function putSearch(q, results) {
  if (!hasSearchCache() || !Array.isArray(results) || !results.length) return
  try {
    await call(`set/${key(q)}/${encodeURIComponent(JSON.stringify(results))}?EX=86400`)
  } catch {
    /* cache is an optimisation, never a blocker */
  }
}

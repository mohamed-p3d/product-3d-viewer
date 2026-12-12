import { getConfig } from './config'
import { CATALOG } from './catalog'
import { localSearch } from './score'
import { cleanOverride } from './cleanOverrides'

export async function searchModels(query) {
  const cfg = await getConfig()
  const q = String(query || '').trim()
  if (!q) return { mode: 'idle', results: [] }
  if (!cfg.apiBase) {
    return { mode: 'demo', results: localSearch(q) }
  }
  const url = `${cfg.apiBase}/api/search?q=${encodeURIComponent(q)}`
  const r = await fetch(url)
  if (!r.ok) {
    const body = await r.text().catch(() => '')
    throw new Error(`Search failed (${r.status}) ${body.slice(0, 120)}`)
  }
  const data = await r.json()
  // v=2 busts the cached headerless response from before the CORS fix on /api/model.
  const abs = (u) => {
    if (typeof u !== 'string' || !u.startsWith('/')) return u
    const withV = u.startsWith('/api/model/') ? `${u}${u.includes('?') ? '&' : '?'}v=2` : u
    return cfg.apiBase + withV
  }
  const results = (data.results || []).map((x) => ({ ...x, url: abs(x.url) }))
  const cached = data.cached ? { ...data.cached, url: abs(data.cached.url) } : null
  return { mode: 'live', results, cached }
}

export async function generateModel(query) {
  const cfg = await getConfig()
  if (!cfg.apiBase) throw new Error('No backend configured')
  const r = await fetch(`${cfg.apiBase}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  })
  if (!r.ok) throw new Error(`Generation failed (${r.status})`)
  const out = await r.json()
  // v=2 busts the cached headerless response from before the CORS fix on /api/model.
  const abs = (u) => {
    if (typeof u !== 'string' || !u.startsWith('/')) return u
    const withV = u.startsWith('/api/model/') ? `${u}${u.includes('?') ? '&' : '?'}v=2` : u
    return cfg.apiBase + withV
  }
  if (out && out.url) out.url = abs(out.url)
  if (out && out.cached && out.cached.url) out.cached.url = abs(out.cached.url)
  return out
}

function urlKey(url) {
  let h = 0
  for (let i = 0; i < url.length; i += 1) h = (h * 31 + url.charCodeAt(i)) | 0
  return Math.abs(h).toString(36)
}

export async function fetchProductInfo(product) {
  const cfg = await getConfig()
  if (!cfg.apiBase) return null
  const params = new URLSearchParams({ name: product.name, brand: product.brand || '' })
  if (product.official) {
    params.set('url', product.official)
    // Same product name can resolve to different pages; keep their cached results apart.
    params.set('name', `${product.name} ${urlKey(product.official)}`)
  }
  const r = await fetch(`${cfg.apiBase}/api/product-info?${params}`)
  if (!r.ok) throw new Error(`Product info failed (${r.status})`)
  const data = await r.json()
  if (!Array.isArray(data.images) || data.images.length === 0) {
    const o = cleanOverride(product.name)
    if (o) data.images = o.images.slice()
  }
  return data
}

export { CATALOG }

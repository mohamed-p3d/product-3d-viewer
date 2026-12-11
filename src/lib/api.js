import { getConfig } from './config'
import { CATALOG } from './catalog'
import { localSearch } from './score'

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
  return { mode: 'live', results: data.results || [], cached: data.cached || null }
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
  return r.json()
}

export async function fetchProductInfo(product) {
  const cfg = await getConfig()
  if (!cfg.apiBase) return null
  const params = new URLSearchParams({ name: product.name, brand: product.brand || '' })
  if (product.official) params.set('url', product.official)
  const r = await fetch(`${cfg.apiBase}/api/product-info?${params}`)
  if (!r.ok) throw new Error(`Product info failed (${r.status})`)
  return r.json()
}

export { CATALOG }

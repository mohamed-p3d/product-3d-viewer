import { URL } from 'node:url'
import { timingSafeEqual as tse } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { searchSketchfab, downloadGlb, hasSketchfab, upstream } from './sketchfab.mjs'
import { startGeneration, pollGeneration, hasGenerator } from './meshy.mjs'
import { getCached, putCached, cacheKey } from './store.mjs'
import { getSearch, putSearch } from './searchcache.mjs'
import { productInfo, imageFile, streamImage } from './productinfo.mjs'
import { setMailKey, createVisitor, getVisitor, recordView, wishlist, listVisitors, hasStore, requestApproval, decide, cacheGet, cacheSet, recordVisit, setPicks, removeVisitor, listProducts, saveProduct, deleteProduct, hideProduct, setNs } from './visitors.mjs'
import { handleSite } from './siteapi.mjs'
import { resendKey } from './mailer.mjs'
import { ask as askAssistant, hasAssistant } from './assistant.mjs'
import { searchEbay, hasEbay } from './ebay.mjs'
import { allowed, EBAY_CATEGORY_IDS } from './categories.mjs'
import { deriveBrand, strictMatch } from './score.mjs'

// A visitor name is letters (Arabic or Latin) plus spaces, hyphens and apostrophes.
// No digits, no single-character names.
const timingSafeEqual = (a, b) => {
  try {
    return tse(Buffer.from(a), Buffer.from(b))
  } catch {
    return false
  }
}


// Seed queries per category. Each one is resolved through the live product lookup and
// cached, so a category page is filled with real products from the brands' own pages.
const CATEGORY_SEEDS = {
  phones: ['iPhone 15 Pro', 'Samsung Galaxy S24 Ultra', 'Google Pixel 8 Pro', 'Xiaomi 14', 'OnePlus 12', 'Nothing Phone 2'],
  laptops: ['MacBook Pro 14', 'MacBook Air 15', 'Dell XPS 13', 'Lenovo ThinkPad X1 Carbon', 'ASUS Zenbook 14', 'HP Spectre x360'],
  headphones: ['Sony WH-1000XM5', 'Bose QuietComfort Ultra', 'AirPods Max', 'Sennheiser Momentum 4', 'Beats Studio Pro', 'Marshall Major V'],
  watches: ['Apple Watch Series 9', 'Samsung Galaxy Watch 6', 'Garmin Forerunner 265', 'Huawei Watch GT 4', 'Amazfit GTR 4'],
  tablets: ['iPad Pro 11', 'iPad Air 11', 'Samsung Galaxy Tab S9', 'Xiaomi Pad 6', 'Lenovo Tab P12'],
  monitors: ['LG UltraGear 27', 'Dell UltraSharp U2723QE', 'Samsung Odyssey G7', 'LG OLED evo C4', 'Sony Bravia X90L'],
  mice: ['Logitech MX Master 3S', 'Razer DeathAdder V3', 'Logitech G Pro X Superlight'],
  keyboards: ['Keychron K2', 'Logitech MX Keys S', 'Apple Magic Keyboard', 'Razer Huntsman Mini'],
  power: ['Anker 737 Power Bank', 'Anker MagGo Power Bank', 'UGREEN Nexode 100W', 'Anker 622 Magnetic Battery'],
  cameras: ['Canon EOS R6 Mark II', 'Sony Alpha 7 IV', 'Nikon Z6 III', 'Fujifilm X-T5', 'Panasonic Lumix S5 II', 'GoPro HERO12 Black'],
  speakers: ['Sonos Era 300', 'JBL Charge 5', 'Marshall Emberton II', 'Bose SoundLink Flex', 'HomePod mini', 'Sonos Era 100'],
  accessories: ['Apple AirTag', 'Anker USB-C Hub', 'Apple Pencil Pro', 'Belkin BoostCharge Pro', 'Logitech C920 Webcam', 'SanDisk Extreme SSD'],

}

const NAME_RE = /^[\p{L}][\p{L}\s'’\-]{1,39}$/u
const cleanName = (s) => String(s || '').replace(/\s+/g, ' ').trim()
function nameOk(s) {
  const v = cleanName(s)
  return v.length >= 2 && v.length <= 40 && NAME_RE.test(v) && !/[0-9٠-٩]/.test(v)
}

// Origins allowed to call this API. ALLOW_ORIGIN behaves exactly as before (one origin or
// "*"); ALLOW_ORIGINS also takes a comma-separated list, and every storefront this project
// serves is always allowed, so a second site can call the same backend.
const EXTRA_ORIGINS = ['https://out-of-the-box-live.surge.sh']
const ORIGINS = String(process.env.ALLOW_ORIGINS || process.env.ALLOW_ORIGIN || '*')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)
for (const o of EXTRA_ORIGINS) if (!ORIGINS.includes(o)) ORIGINS.push(o)

let activeOrigin = ORIGINS[0]
const cors = {
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
}
function corsHeaders() {
  return { ...cors, 'Access-Control-Allow-Origin': activeOrigin, Vary: 'Origin' }
}

function json(res, code, body) {
  const payload = JSON.stringify(body)
  res.writeHead(code, { ...corsHeaders(), 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload), 'Cache-Control': 'no-store, max-age=0' })
  res.end(payload)
}

async function readBody(req) {
  const chunks = []
  for await (const c of req) chunks.push(c)
  if (!chunks.length) return {}
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { return {} }
}

export async function handle(req, res) {

  const reqOrigin = String(req.headers.origin || '')
  activeOrigin = ORIGINS.includes('*') ? '*' : ORIGINS.includes(reqOrigin) ? reqOrigin : ORIGINS[0]
  if (req.method === 'OPTIONS') { res.writeHead(204, corsHeaders()); return res.end() }
  const url = new URL(req.url, 'http://localhost')
  const p = url.pathname
  // The first site's routes run unnamespaced; anything under /api/s2/ namespaces itself.
  setNs('')
  if (p.startsWith('/api/s2/')) return handleSite(req, res, url, p, json, readBody)

  try {
    if (p === '/api/health') {
      return json(res, 200, { ok: true, sketchfab: hasSketchfab(), generator: hasGenerator(), store: hasStore(), assistant: hasAssistant(), ebay: hasEbay(), mailer: Boolean(await resendKey()), cacheKey: cacheKey('probe'), modelGate: 3 })
    }

    // ---- visitors, wishlist, admin ----
    if (p === '/api/visitor' && req.method === 'POST') {
      const body = await readBody(req)
      if (!nameOk(body.first) || !nameOk(body.last)) {
        return json(res, 400, { error: 'name_invalid', field: !nameOk(body.first) ? 'first' : 'last' })
      }
      const rec = await createVisitor({ first: cleanName(body.first), last: cleanName(body.last), device: body.device })
      return json(res, 200, { id: rec.id, first: rec.first, last: rec.last })
    }

    if (p === '/api/visitor' && req.method === 'GET') {
      const rec = await getVisitor(url.searchParams.get('id'))
      if (!rec) return json(res, 404, { error: 'unknown visitor' })
      return json(res, 200, { id: rec.id, first: rec.first, last: rec.last, approved: Boolean(rec.approved), pending: Boolean(rec.pending) })
    }

    if (p === '/api/products' && req.method === 'GET') {
      const out = await listProducts()
      // The store is electronics only: nothing else may reach the shelf.
      const items = (out.items || []).filter((it) => allowed(it.name, it.category))
      return json(res, 200, { ...out, items })
    }

    if (p === '/api/admin/product' && req.method === 'POST') {
      const body = await readBody(req)
      const expected = process.env.ADMIN_TOKEN || ''
      const key = String(body.key || '')
      if (!expected || key.length !== expected.length || !timingSafeEqual(key, expected)) {
        return json(res, 401, { error: 'not allowed' })
      }
      if (body.action === 'delete') return json(res, 200, await deleteProduct(body.id))
      if (body.action === 'hide') return json(res, 200, await hideProduct(body.id, Boolean(body.hide)))
      const saved = await saveProduct(body.product || {})
      if (saved.error) return json(res, 400, saved)
      return json(res, 200, saved)
    }

    if (p === '/api/visit' && req.method === 'POST') {
      const body = await readBody(req)
      const out = await recordVisit(body.visitorId)
      if (out.error) return json(res, 400, out)
      return json(res, 200, out)
    }

    if (p === '/api/picks' && req.method === 'POST') {
      const body = await readBody(req)
      const out = await setPicks(body.visitorId, body.picks)
      if (out.error) return json(res, 400, out)
      return json(res, 200, out)
    }

    if (p === '/api/approval' && req.method === 'POST') {
      const body = await readBody(req)
      const out = await requestApproval(body.visitorId)
      if (out.error) return json(res, 400, out)
      return json(res, 200, out)
    }

    if (p === '/api/admin/decision' && req.method === 'POST') {
      const body = await readBody(req)
      const expected = process.env.ADMIN_TOKEN || ''
      const key = String(body.key || '')
      if (!expected || key.length !== expected.length || !timingSafeEqual(key, expected)) {
        return json(res, 401, { error: 'not allowed' })
      }
      if (body.action === 'remove') {
        const gone = await removeVisitor(body.visitorId)
        if (gone.error) return json(res, 400, gone)
        return json(res, 200, gone)
      }
      const out = await decide(body.visitorId, Boolean(body.approve))
      if (out.error) return json(res, 400, out)
      return json(res, 200, out)
    }

    if (p === '/api/view' && req.method === 'POST') {
      const body = await readBody(req)
      await recordView(body.visitorId, body.productId, body.productName)
      return json(res, 200, { ok: true })
    }

    if (p === '/api/wishlist' && req.method === 'POST') {
      const body = await readBody(req)
      const out = await wishlist(body.visitorId, body.action || 'list', body.productId)
      if (out.error) return json(res, 400, out)
      return json(res, 200, out)
    }

    if (p === '/api/admin' && req.method === 'GET') {
      const key = url.searchParams.get('key') || ''
      const expected = process.env.ADMIN_TOKEN || ''
      if (!expected || key.length !== expected.length || !timingSafeEqual(key, expected)) {
        return json(res, 401, { error: 'not allowed' })
      }
      const out = await listVisitors(300)
      return json(res, 200, out)
    }

    if (p === '/api/admin/mailkey' && req.method === 'POST') {
      const body = await readBody(req)
      const expected = process.env.ADMIN_TOKEN || ''
      const key = String(body.key || '')
      if (!expected || key.length !== expected.length || !timingSafeEqual(key, expected)) {
        return json(res, 401, { error: 'not allowed' })
      }
      const out = await setMailKey(body.value)
      if (out.error) return json(res, 400, out)
      return json(res, 200, out)
    }

    if (p === '/api/assistant' && req.method === 'POST') {
      const body = await readBody(req)
      const out = await askAssistant({
        message: body.message,
        history: Array.isArray(body.history) ? body.history : [],
        catalog: Array.isArray(body.catalog) ? body.catalog.slice(0, 40) : [],
        lang: body.lang === 'en' ? 'en' : 'ar',
      })
      if (out.error) return json(res, 502, out)
      return json(res, 200, out)
    }

    if (p === '/api/search' && req.method === 'GET') {
      const q = (url.searchParams.get('q') || '').trim()
      if (!q) return json(res, 400, { error: 'q is required' })
      // A cached model is only served when it is really this product. An earlier
      // loose match must never come back from the cache.
      const cached = await getCached(q)
      if (cached && !strictMatch(q, deriveBrand(q), cached.name || '')) {
        return json(res, 200, { results: [], needsGeneration: false })
      }
      if (cached) {
        return json(res, 200, {
          cached: { name: cached.name, source: cached.source, url: `/api/model/cache/${encodeURIComponent(cacheKey(q))}` },
          results: [{ id: 'cached', name: cached.name, brand: 'Cached', source: cached.source, url: `/api/model/cache/${encodeURIComponent(cacheKey(q))}`, thumb: cached.thumb || null }],
        })
      }
      // A product already matched keeps its result for a day, so the catalogue costs the
      // model provider one call per product, not one per visit.
      const remembered = await getSearch(q)
      if (remembered) return json(res, 200, { results: remembered, needsGeneration: false, cachedSearch: true })
      const results = await searchSketchfab(q, deriveBrand(q))
      if (results.length) await putSearch(q, results)
      return json(res, 200, { results, needsGeneration: results.length === 0 && hasGenerator(), ...(results.length ? {} : { debug: { upstream: upstream.status, error: upstream.error } }) })
    }

    if (p.startsWith('/api/model/') && req.method === 'GET') {
      const id = decodeURIComponent(p.slice('/api/model/'.length))
      let buf
      if (id.startsWith('cache/')) {
        const rec = await getCached(id.slice('cache/'.length).replace(/-/g, ' '))
        if (!rec) return json(res, 404, { error: 'not cached' })
        buf = await readFile(rec.file)
      } else {
        buf = await downloadGlb(id)
      }
      // The model is fetched from the storefront's own origin, so it needs the CORS header too.
      res.writeHead(200, { ...corsHeaders(), 'Content-Type': 'model/gltf-binary', 'Content-Length': buf.length, 'Cache-Control': 'public, max-age=86400' })
      return res.end(buf)
    }


    if (p === '/api/category' && req.method === 'GET') {
      const cat = (url.searchParams.get('cat') || '').toLowerCase()
      const seeds = CATEGORY_SEEDS[cat]
      if (!seeds) return json(res, 400, { error: 'unknown category' })
      const key = `cat:${cat}:v2`
      const hit = await cacheGet(key).catch(() => null)
      if (hit) return json(res, 200, { ...hit, cached: true })

      // eBay Browse wins whenever keys are configured: real listings, real prices,
      // marketplace-hosted images. Falls through to the page crawler if it fails.
      if (hasEbay()) {
        try {
          const settled = await Promise.allSettled(seeds.slice(0, 4).map((name) => searchEbay(name, 4, EBAY_CATEGORY_IDS[cat] || [])))
          const items = settled
            .filter((r) => r.status === 'fulfilled')
            .flatMap((r) => r.value.items)
            .filter((it) => allowed(it.name, cat))
            .map((it) => ({ ...it, category: cat }))
          if (items.length >= 4) {
            const out = { category: cat, items, count: items.length, source: 'ebay' }
            await cacheSet(key, out, 21600).catch(() => {})
            return json(res, 200, out)
          }
        } catch {}
      }

      const host = req.headers['x-forwarded-host'] || req.headers.host
      const proto = req.headers['x-forwarded-proto'] || 'https'
      // A page crawl can be slow: cap it so the storefront always gets an answer.
      const crawl = Promise.allSettled(
        seeds.map(async (name) => {
          const info = await productInfo({ name })
          const images = (info.images || []).filter(Boolean).slice(0, 4)
          if (!images.length) return null
          const abs = host ? images.map((src) => (src.startsWith('/') ? `${proto}://${host}${src}` : src)) : images
          return {
            id: `live-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
            name: info.pageTitle || name,
            brand: (info.source && info.source.brand) || name.split(' ')[0],
            category: cat,
            source: (info.source && info.source.url) || '',
            images: abs,
          }
        }),
      )
      const settled = await Promise.race([
        crawl,
        new Promise((r) => setTimeout(() => r([]), 12000)),
      ])
      const items = settled
        .filter((r) => r.status === 'fulfilled' && r.value)
        .map((r) => r.value)
        .filter((it) => allowed(it.name, cat))
      const out = { category: cat, items, count: items.length }
      if (items.length) await cacheSet(key, out, 21600).catch(() => {})
      return json(res, 200, out)
    }

    // eBay Browse search, dormant until EBAY_CLIENT_ID / EBAY_CLIENT_SECRET are set.
    if (p === '/api/ebay-search' && req.method === 'GET') {
      if (!hasEbay()) return json(res, 200, { configured: false, items: [], count: 0 })
      const q = (url.searchParams.get('q') || '').trim().slice(0, 80)
      if (!q) return json(res, 400, { error: 'q is required' })
      try {
        const out = await searchEbay(q, Number(url.searchParams.get('limit') || 12), EBAY_CATEGORY_IDS[(url.searchParams.get('cat') || '').toLowerCase()] || [])
        return json(res, 200, { configured: true, query: q, count: out.items.length, cached: out.cached, items: out.items })
      } catch (err) {
        return json(res, 502, { configured: true, error: String(err.message || err), items: [] })
      }
    }

    // Live product lookup: the store's engine. Anything the customer types resolves to
    // a real product with images from the brand's own page, and the answer is cached.
    if (p === '/api/live-search' && req.method === 'GET') {
      const q = (url.searchParams.get('q') || '').trim().slice(0, 80)
      if (!q) return json(res, 400, { error: 'q is required' })
      const key = `live:${q.toLowerCase()}`
      const hit = await cacheGet(key).catch(() => null)
      if (hit) return json(res, 200, { ...hit, cached: true })
      const info = await productInfo({ name: q })
      const images = (info.images || []).filter(Boolean).slice(0, 6)
      const host = req.headers['x-forwarded-host'] || req.headers.host
      const proto = req.headers['x-forwarded-proto'] || 'https'
      const out = {
        query: q,
        name: info.pageTitle || q,
        brand: (info.source && info.source.brand) || '',
        images: host ? images.map((src) => (src.startsWith('/') ? `${proto}://${host}${src}` : src)) : images,
        source: info.source || null,
        found: images.length > 0 && allowed(info.pageTitle || q),
      }
      if (out.found) await cacheSet(key, out).catch(() => {})
      return json(res, 200, out)
    }

    if (p === '/api/product-info' && req.method === 'GET') {
      const name = (url.searchParams.get('name') || '').trim()
      const brand = (url.searchParams.get('brand') || '').trim()
      const pageUrl = (url.searchParams.get('url') || '').trim()
      if (!name) return json(res, 400, { error: 'name is required' })
      const info = await productInfo({ name, brand, url: pageUrl })
      // Absolute image URLs so the frontend can load them from any origin.
      const host = req.headers['x-forwarded-host'] || req.headers.host
      const proto = req.headers['x-forwarded-proto'] || 'https'
      if (host && Array.isArray(info.images)) {
        info.images = info.images.map((src) => (src.startsWith('/') ? `${proto}://${host}${src}` : src))
      }
      return json(res, 200, info)
    }

    if (p === '/api/img' && req.method === 'GET') {
      const remote = url.searchParams.get('u') || ''
      const img = remote ? await streamImage(remote) : null
      if (!img) return json(res, 404, { error: 'no image' })
      res.writeHead(200, { ...cors, 'Content-Type': img.type, 'Content-Length': img.buf.length, 'Cache-Control': 'public, max-age=604800' })
      return res.end(img.buf)
    }

    if (p.startsWith('/api/img/') && req.method === 'GET') {
      const img = await imageFile(p.slice('/api/img/'.length))
      if (!img) return json(res, 404, { error: 'no image' })
      res.writeHead(200, { ...cors, 'Content-Type': img.type, 'Content-Length': img.buf.length, 'Cache-Control': 'public, max-age=604800' })
      return res.end(img.buf)
    }

    if (p === '/api/generate' && req.method === 'POST') {
      const body = await readBody(req)
      const out = await startGeneration({ query: body.query, images: body.images })
      return json(res, 200, out)
    }

    if (p.startsWith('/api/job/') && req.method === 'GET') {
      const id = p.slice('/api/job/'.length)
      const out = await pollGeneration(id)
      if (out.status === 'SUCCEEDED' && out.glb) {
        const file = await fetch(out.glb)
        const bytes = Buffer.from(await file.arrayBuffer())
        const rec = await putCached(id, { name: 'AI generated', source: 'ai', thumb: out.thumb || null }, bytes)
        return json(res, 200, { status: 'ready', url: `/api/model/cache/${encodeURIComponent(rec.file.replace(/\.glb$/, ''))}`, progress: 100 })
      }
      return json(res, 200, { status: out.status, progress: out.progress })
    }

    json(res, 404, { error: 'not found' })
  } catch (e) {
    json(res, 500, { error: String(e.message || e) })
  }

}

export { hasSketchfab, hasGenerator, hasStore, hasAssistant }

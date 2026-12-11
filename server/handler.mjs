import { URL } from 'node:url'
import { timingSafeEqual as tse } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { searchSketchfab, downloadGlb, hasSketchfab } from './sketchfab.mjs'
import { startGeneration, pollGeneration, hasGenerator } from './meshy.mjs'
import { getCached, putCached, cacheKey } from './store.mjs'
import { productInfo, imageFile, streamImage } from './productinfo.mjs'
import { createVisitor, getVisitor, recordView, wishlist, listVisitors, hasStore, requestApproval, decide, cacheGet, cacheSet, recordVisit, setPicks, removeVisitor } from './visitors.mjs'
import { ask as askAssistant, hasAssistant } from './assistant.mjs'

// A visitor name is letters (Arabic or Latin) plus spaces, hyphens and apostrophes.
// No digits, no single-character names.
const timingSafeEqual = (a, b) => {
  try {
    return tse(Buffer.from(a), Buffer.from(b))
  } catch {
    return false
  }
}

const NAME_RE = /^[\p{L}][\p{L}\s'’\-]{1,39}$/u
const cleanName = (s) => String(s || '').replace(/\s+/g, ' ').trim()
function nameOk(s) {
  const v = cleanName(s)
  return v.length >= 2 && v.length <= 40 && NAME_RE.test(v) && !/[0-9٠-٩]/.test(v)
}

const ORIGIN = process.env.ALLOW_ORIGIN || '*'
const cors = {
  'Access-Control-Allow-Origin': ORIGIN,
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
}

function json(res, code, body) {
  const payload = JSON.stringify(body)
  res.writeHead(code, { ...cors, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) })
  res.end(payload)
}

async function readBody(req) {
  const chunks = []
  for await (const c of req) chunks.push(c)
  if (!chunks.length) return {}
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { return {} }
}

export async function handle(req, res) {

  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end() }
  const url = new URL(req.url, 'http://localhost')
  const p = url.pathname

  try {
    if (p === '/api/health') {
      return json(res, 200, { ok: true, sketchfab: hasSketchfab(), generator: hasGenerator(), store: hasStore(), assistant: hasAssistant(), cacheKey: cacheKey('probe') })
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
      await recordView(body.visitorId, body.productId)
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
      const cached = await getCached(q)
      if (cached) {
        return json(res, 200, {
          cached: { name: cached.name, source: cached.source, url: `/api/model/cache/${encodeURIComponent(cacheKey(q))}` },
          results: [{ id: 'cached', name: cached.name, brand: 'Cached', source: cached.source, url: `/api/model/cache/${encodeURIComponent(cacheKey(q))}`, thumb: cached.thumb || null }],
        })
      }
      const results = await searchSketchfab(q)
      return json(res, 200, { results, needsGeneration: results.length === 0 && hasGenerator() })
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
      res.writeHead(200, { ...cors, 'Content-Type': 'model/gltf-binary', 'Content-Length': buf.length, 'Cache-Control': 'public, max-age=86400' })
      return res.end(buf)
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
        found: images.length > 0,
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

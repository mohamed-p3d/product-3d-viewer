// Second storefront API: the same visitor book, approval flow and product shelf as the
// first site, but every Redis key lives under its own namespace so the two sites never
// share a record. Nothing here changes the first site's routes or its data.
import { timingSafeEqual as tse } from 'node:crypto'
import {
  setNs,
  hasStore,
  createVisitor,
  getVisitor,
  recordVisit,
  recordView,
  requestApproval,
  decide,
  removeVisitor,
  listVisitors,
  listProducts,
  saveProduct,
  deleteProduct,
  hideProduct,
} from './visitors.mjs'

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

// A site name is a short slug. "p3d" belongs to the first site and is refused here so a
// call can never write into its key space by accident.
const RESERVED = new Set(['p3d', 'main', 'default', ''])
export function siteSlug(raw) {
  const ns = String(raw || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24)
  if (RESERVED.has(ns)) return ''
  return ns
}

function adminOk(key) {
  const expected = process.env.ADMIN_TOKEN || ''
  const k = String(key || '')
  if (!expected || k.length !== expected.length) return false
  return timingSafeEqual(k, expected)
}

// body or query, whichever the caller used
function siteOf(url, body) {
  return siteSlug((body && body.site) || url.searchParams.get('site') || '')
}

export async function handleSite(req, res, url, p, json, readBody) {
  if (!hasStore()) return json(res, 503, { error: 'store_not_configured' })
  const body = req.method === 'POST' ? await readBody(req) : {}
  const ns = siteOf(url, body)
  if (!ns) return json(res, 400, { error: 'site_required' })
  setNs(ns)

  // ---- visitor identity ----
  if (p === '/api/s2/visitor' && req.method === 'POST') {
    if (!nameOk(body.first) || !nameOk(body.last)) {
      return json(res, 400, { error: 'name_invalid', field: !nameOk(body.first) ? 'first' : 'last' })
    }
    const rec = await createVisitor({ first: cleanName(body.first), last: cleanName(body.last), device: body.device })
    return json(res, 200, { id: rec.id, first: rec.first, last: rec.last, site: ns })
  }

  if (p === '/api/s2/visitor' && req.method === 'GET') {
    const rec = await getVisitor(url.searchParams.get('id'))
    if (!rec) return json(res, 404, { error: 'unknown visitor' })
    return json(res, 200, {
      id: rec.id,
      first: rec.first,
      last: rec.last,
      approved: Boolean(rec.approved),
      pending: Boolean(rec.pending),
      picks: rec.picks || [],
      visits: rec.visits || 0,
      firstSeen: rec.firstSeen || rec.ts || null,
      lastSeen: rec.lastSeen || rec.ts || null,
    })
  }

  if (p === '/api/s2/visit' && req.method === 'POST') {
    const out = await recordVisit(body.visitorId)
    if (out.error) return json(res, 400, out)
    return json(res, 200, out)
  }

  if (p === '/api/s2/view' && req.method === 'POST') {
    await recordView(body.visitorId, body.productId, body.productName)
    return json(res, 200, { ok: true })
  }

  if (p === '/api/s2/approval' && req.method === 'POST') {
    const out = await requestApproval(body.visitorId)
    if (out.error) return json(res, 400, out)
    return json(res, 200, out)
  }

  // ---- owner panel ----
  if (p === '/api/s2/admin' && req.method === 'GET') {
    if (!adminOk(url.searchParams.get('key'))) return json(res, 401, { error: 'not allowed' })
    const out = await listVisitors(300)
    const shelf = await listProducts()
    return json(res, 200, { ...out, site: ns, products: shelf })
  }

  if (p === '/api/s2/admin/decision' && req.method === 'POST') {
    if (!adminOk(body.key)) return json(res, 401, { error: 'not allowed' })
    if (body.action === 'remove') {
      const gone = await removeVisitor(body.visitorId)
      if (gone.error) return json(res, 400, gone)
      return json(res, 200, gone)
    }
    const out = await decide(body.visitorId, Boolean(body.approve))
    if (out.error) return json(res, 400, out)
    return json(res, 200, out)
  }

  if (p === '/api/s2/admin/product' && req.method === 'POST') {
    if (!adminOk(body.key)) return json(res, 401, { error: 'not allowed' })
    if (body.action === 'delete') return json(res, 200, await deleteProduct(body.id))
    if (body.action === 'hide') return json(res, 200, await hideProduct(body.id, Boolean(body.hide)))
    const saved = await saveProduct(body.product || {})
    if (saved.error) return json(res, 400, saved)
    return json(res, 200, saved)
  }

  if (p === '/api/s2/products' && req.method === 'GET') {
    const out = await listProducts()
    return json(res, 200, out)
  }

  return json(res, 404, { error: 'not found' })
}

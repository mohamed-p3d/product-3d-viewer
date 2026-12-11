// Visitor book + wishlist + view counters, on Upstash Redis (REST, no client library).
// Everything here runs server-side: the browser never sees the Redis token.
import { notifyRegistration, notifyPicks } from './mailer.mjs'

const BASE = process.env.UPSTASH_REDIS_REST_URL || ''
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || ''

export function hasStore() {
  return Boolean(BASE && TOKEN)
}

async function call(path, body) {
  if (!hasStore()) throw new Error('visitor store is not configured')
  const r = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!r.ok) throw new Error(`redis ${r.status}`)
  return r.json()
}

// Optional namespace: a second storefront keeps its visitors, requests and products
// in its own key space. The first site runs with no namespace, exactly as before.
let NS = ''

export function setNs(ns) {
  NS = String(ns || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24)
}

export function getNs() {
  return NS
}

// Every Redis command here puts its key in argument position 1, so one prefix at
// this layer namespaces a whole site without touching any caller.
const pk = (a) => (NS && typeof a === 'string' ? `${NS}:${a}` : a)
const scoped = (args) => args.map((a, i) => (i === 1 ? pk(a) : a))

async function cmd(...args) {
  const out = await call('', scoped(args))
  return out.result
}

async function pipeline(cmds) {
  if (!cmds.length) return []
  const out = await call('/pipeline', cmds.map(scoped))
  return out.map((x) => x.result)
}

const clean = (s, max) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, max)

function newId() {
  const bytes = new Uint8Array(9)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function createVisitor({ first, last, device }) {
  const id = newId()
  const now = Date.now()
  const rec = {
    id,
    first: clean(first, 40),
    last: clean(last, 40),
    ts: now,
    firstSeen: now,
    lastSeen: now,
    visits: 0,
    picks: [],
    approved: false,
    pending: false,
    device: {
      ua: clean(device?.ua, 220),
      platform: clean(device?.platform, 60),
      lang: clean(device?.lang, 20),
      screen: clean(device?.screen, 20),
      tz: clean(device?.tz, 60),
      touch: Boolean(device?.touch),
    },
  }
  await pipeline([
    ['SET', `visitor:${id}`, JSON.stringify(rec)],
    ['ZADD', 'visitors', String(now), id],
    ['INCR', 'visitors:count'],
  ])
  // Tell the owner about every new visitor. A slow or broken mail never fails a signup.
  try {
    await Promise.race([
      notifyRegistration({ site: getNs(), visitor: rec }),
      new Promise((resolve) => setTimeout(() => resolve({ skipped: 'timeout' }), 2500)),
    ])
  } catch {
    /* best effort */
  }
  return rec
}

export async function requestApproval(visitorId) {
  const v = await getVisitor(visitorId)
  if (!v) return { error: 'unknown visitor' }
  if (v.approved) return { approved: true, pending: false }
  const rec = { ...v, pending: true }
  await pipeline([
    ['SET', `visitor:${v.id}`, JSON.stringify(rec)],
    ['ZADD', 'requests', String(Date.now()), v.id],
  ])
  return { approved: false, pending: true }
}

export async function decide(visitorId, approve) {
  const v = await getVisitor(visitorId)
  if (!v) return { error: 'unknown visitor' }
  const rec = { ...v, approved: Boolean(approve), pending: false }
  await pipeline([
    ['SET', `visitor:${v.id}`, JSON.stringify(rec)],
    ['ZREM', 'requests', v.id],
  ])
  return { id: v.id, approved: rec.approved }
}

export async function getVisitor(id) {
  if (!/^[a-f0-9]{10,32}$/.test(String(id || ''))) return null
  const raw = await cmd('GET', `visitor:${id}`)
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export async function recordView(visitorId, productId, productName = '') {
  const pid = clean(productId, 80)
  if (!pid) return null
  const cmds = [['ZINCRBY', 'products:views', '1', pid]]
  const v = await getVisitor(visitorId)
  if (v) cmds.push(['HINCRBY', `views:${v.id}`, pid, '1'])
  if (v && productName) cmds.push(['HSET', `viewnames:${v.id}`, pid, clean(productName, 120)])
  await pipeline(cmds)
  if (v) {
    try {
      const count = Number(await cmd('HLEN', `views:${v.id}`))
      if (count >= 3) {
        const names = (await cmd('HGETALL', `viewnames:${v.id}`)) || []
        const byId = {}
        for (let i = 0; i < names.length; i += 2) byId[names[i]] = names[i + 1]
        const ids = (await cmd('HKEYS', `views:${v.id}`)) || []
        const list = ids.slice(0, 3).map((x) => byId[x] || x)
        await notifyPicks({ site: getNs(), visitor: v, products: list })
      }
    } catch {
      /* notification is best effort */
    }
  }
  return { ok: true }
}

export async function wishlist(visitorId, action, productId) {
  const v = await getVisitor(visitorId)
  if (!v) return { error: 'unknown visitor' }
  const pid = clean(productId, 80)
  const key = `wishlist:${v.id}`
  if (action === 'add' && pid) await cmd('SADD', key, pid)
  if (action === 'remove' && pid) await cmd('SREM', key, pid)
  const items = (await cmd('SMEMBERS', key)) || []
  return { items }
}

export async function listVisitors(limit = 200) {
  const ids = (await cmd('ZREVRANGE', 'visitors', '0', String(limit - 1))) || []
  if (!ids.length) return { visitors: [], total: 0 }
  const total = (await cmd('GET', 'visitors:count')) || ids.length
  const recs = await pipeline(ids.map((id) => ['GET', `visitor:${id}`]))
  const viewSets = await pipeline(ids.map((id) => ['HGETALL', `views:${id}`]))
  const visitLogs = await pipeline(ids.map((id) => ['LRANGE', `visits:${id}`, '0', '19']))
  const pendingIds = (await cmd('ZREVRANGE', 'requests', '0', '199')) || []
  const visitors = ids.map((id, i) => {
    let rec = null
    try {
      rec = JSON.parse(recs[i])
    } catch {
      rec = null
    }
    const flat = viewSets[i] || []
    const views = {}
    for (let k = 0; k < flat.length; k += 2) views[flat[k]] = Number(flat[k + 1])
    const viewedCount = Object.values(views).reduce((a, b) => a + b, 0)
    return {
      ...(rec || { id }),
      views,
      viewedCount,
      distinctProducts: Object.keys(views).length,
      pending: pendingIds.includes(id) || Boolean(rec?.pending),
      visits: rec?.visits || 0,
      firstSeen: rec?.firstSeen || rec?.ts || null,
      lastSeen: rec?.lastSeen || rec?.ts || null,
      picks: rec?.picks || [],
      visitLog: (visitLogs[i] || []).map((t) => Number(t)),
    }
  })
  const top = (await cmd('ZREVRANGE', 'products:views', '0', '9', 'WITHSCORES')) || []
  const topProducts = []
  for (let k = 0; k < top.length; k += 2) topProducts.push({ id: top[k], views: Number(top[k + 1]) })
  return { visitors, total: Number(total), topProducts }
}

// Small JSON cache on the same Redis: a repeated search costs nothing.
export async function cacheGet(key) {
  try {
    const raw = await cmd('GET', `cache:${key}`)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export async function cacheSet(key, value, ttlSeconds = 86400) {
  try {
    await cmd('SET', `cache:${key}`, JSON.stringify(value), 'EX', String(ttlSeconds))
  } catch {
    /* cache is best-effort */
  }
}

// Every landing with an identity is a visit: bump the counter and keep a short log.
export async function recordVisit(visitorId) {
  const v = await getVisitor(visitorId)
  if (!v) return { error: 'unknown visitor' }
  const now = Date.now()
  const rec = { ...v, lastSeen: now, visits: (v.visits || 0) + 1 }
  await pipeline([
    ['SET', `visitor:${v.id}`, JSON.stringify(rec)],
    ['LPUSH', `visits:${v.id}`, String(now)],
    ['LTRIM', `visits:${v.id}`, '0', '49'],
    ['ZADD', 'visitors', String(now), v.id],
  ])
  return { visits: rec.visits, firstSeen: rec.firstSeen, lastSeen: rec.lastSeen }
}

export async function setPicks(visitorId, picks) {
  const v = await getVisitor(visitorId)
  if (!v) return { error: 'unknown visitor' }
  const list = (Array.isArray(picks) ? picks : []).map((x) => String(x).slice(0, 80)).slice(0, 3)
  await cmd('SET', `visitor:${v.id}`, JSON.stringify({ ...v, picks: list }))
  return { picks: list }
}

export async function removeVisitor(visitorId) {
  const v = await getVisitor(visitorId)
  if (!v) return { error: 'unknown visitor' }
  await pipeline([
    ['DEL', `visitor:${v.id}`],
    ['DEL', `views:${v.id}`],
    ['DEL', `wishlist:${v.id}`],
    ['DEL', `visits:${v.id}`],
    ['ZREM', 'visitors', v.id],
    ['ZREM', 'requests', v.id],
  ])
  return { removed: true }
}

// Products the owner adds or hides from the admin panel. They live beside the
// built-in catalogue and are served to both links from the same place.
export async function listProducts() {
  try {
    const raw = (await cmd('HGETALL', 'products')) || []
    const out = []
    for (let i = 0; i < raw.length; i += 2) {
      try {
        out.push(JSON.parse(raw[i + 1]))
      } catch {
        /* skip a bad row */
      }
    }
    const hidden = (await cmd('SMEMBERS', 'products:hidden')) || []
    const seeded = (await cmd('SMEMBERS', 'products:seeded')) || []
    return { items: out, hidden, seeded }
  } catch {
    return { items: [], hidden: [], seeded: [] }
  }
}

export async function saveProduct(product) {
  const id = String(product.id || '').slice(0, 60) || `p-${Date.now()}`
  const rec = {
    id,
    name: String(product.name || '').slice(0, 90),
    brand: String(product.brand || '').slice(0, 40),
    category: String(product.category || '').slice(0, 30),
    source: String(product.source || '').slice(0, 400),
    images: (Array.isArray(product.images) ? product.images : [product.image]).filter(Boolean).slice(0, 6).map((u) => String(u).slice(0, 600)),
    price: Math.max(0, Math.min(9999999, Number(product.price) || 0)),
    custom: true,
  }
  if (!rec.name || !rec.images.length) return { error: 'name and image are required' }
  await cmd('HSET', 'products', id, JSON.stringify(rec))
  // Remember every id that has ever been written, so a seeded starter product
  // that the owner deletes stays deleted instead of coming back from the bundle.
  await cmd('SADD', 'products:seeded', id)
  await cmd('SREM', 'products:hidden', id)
  return rec
}

export async function deleteProduct(id) {
  const key = String(id)
  await cmd('HDEL', 'products', key)
  // Tombstone: the storefront keeps showing nothing for this id even when the
  // same product also exists in the shipped starter list.
  await cmd('SADD', 'products:hidden', key)
  return { deleted: true }
}

export async function hideProduct(id, hide) {
  if (hide) await cmd('SADD', 'products:hidden', String(id))
  else await cmd('SREM', 'products:hidden', String(id))
  return { id, hidden: Boolean(hide) }
}

// Installs the Resend key in the shared store so the mailer picks it up without a redeploy.
export async function setMailKey(value) {
  const val = String(value || '').trim()
  if (!/^re_[A-Za-z0-9_-]{8,}$/.test(val)) return { error: 'bad_key' }
  if (!hasStore()) return { error: 'no_store' }
  await cmd('SET', 'mail:resend_key', val)
  return { ok: true }
}

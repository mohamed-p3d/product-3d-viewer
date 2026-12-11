// Visitor identity, wishlist and view tracking. Nothing secret lives here:
// the browser only ever holds its own visitor id.
import { getConfig } from './config'

let basePromise = null
async function apiBase() {
  if (!basePromise) basePromise = getConfig().then((c) => c.apiBase || '')
  return basePromise
}

const KEY = 'p3d.visitor'

export function getVisitor() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const v = JSON.parse(raw)
    return v && v.id && v.first ? v : null
  } catch {
    return null
  }
}

export function saveVisitor(v) {
  try {
    localStorage.setItem(KEY, JSON.stringify(v))
  } catch {
    /* private mode: keep it in memory for this visit */
  }
}

export function deviceInfo() {
  try {
    return {
      ua: navigator.userAgent,
      platform: navigator.platform || '',
      lang: navigator.language || '',
      screen: `${window.screen.width}x${window.screen.height}`,
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
      touch: (navigator.maxTouchPoints || 0) > 0,
    }
  } catch {
    return {}
  }
}

async function post(path, body) {
  const base = await apiBase()
  if (!base) throw new Error('no backend')
  const r = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(data.error || `http ${r.status}`), { data })
  return data
}

export async function register(first, last) {
  const out = await post('/api/visitor', { first, last, device: deviceInfo() })
  const v = { id: out.id, first: out.first, last: out.last }
  saveVisitor(v)
  return v
}

export function trackView(visitor, productId, productName) {
  if (!visitor || !productId) return
  post('/api/view', { visitorId: visitor.id, productId, productName }).catch(() => {})
}

export async function wishlistCall(visitor, action, productId) {
  if (!visitor) return { items: [] }
  return post('/api/wishlist', { visitorId: visitor.id, action, productId })
}

const WKEY = 'p3d.wishlist'
export function localWishlist() {
  try {
    return JSON.parse(localStorage.getItem(WKEY) || '[]')
  } catch {
    return []
  }
}
export function saveLocalWishlist(items) {
  try {
    localStorage.setItem(WKEY, JSON.stringify(items))
  } catch {
    /* ignore */
  }
}

export async function visitorStatus(id) {
  const base = await apiBase()
  const r = await fetch(`${base}/api/visitor?id=${encodeURIComponent(id)}`)
  if (!r.ok) return null
  return r.json().catch(() => null)
}

export async function requestApproval(visitorId) {
  return post('/api/approval', { visitorId })
}

export async function visitPing(visitorId) {
  try {
    return await post('/api/visit', { visitorId })
  } catch {
    return null
  }
}

export async function syncPicks(visitorId, picks) {
  try {
    return await post('/api/picks', { visitorId, picks })
  } catch {
    return null
  }
}

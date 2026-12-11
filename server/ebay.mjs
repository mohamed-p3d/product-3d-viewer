// eBay Browse API integration.
// Dormant until EBAY_CLIENT_ID and EBAY_CLIENT_SECRET are set on the deployment.
// Nothing here runs at import time, so the API stays healthy without keys.

import { getCached, putCached } from './store.mjs'

const OAUTH = 'https://api.ebay.com/identity/v1/oauth2/token'
const BROWSE = 'https://api.ebay.com/buy/browse/v1/item_summary/search'
const MARKET = process.env.EBAY_MARKETPLACE || 'EBAY_US'
const CACHE_TTL = 60 * 60 * 24 // 24h per query, keeps the free call budget safe

let token = { value: '', expiresAt: 0 }

export function hasEbay() {
  return Boolean(process.env.EBAY_CLIENT_ID && process.env.EBAY_CLIENT_SECRET)
}

async function accessToken() {
  if (token.value && Date.now() < token.expiresAt - 60_000) return token.value
  const basic = Buffer.from(`${process.env.EBAY_CLIENT_ID}:${process.env.EBAY_CLIENT_SECRET}`).toString('base64')
  const res = await fetch(OAUTH, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: `grant_type=client_credentials&scope=${encodeURIComponent('https://api.ebay.com/oauth/api_scope')}`,
  })
  if (!res.ok) throw new Error(`ebay_oauth_${res.status}`)
  const data = await res.json()
  token = { value: data.access_token, expiresAt: Date.now() + (data.expires_in || 7200) * 1000 }
  return token.value
}

// Pick the largest image eBay offers for an item.
function bestImage(item) {
  const img = item.image
  if (img && img.imageUrl) return img.imageUrl.replace(/\/s-l\d+\./, '/s-l1600.')
  const extra = (item.thumbnailImages || [])[0]
  return extra && extra.imageUrl ? extra.imageUrl.replace(/\/s-l\d+\./, '/s-l1600.') : ''
}

function toProduct(item) {
  const image = bestImage(item)
  if (!image) return null
  const price = item.price && item.price.value ? Number(item.price.value) : null
  return {
    id: `ebay:${item.itemId}`,
    name: String(item.title || '').slice(0, 110),
    brand: String(item.brand || item.seller?.username || 'eBay').slice(0, 40),
    image,
    images: image ? [image] : [],
    price: Number.isFinite(price) ? price : null,
    currency: item.price?.currency || 'USD',
    condition: item.condition || '',
    source: item.itemWebUrl || '',
    sourceName: 'eBay',
  }
}

// Search eBay for a query. Returns { items, cached }.
export async function searchEbay(q, limit = 12, categoryIds = []) {
  const query = String(q || '').trim()
  if (!query) return { items: [], cached: false }
  const key = `ebay:q:${query.toLowerCase()}:${limit}`
  const hit = await getCached(key)
  if (hit && Array.isArray(hit.items)) return { items: hit.items, cached: true }

  const tokenValue = await accessToken()
  const params = new URLSearchParams({
    q: query,
    limit: String(Math.min(Math.max(limit, 1), 50)),
    filter: 'buyingOptions:{FIXED_PRICE},conditions:{NEW}',
  })
  // Restrict to the store's own electronics categories when we know them.
  if (Array.isArray(categoryIds) && categoryIds.length) params.set('category_ids', categoryIds.join(','))
  const res = await fetch(`${BROWSE}?${params}`, {
    headers: {
      Authorization: `Bearer ${tokenValue}`,
      'X-EBAY-C-MARKETPLACE-ID': MARKET,
      'Content-Type': 'application/json',
    },
  })
  if (!res.ok) throw new Error(`ebay_search_${res.status}`)
  const data = await res.json()
  const items = (data.itemSummaries || []).map(toProduct).filter(Boolean)
  await putCached(key, { items }, CACHE_TTL)
  return { items, cached: false }
}

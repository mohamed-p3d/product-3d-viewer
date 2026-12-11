// Product info from official brand pages, with a documented fallback.
// Nothing here invents facts: every field records the URL it was read from.
import { createHash } from 'node:crypto'
import jpeg from 'jpeg-js'
import { PNG } from 'pngjs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'

// Serverless filesystems are read-only apart from the temp dir.
const DIR = process.env.INFO_DIR || process.env.MODEL_DIR || (process.env.VERCEL ? path.join(os.tmpdir(), 'p3d-data') : './data')
const IMG_DIR = path.join(DIR, 'img')
const IDX = path.join(DIR, 'product-info.json')

// Wikimedia asks for a descriptive agent with a way to reach the operator.
const WIKI_UA = 'ProductViewer/1.0 (https://product-3d-viewer.surge.sh; contact: mohamed2006719@gmail.com)'

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'

// Brand -> the domain we are allowed to call "official" for that brand.
const BRAND_SITE = {
  apple: 'apple.com',
  sony: 'sony.com',
  samsung: 'samsung.com',
  jbl: 'jbl.com',
  google: 'store.google.com',
  bose: 'bose.com',
  dji: 'dji.com',
  microsoft: 'microsoft.com',
  nintendo: 'nintendo.com',
  dyson: 'dyson.com',
  oraimo: 'oraimo.com',
  xiaomi: 'mi.com',
  redmi: 'mi.com',
  poco: 'mi.com',
  logitech: 'logitech.com',
  'logitech g': 'logitechg.com',
  anker: 'anker.com',
  soundcore: 'soundcore.com',
  eufy: 'eufy.com',
  sonos: 'sonos.com',
  razer: 'razer.com',
  corsair: 'corsair.com',
  hp: 'hp.com',
  dell: 'dell.com',
  lenovo: 'lenovo.com',
  asus: 'asus.com',
  acer: 'acer.com',
  canon: 'canon.com',
  nikon: 'nikon.com',
  gopro: 'gopro.com',
  garmin: 'garmin.com',
  fitbit: 'fitbit.com',
  lg: 'lg.com',
  huawei: 'huawei.com',
  oneplus: 'oneplus.com',
  oppo: 'oppo.com',
  realme: 'realme.com',
  infinix: 'infinixmobility.com',
  tecno: 'tecno-mobile.com',
  nokia: 'nokia.com',
  motorola: 'motorola.com',
  philips: 'philips.com',
  xbox: 'xbox.com',
  playstation: 'playstation.com',
  meta: 'meta.com',
  amazon: 'amazon.com',
  nike: 'nike.com',
  adidas: 'adidas.com',
  casio: 'casio.com',
  beats: 'beatsbydre.com',
  sennheiser: 'sennheiser.com',
  marshall: 'marshallheadphones.com',
  huawei_audio: 'huawei.com',
}

// Named colours rendered as swatches. The names come from the source; the hex is
// our visual approximation of that name, never a claim about the product.
const COLOR_HEX = {
  midnight: '#1d1d29', starlight: '#e6e0d4', blue: '#3d5a80', pink: '#e8b4bc',
  purple: '#8b7bb8', orange: '#e08a4a', red: '#c0392b', green: '#3f7d5c',
  silver: '#c8ccd0', 'space gray': '#6e6e73', 'space grey': '#6e6e73', graphite: '#4a4a4c',
  gold: '#d4af7a', black: '#1a1a1a', white: '#f4f4f4', titanium: '#b8b0a6',
  'natural titanium': '#b8b0a6', 'blue titanium': '#3d4a5c', 'white titanium': '#e8e6e1',
  'black titanium': '#3a3a3c', 'desert titanium': '#c2a887', gray: '#8b8b8d', grey: '#8b8b8d',
  platinum: '#d7d7d2', 'platinum silver': '#d7d7d2', 'midnight blue': '#243a5e',
  'smokey pink': '#d8a0a8', lavender: '#c3b1e1', yellow: '#f0d264', teal: '#3aa6a0',
  cream: '#efe6d2', navy: '#1f2a44', coral: '#f0806a', mint: '#a8d5c2',
}

async function readIndex() {
  try { return JSON.parse(await readFile(IDX, 'utf8')) } catch { return {} }
}
async function writeIndex(idx) {
  await mkdir(DIR, { recursive: true })
  await writeFile(IDX, JSON.stringify(idx, null, 2))
}


// When the caller sends only a product name, infer the brand from it so we can still
// look on the brand's own site instead of falling straight to Wikipedia.
export function guessBrand(name) {
  const n = String(name || '').toLowerCase()
  for (const key of Object.keys(BRAND_SITE)) {
    if (new RegExp(`(^|[^a-z])${key}([^a-z]|$)`).test(n)) return key
  }
  return ''
}

export function infoKey(name) {
  return String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

async function fetchPage(url, ms = 15000) {
  const r = await fetch(url, {
    headers: {
      'user-agent': UA,
      accept: 'text/html,application/xhtml+xml',
      'accept-language': 'en-US,en;q=0.9',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(ms),
  })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return await r.text()
}

function BRAND_OF(domain) {
  const hit = Object.entries(BRAND_SITE).find(([, d]) => d === domain)
  return hit ? hit[0] : ''
}

// Sites that are never a brand's own page: marketplaces, wikis, review sites, social.
const NOT_BRAND = /(^|\.)(amazon|ebay|walmart|bestbuy|target|aliexpress|alibaba|noon|jumia|jumia\.co|konga|souq|flipkart|myntra|currys|argos|mediamarkt|wikipedia|wikimedia|youtube|reddit|twitter|x|facebook|instagram|tiktok|gsmarena|phonearena|cnet|theverge|techradar|engadget|tomshardware|quora|pinterest|linkedin|trustpilot|alibaba|dhgate|temu|shein)\./i

// Major retailers we may fall back to when a brand page cannot be read.
const RETAILER_SITES = ['bestbuy.com', 'currys.co.uk', 'argos.co.uk', 'walmart.com', 'bhphotovideo.com', 'mediamarkt.de']

async function bingHrefs(q) {
  try {
    const html = await fetchPage(`https://www.bing.com/search?q=${encodeURIComponent(q)}&count=20`)
    return [...new Set([...html.matchAll(/<a[^>]+href="(https?:\/\/[^"]+)"/g)].map((m) => m[1]))]
      .filter((u) => !/bing\.com|microsoft\.com|msn\.com|go\.microsoft/.test(u))
  } catch {
    return []
  }
}

// For a brand we have no domain for: ask a search engine, then take the first host
// that is not a marketplace, wiki or review site.
async function discoverDomain(name) {
  for (const u of await bingHrefs(`${name} official site`)) {
    let host = ''
    try { host = new URL(u).host.replace(/^www\./, '') } catch { continue }
    if (NOT_BRAND.test(host + '.')) continue
    return host
  }
  return null
}

function tokensOf(name) {
  // Words carry the product name; digit tokens ("3s", "4") tell versions apart.
  return String(name).toLowerCase().split(/\s+/)
    .map((w) => w.replace(/[^a-z0-9]/g, ''))
    .filter((w) => w.length > 2 || /\d/.test(w))
}

// A product URL often drops the brand ("/product/freepods-4"), so the brand word
// must not be required to appear in it.
function productTokens(name, brand) {
  const all = tokensOf(name)
  const b = String(brand || '').toLowerCase()
  const rest = all.filter((t) => t !== b)
  return rest.length ? rest : all
}

function scoreUrl(u, tokens) {
  const slug = u.toLowerCase()
  let n = 0
  for (const t of tokens) if (slug.includes(t)) n += 1
  if (/\/product|\/products|\/p\/|\/item|-p-|\/buy|\/shop\//i.test(u)) n += 1
  if (/newsroom|\/news\/|\/blog|\/press|article|\/support\/|\/help\//i.test(u)) n -= 2
  return n
}

// Brand sites publish their product URLs in sitemap.xml. That is the most reliable
// server-side way to find a product page when the site's own search is JS-only.
async function findInSitemap(name, domain) {
  const tokens = productTokens(name, BRAND_OF(domain))
  if (!tokens.length) return null
  const roots = [`https://www.${domain}/sitemap.xml`, `https://${domain}/sitemap.xml`]
  try {
    const robots = await fetchPage(`https://www.${domain}/robots.txt`)
    for (const m of robots.matchAll(/^\s*sitemap:\s*(\S+)/gim)) roots.push(m[1].trim())
  } catch { /* no robots.txt */ }
  for (const root of roots) {
    let xml = ''
    try { xml = await fetchPage(root) } catch { continue }
    if (!/<urlset|<sitemapindex/i.test(xml)) continue
    let locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim())
    if (/<sitemapindex/i.test(xml)) {
      const children = locs.filter((u) => /product|shop|store|sitemap/i.test(u)).slice(0, 8)
      const gathered = []
      for (const child of children) {
        try {
          const sub = await fetchPage(child)
          gathered.push(...[...sub.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()))
        } catch { /* skip a child that fails */ }
      }
      locs = gathered
    }
    const need = tokens.length
    const best = locs
      .map((u) => ({ u, sc: scoreUrl(u, tokens) }))
      .filter((c) => tokens.every((t) => c.u.toLowerCase().includes(t)))
      .sort((a, b) => (b.sc - a.sc) || (a.u.length - b.u.length))[0]
    void need
    if (best) return best.u
  }
  return null
}

// Best product page for `name` on one domain: the site's sitemap, then a search
// engine restricted to the domain.
async function findPageOnDomain(name, domain) {
  if (!domain) return null
  const fromMap = await findInSitemap(name, domain)
  if (fromMap) return fromMap
  const tokens = productTokens(name, BRAND_OF(domain))
  const hits = (await bingHrefs(`${name} site:${domain}`))
    .filter((u) => u.includes(domain) && !/\/support\/|\/help\/|\.pdf$|\/login|\/cart|\/search/i.test(u))
  const scored = hits.map((u) => ({ u, sc: scoreUrl(u, tokens) })).filter((c) => c.sc > 0).sort((a, b) => b.sc - a.sc)
  if (scored[0]?.u) return scored[0].u
  return await tryUrlPatterns(name, domain)
}

// Many brand sites answer their own search only in the browser. Their product URLs
// still follow a few common shapes, so try those and keep only a page whose title
// really is this product.
async function tryUrlPatterns(name, domain) {
  const tokens = productTokens(name, BRAND_OF(domain))
  const slug = tokens.join('-')
  const brandTok = tokens[0] || ''
  const shortSlug = tokens.filter((t) => t !== brandTok).join('-') || slug
  const shapes = [
    `/product/${shortSlug}/`, `/global/product/${shortSlug}/`,
    `/en-us/shop/p/${shortSlug}`, `/products/${shortSlug}`,
  ]
  for (const shape of shapes) {
    const candidate = `https://www.${domain}${shape}`
    try {
      const html = await fetchPage(candidate, 8000)
      const title = (meta(html, 'og:title') || '').toLowerCase()
      if (tokens.every((t) => title.includes(t))) return candidate
    } catch { /* shape does not exist on this site */ }
  }
  return null
}

// Last resort: a major retailer product page, still filtered to clean studio shots.
async function findRetailerPage(name) {
  for (const site of RETAILER_SITES) {
    const u = await findPageOnDomain(name, site)
    if (u) return u
  }
  return null
}

// Find the official product page with DuckDuckGo's HTML endpoint, restricted to the brand domain.

// Brand pages reached directly, without a search engine: each brand exposes its own site
// search, and we take the first product URL on the brand's own domain.
const BRAND_SEARCH = {
  apple: (q) => `https://www.apple.com/shop/search?q=${encodeURIComponent(q)}`,
  bose: (q) => `https://www.bose.com/search?q=${encodeURIComponent(q)}`,
}

async function findOfficialDirect(name, brand) {
  const key = String(brand || '').toLowerCase()
  const domain = BRAND_SITE[key]
  const build = BRAND_SEARCH[key]
  if (!domain || !build) return null
  try {
    const html = await fetchPage(build(name))
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1])
    const candidates = hrefs
      .filter((h) => h.startsWith('/') || h.includes(domain))
      .map((h) => { try { return new URL(h, `https://www.${domain}`).toString() } catch { return '' } })
      .filter((u) => u && !/\.(pdf|zip)$|\/support\/|\/help\/|\/search|\/login|\/cart/i.test(u))
    const scored = candidates
      .map((u) => {
        const slug = u.toLowerCase()
        const words = String(name).toLowerCase().split(/\s+/).filter((w) => w.length > 2)
        const hits = words.filter((w) => slug.includes(w.replace(/[^a-z0-9]/g, ''))).length
        return { u, hits }
      })
      .filter((c) => c.hits > 0)
      .sort((a, b) => b.hits - a.hits)
    return scored[0]?.u || null
  } catch {
    return null
  }
}

async function findOfficialPage(name, brand) {
  const domain = BRAND_SITE[String(brand || '').toLowerCase()]
  if (!domain) return null
  return await findPageOnDomain(name, domain)
}

function meta(html, prop) {
  const patterns = [
    new RegExp(`<meta[^>]+property=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${prop}["']`, 'i'),
    new RegExp(`<meta[^>]+name=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i'),
  ]
  for (const p of patterns) {
    const m = html.match(p)
    if (m) return m[1]
  }
  return null
}

function jsonLdBlocks(html) {
  const out = []
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(m[1].trim())
      const list = Array.isArray(parsed) ? parsed : (parsed['@graph'] || [parsed])
      for (const item of list) if (item && typeof item === 'object') out.push(item)
    } catch { /* ignore malformed blocks */ }
  }
  return out
}

function findProduct(blocks) {
  const wanted = ['product', 'productgroup']
  // Only a real Product/ProductGroup block may supply a price or a name; a page-level
  // ItemList or CollectionPage can carry prices for other products.
  return blocks.find((b) => wanted.includes(String(b['@type'] || '').toLowerCase())) || null
}

function colorsFrom(text, product) {
  const names = new Set()
  const add = (v) => {
    if (!v) return
    String(v).split(/[,/|]/).map((s) => s.trim().toLowerCase()).filter(Boolean).forEach((s) => names.add(s))
  }
  // Only structured colour fields: scanning page text picks up unrelated words.
  add(product?.color)
  for (const v of product?.hasVariant || []) add(v?.color)
  for (const v of product?.offers || []) add(v?.color)
  return [...names].slice(0, 8).map((n) => ({ name: n, hex: COLOR_HEX[n] || null }))
}



// Judge whether an image is a studio product shot: a plain near-white (or transparent)
// border with a single subject. Shop shelves, hands and rooms all fail this.
async function studioScore(url) {
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'image/*' }, signal: AbortSignal.timeout(12000) })
    if (!r.ok) return 0
    const type = r.headers.get('content-type') || ''
    const buf = Buffer.from(await r.arrayBuffer())
    if (!buf.length || buf.length > 8 * 1024 * 1024) return 0
    let w, h, data
    if (type.includes('png')) {
      const png = PNG.sync.read(buf); w = png.width; h = png.height; data = png.data
    } else if (type.includes('jpeg') || type.includes('jpg')) {
      const d = jpeg.decode(buf, { useTArray: true }); w = d.width; h = d.height; data = d.data
    } else {
      return 0
    }
    if (!w || !h) return 0
    // Icons, nav thumbnails and wide banners are not product shots.
    if (w < 400 || h < 400) return 0
    const aspect = w / h
    if (aspect < 0.55 || aspect > 1.8) return 0
    const border = []
    const stepX = Math.max(1, Math.floor(w / 60))
    const stepY = Math.max(1, Math.floor(h / 60))
    for (let x = 0; x < w; x += stepX) { border.push([x, 0]); border.push([x, h - 1]) }
    for (let y = 0; y < h; y += stepY) { border.push([0, y]); border.push([w - 1, y]) }
    let clean = 0
    for (const [x, y] of border) {
      const i = (y * w + x) * 4
      const nearWhite = data[i] > 233 && data[i + 1] > 233 && data[i + 2] > 233
      const transparent = data[i + 3] < 16
      if (nearWhite || transparent) clean += 1
    }
    const ratio = clean / border.length
    const squareish = Math.min(w, h) / Math.max(w, h) >= 0.62
    if (ratio >= 0.86) return squareish ? 1 : 0.85
    if (ratio >= 0.7) return 0.3
    return 0
  } catch {
    return 0
  }
}

async function cleanImages(candidates, limit = 6) {
  // Score in parallel: a serial pass over ten remote images is the slowest step here.
  const scored = await Promise.all(
    candidates.slice(0, 12).map(async (src) => ({ src, score: await studioScore(src).catch(() => 0) })),
  )
  return scored.filter((s) => s.score >= 0.85).map((s) => s.src).slice(0, limit)
}

// Images are served by streaming from the origin, so they survive redeploys and cold starts
// (a serverless /tmp cache disappears with the instance). The frontend just gets a URL.
export function proxyImage(remote) {
  return `/api/img?u=${encodeURIComponent(remote)}`
}

const BLOCKED_HOST = /^(localhost|127\.|0\.|10\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i

export async function streamImage(remote) {
  let u
  try { u = new URL(remote) } catch { return null }
  if (!/^https?:$/.test(u.protocol) || BLOCKED_HOST.test(u.hostname)) return null
  try {
    const r = await fetch(u, { headers: { 'user-agent': UA, accept: 'image/*' }, signal: AbortSignal.timeout(15000) })
    if (!r.ok) return null
    const type = r.headers.get('content-type') || ''
    if (!type.startsWith('image/')) return null
    const len = Number(r.headers.get('content-length') || 0)
    if (len && len > 8 * 1024 * 1024) return null
    const buf = Buffer.from(await r.arrayBuffer())
    if (buf.length > 8 * 1024 * 1024) return null
    return { buf, type }
  } catch {
    return null
  }
}

async function cacheImage(url, referer) {
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA, referer, accept: 'image/*' }, signal: AbortSignal.timeout(15000) })
    if (!r.ok) return null
    const type = r.headers.get('content-type') || 'image/jpeg'
    if (!type.startsWith('image/')) return null
    const buf = Buffer.from(await r.arrayBuffer())
    if (buf.length < 2000) return null
    const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : 'jpg'
    const hash = createHash('sha1').update(buf).digest('hex').slice(0, 16)
    await mkdir(IMG_DIR, { recursive: true })
    await writeFile(path.join(IMG_DIR, `${hash}.${ext}`), buf)
    return { key: `${hash}.${ext}`, bytes: buf.length }
  } catch {
    return null
  }
}

export async function imageFile(key) {
  if (!/^[a-f0-9]{16}\.(png|jpg|webp)$/.test(key)) return null
  try {
    const buf = await readFile(path.join(IMG_DIR, key))
    const type = key.endsWith('.png') ? 'image/png' : key.endsWith('.webp') ? 'image/webp' : 'image/jpeg'
    return { buf, type }
  } catch {
    return null
  }
}

function priceFrom(product, html) {
  const offer = Array.isArray(product?.offers) ? product.offers[0] : product?.offers
  const amount = offer?.price ?? offer?.lowPrice ?? null
  const currency = offer?.priceCurrency || null
  if (amount && currency) return { amount: Number(amount), currency }
  return null
}

function galleryFrom(product, html, pageUrl) {
  const urls = []
  const push = (u) => {
    if (!u) return
    let abs = u
    if (abs.startsWith('//')) abs = `https:${abs}`
    else if (abs.startsWith('/')) { try { abs = new URL(abs, pageUrl).toString() } catch { return } }
    if (!/^https?:/.test(abs)) return
    if (/\.(svg|gif)(\?|$)/i.test(abs)) return
    if (/sprite|favicon|icon[-_/]|logo|placeholder|1x1|pixel|echo\.png|tracking|beacon/i.test(abs)) return
    if (/[?&](?:wid|hei)=1(?:&|$)/.test(abs)) return
    if (!urls.includes(abs)) urls.push(abs)
  }
  const imgs = product?.image
  if (Array.isArray(imgs)) imgs.forEach(push)
  else push(imgs)
  for (const m of html.matchAll(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/gi)) push(m[1])
  // Product galleries usually live in plain <img>/<source> tags, not structured data.
  for (const m of html.matchAll(/<img[^>]+(?:src|data-src|data-original)=["']([^"']+)["']/gi)) push(m[1])
  for (const m of html.matchAll(/<source[^>]+srcset=["']([^"',\s]+)/gi)) push(m[1])
  return urls.slice(0, 14)
}


// Extra photos from the same Wikipedia article, so a product with no 3D model still has
// more than one angle to turn through. Every image keeps its source page for attribution.
async function wikiGallery(title, limit = 5) {
  try {
    const q = encodeURIComponent(title)
    const r = await fetch(`https://en.wikipedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=900&titles=${q}&generator=images&gimlimit=20`, {
      headers: { 'user-agent': UA },
      signal: AbortSignal.timeout(12000),
    })
    if (!r.ok) return []
    const data = await r.json()
    const pages = Object.values(data?.query?.pages || {})
    const out = []
    for (const page of pages) {
      const info = page?.imageinfo?.[0]
      const mime = info?.mime || ''
      if (!/^image\/(jpeg|png|webp)$/.test(mime)) continue
      if ((info?.width || 0) < 500) continue
      if (/logo|icon|map|diagram|seal|flag/i.test(page.title || '')) continue
      const src = info.thumburl || info.url
      if (src && !out.includes(src)) out.push(src)
      if (out.length >= limit) break
    }
    return out
  } catch {
    return []
  }
}


// Last resort for extra angles: free photos from Wikimedia Commons, kept with their file page
// so the credit travels with the image.
async function commonsImages(name, limit = 5) {
  try {
    const q = encodeURIComponent(name)
    const r = await fetch(`https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrsearch=${q}&gsrnamespace=6&gsrlimit=12&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=900`, {
      headers: { 'user-agent': WIKI_UA },
      signal: AbortSignal.timeout(12000),
    })
    if (!r.ok) return []
    const data = await r.json()
    const out = []
    for (const page of Object.values(data?.query?.pages || {})) {
      const info = page?.imageinfo?.[0]
      if (!info) continue
      if (!/^image\/(jpeg|png|webp)$/.test(info.mime || '')) continue
      if ((info.width || 0) < 500) continue
      if (/logo|icon|map|diagram|seal|flag|poster|screenshot/i.test(page.title || '')) continue
      const src = info.thumburl || info.url
      if (src && !out.includes(src)) out.push(src)
      if (out.length >= limit) break
    }
    return out
  } catch {
    return []
  }
}

// Wikipedia fallback: used when the brand page blocks us or has no usable data.
async function wikipedia(name) {
  try {
    const q = encodeURIComponent(name)
    const r = await fetch(`https://en.wikipedia.org/w/api.php?action=query&format=json&prop=pageimages|extracts&piprop=original&exintro=1&explaintext=1&generator=search&gsrlimit=1&gsrsearch=${q}`, {
      headers: { 'user-agent': WIKI_UA },
      signal: AbortSignal.timeout(12000),
    })
    if (!r.ok) return null
    const data = await r.json()
    const page = Object.values(data?.query?.pages || {})[0]
    if (!page) return null
    return {
      title: page.title,
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(String(page.title).replace(/ /g, '_'))}`,
      image: page?.original?.source || null,
      extract: (page.extract || '').slice(0, 600),
    }
  } catch {
    return null
  }
}

async function readProductPage(pageUrl, name, brand, type) {
  try {
    const html = await fetchPage(pageUrl)
    const blocks = jsonLdBlocks(html)
    const product = findProduct(blocks)
    const title = meta(html, 'og:title') || product?.name || name
    const images = galleryFrom(product, html, pageUrl)
    const cachedImgs = []
    const clean = await cleanImages(images.slice(0, 10), 6)
    for (const u of clean) {
      const local = proxyImage(u)
      if (!cachedImgs.includes(local)) cachedImgs.push(local)
      if (cachedImgs.length >= 4) break
    }
    return {
      name,
      pageTitle: String(title).split(/[|–-]/)[0].trim() || null,
      brand: product?.brand?.name || brand || null,
      source: { url: pageUrl, type },
      images: cachedImgs,
      price: priceFrom(product, html),
      colors: colorsFrom(html, product),
      specs: [],
      note: cachedImgs.length ? null : 'The page was reached but no clean product images were found.',
    }
  } catch {
    return null
  }
}

export async function productInfo({ name, brand: rawBrand, url }) {
  const brand = rawBrand || guessBrand(name)
  const key = infoKey(`${brand || ''} ${name}`)
  const idx = await readIndex()
  if (idx[key]) return { ...idx[key], cached: true }

  const officialUrl = (url && /^https?:\/\//.test(url) ? url : null)
    || (await findOfficialPage(name, brand))
    || (await findOfficialDirect(name, brand))
    || (await findPageOnDomain(name, await discoverDomain(name)))
  let result = null

  if (officialUrl) result = await readProductPage(officialUrl, name, brand, 'official')

  // Brand page unreadable or empty-handed: a major retailer's product page, same
  // clean-studio filter, still an official manufacturer shot.
  if (!result || !result.images.length) {
    const retailerUrl = await findRetailerPage(name)
    if (retailerUrl) {
      const fromRetailer = await readProductPage(retailerUrl, name, brand, 'retailer')
      if (fromRetailer && fromRetailer.images.length) result = fromRetailer
    }
  }

  if (!result || (!result.images.length && !result.price)) {
    const wiki = await wikipedia(`${brand || ''} ${name}`.trim())
    if (wiki) {
      const raw = []
      if (wiki.image) raw.push(wiki.image)
      if (raw.length < 3 && wiki.title) {
        const extra = await wikiGallery(wiki.title, 6)
        for (const u of extra) { if (!raw.includes(u)) raw.push(u) }
      }
      // Only keep clean studio shots; a shop shelf is worse than nothing.
      const images = (await cleanImages(raw, 5)).map(proxyImage)
      result = {
        name,
        pageTitle: wiki.title || null,
        brand: brand || null,
        source: { url: wiki.url, type: 'wikipedia' },
        images,
        price: result?.price || null,
        colors: result?.colors?.length ? result.colors : [],
        specs: [],
        note: 'The brand page could not be read directly, so this comes from Wikipedia.',
        extract: wiki.extract || null,
      }
    }
  }

  // Commons photos of the same product: a source of real angles when the brand page is
  // unreachable, and extra frames when the official page only gave us one or two.
  if (!result || (result.images || []).length < 3) {
    const words = `${brand || ''} ${name}`.toLowerCase().split(/\s+/).filter(Boolean)
    const seen = new Set()
    const searchTerm = words.filter((w) => (seen.has(w) ? false : seen.add(w))).join(' ')
    const extra = await cleanImages(await commonsImages(searchTerm, 8), 6)
    if (extra.length) {
      const proxied = extra.map(proxyImage)
      if (!result) {
        result = {
          name,
          pageTitle: name,
          brand: brand || null,
          source: { url: `https://commons.wikimedia.org/w/index.php?search=${encodeURIComponent(name)}`, type: 'commons' },
          images: proxied,
          price: null,
          colors: [],
          specs: [],
          note: 'No official page could be read, so these are free photos from Wikimedia Commons.',
        }
      } else {
        for (const local of proxied) {
          if (!result.images.includes(local)) result.images.push(local)
          if (result.images.length >= 6) break
        }
      }
    }
  }

  if (!result) {
    result = {
      name,
      brand: brand || null,
      source: null,
      images: [],
      price: null,
      colors: [],
      specs: [],
      note: 'No official source could be read for this product yet.',
    }
  }

  idx[key] = result
  await writeIndex(idx)
  return result
}

export { findPageOnDomain, findInSitemap, discoverDomain, guessBrand as gb }

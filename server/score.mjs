// Same rules the frontend uses, applied to live Sketchfab results.
export function normalize(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff ]+/g, ' ').replace(/\s+/g, ' ').trim()
}

export function nameMatch(query, name) {
  const q = normalize(query)
  const n = normalize(name)
  if (!q || !n) return 0
  if (n === q) return 1
  if (n.includes(q) || q.includes(n)) return 0.85
  const qTokens = q.split(' ').filter(Boolean)
  const nTokens = new Set(n.split(' '))
  const hits = qTokens.filter((t) => nTokens.has(t)).length
  return qTokens.length ? (hits / qTokens.length) * 0.7 : 0
}

// Hard gate: a 3D model may only represent a product when its own title carries the
// product's full model name and the brand. Close is not enough - a wrong product on
// screen is worse than no model at all.
const GENERIC = new Set(['the', 'and', 'for', 'with', 'new', 'pro', 'plus', 'series'])
// Titles that describe a copy, a lookalike or an accessory of the product, not the product.
const FAKE = ['alike', 'like ', 'similar', 'style ', 'compatible', 'replica', 'clone', 'knockoff', 'stand for', 'case for', 'holder', 'low poly', 'concept', 'fan art', 'cover', 'sleeve', 'skin', 'protector', 'bumper', 'wallpaper', 'icon', 'stand ', 'dock']
// A model number (15, s24, wh-1000xm5, emberton ii) is what tells two products of the
// same brand apart, so it has to appear in the model's own title too.
const ROMAN = new Set(['ii', 'iii', 'iv', 'v'])
export function modelTokens(q) {
  return normalize(q).split(' ').filter((t) => /\d/.test(t) || ROMAN.has(t))
}

const LINE = ['pro', 'air', 'se', 'lite', 'fe', 'note', 'fold', 'flip']
const hasWord = (hay, word) => new RegExp(`(^| )${String(word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( |$)`).test(hay)

export function strictMatch(query, brand, candidateName) {
  const q = normalize(query)
  const n = normalize(candidateName)
  if (!q || !n) return false
  if (FAKE.some((w) => ` ${n} `.includes(w))) return false
  const b = normalize(brand)
  const brandToken = b ? b.split(' ')[0] : ''
  if (brandToken && brandToken.length > 2 && !hasWord(n, brandToken)) return false
  // Same product line only: a line word (pro / air / se / lite / fe) on the model but not
  // on the product means a different device, however well the rest of the name matches.
  const qWords = new Set(q.split(' '))
  const nWords = new Set(n.split(' '))
  for (const w of LINE) {
    if (nWords.has(w) && !qWords.has(w)) return false
  }
  // Word boundaries matter: "apple watch se" must not match "apple watch series 10".
  if (hasWord(n, q)) return true
  const qTokens = q.split(' ').filter((t) => t && !GENERIC.has(t))
  if (!qTokens.length) return false
  const nTokens = new Set(n.split(' '))
  if (!qTokens.every((t) => nTokens.has(t))) return false
  // Every digit-bearing / roman token must be present, so "iPad Air 11" can never be
  // served by "iPad Pro" and "Xiaomi 14" can never be served by an iPhone.
  const nums = modelTokens(q)
  if (!nums.every((t) => hasWord(n, t))) return false
  // Same product line only. A size suffix (max / plus / ultra / mini) may differ - it is
  // the same device in another size - but the line word itself (pro / air / se / lite / fe)
  // has to be on both sides, so "iPad Air" can never be served by "iPad Pro".
    return true
}

const FINISHES = ['black','blue','deep blue','deep-blue','titanium','silver','gold','white','green','purple','graphite','natural','pink','red','grey','gray','midnight','starlight','desert']

const BRANDS = ['apple','samsung','sony','bose','jbl','sonos','anker','soundcore','xiaomi','redmi','oneplus','nothing','huawei','honor','oppo','vivo','google','pixel','garmin','amazfit','canon','nikon','fujifilm','panasonic','lumix','gopro','dji','lg','tcl','hisense','philips','dyson','roborock','asus','dell','lenovo','hp','microsoft','surface','marshall','sennheiser','beats','harmon kardon','tribit','keychron','ugreen','steam','nintendo','playstation','xbox']

// The brand a product name carries, so the 3D gate can require it in the model title.
export function deriveBrand(name) {
  const n = normalize(name)
  return BRANDS.find((b) => n.includes(b)) || ''
}

export function faceScore(faces) {
  if (!faces) return 0.4
  // Sweet spot for a phone browser: detailed enough to look real, small enough to load fast.
  if (faces >= 4000 && faces <= 45000) return 1
  if (faces < 4000) return 0.6 + (faces / 4000) * 0.4
  if (faces <= 90000) return 1 - ((faces - 45000) / 45000) * 0.35
  if (faces <= 200000) return 0.65 - ((faces - 90000) / 110000) * 0.45
  return 0.12
}

// Rough download weight from face count (~480 bytes per face after compression).
export function estBytes(faces) {
  return Math.round((faces || 0) * 480)
}

export function scoreCandidate(c, query) {
  const name = nameMatch(query, `${c.name} ${(c.tags || []).join(' ')}`)
  const faces = faceScore(c.faces)
  const likes = Math.min(1, Math.log10((c.likes || 0) + 1) / 2.2)
  const license = c.license && /cc|creative|public/i.test(c.license) ? 1 : c.license ? 0.5 : 0.6
  const pbr = c.pbr === false ? 0 : 1
  // A model whose title names the finish is usually the textured retail model,
  // not a plain clay stand-in, so it reads better as the product on screen.
  const finish = FINISHES.some((w) => normalize(String(c.name || '')).includes(w)) ? 1 : 0
  return name * 0.5 + faces * 0.18 + likes * 0.14 + license * 0.1 + pbr * 0.08 + finish * 0.09
}

export function rank(query, candidates) {
  return candidates
    .map((c) => ({ ...c, score: scoreCandidate(c, query) }))
    .filter((c) => c.score > 0.3)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
}

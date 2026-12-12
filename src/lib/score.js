import { CATALOG } from './catalog.js'

// Shared candidate scoring: name match, face-count fit, likes, license, PBR.
// The backend runs the same rules against live Sketchfab results.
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
  const nTokens = new Set(n.split(' ').flatMap((t) => [t, t.replace(/s$/, '')]))
  const hits = qTokens.filter((t) => nTokens.has(t)).length
  return qTokens.length ? (hits / qTokens.length) * 0.7 : 0
}

export function faceScore(faces) {
  if (!faces) return 0.4
  if (faces >= 20000 && faces <= 300000) return 1
  if (faces < 20000) return 0.55 + (faces / 20000) * 0.45
  if (faces <= 600000) return 1 - (faces - 300000) / 600000
  return 0.15
}

export function scoreCandidate(c, query) {
  const name = nameMatch(query, `${c.name} ${(c.tags || []).join(' ')}`)
  const faces = faceScore(c.faces)
  const likes = Math.min(1, Math.log10((c.likes || 0) + 1) / 2.2)
  const license = c.license && /cc|creative|public/i.test(c.license) ? 1 : c.license ? 0.5 : 0.6
  const pbr = c.pbr === false ? 0 : 1
  return name * 0.5 + faces * 0.18 + likes * 0.14 + license * 0.1 + pbr * 0.08
}

const GENERIC = new Set(['the', 'and', 'for', 'with', 'new', 'pro', 'plus', 'series'])
const FAKE = ['alike', 'like ', 'similar', 'style ', 'compatible', 'replica', 'clone', 'knockoff', 'stand for', 'case for', 'holder', 'low poly', 'concept', 'fan art', 'cover', 'sleeve', 'skin', 'protector', 'bumper', 'wallpaper', 'icon', 'stand ', 'dock']
const ROMAN = new Set(['ii', 'iii', 'iv', 'v'])
const LINE = ['pro', 'air', 'se', 'lite', 'fe', 'note', 'fold', 'flip']
const BRANDS = ['apple', 'samsung', 'sony', 'bose', 'jbl', 'sonos', 'anker', 'soundcore', 'xiaomi', 'redmi', 'oneplus', 'nothing', 'huawei', 'honor', 'oppo', 'vivo', 'google', 'pixel', 'garmin', 'amazfit', 'canon', 'nikon', 'fujifilm', 'panasonic', 'lumix', 'gopro', 'dji', 'lg', 'tcl', 'hisense', 'philips', 'dyson', 'roborock', 'asus', 'dell', 'lenovo', 'hp', 'microsoft', 'surface', 'marshall', 'sennheiser', 'beats', 'harmon kardon', 'tribit', 'keychron', 'ugreen', 'steam', 'nintendo', 'playstation', 'xbox']

export function deriveBrand(name) {
  const n = normalize(name)
  return BRANDS.find((b) => n.includes(b)) || ''
}

// A model may only stand in for a product when its own title carries the brand, the model
// number and the same product line. Close is not enough: a wrong product on screen is worse
// than no model at all, so anything doubtful returns false.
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
  const nums = q.split(' ').filter((t) => /\d/.test(t) || ROMAN.has(t))
  if (!nums.every((t) => hasWord(n, t))) return false
  return true
}

export function localSearch(query) {
  const q = String(query || '').trim()
  if (!q) return []
  // The demo catalogue is a last-resort local list, so it gets the same hard gate as the
  // live search: no candidate may survive on score alone.
  return CATALOG.map((c) => ({ ...c, score: scoreCandidate(c, q) }))
    .filter((c) => strictMatch(q, deriveBrand(q), c.name))
    .filter((c) => c.score > 0.3)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((c) => ({ ...c, source: 'demo' }))
}

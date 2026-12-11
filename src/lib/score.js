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

export function localSearch(query) {
  const q = String(query || '').trim()
  if (!q) return []
  return CATALOG.map((c) => ({ ...c, score: scoreCandidate(c, q) }))
    .filter((c) => c.score > 0.3)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((c) => ({ ...c, source: 'demo' }))
}

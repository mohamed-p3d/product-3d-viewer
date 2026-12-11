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
  return name * 0.5 + faces * 0.18 + likes * 0.14 + license * 0.1 + pbr * 0.08
}

export function rank(query, candidates) {
  return candidates
    .map((c) => ({ ...c, score: scoreCandidate(c, query) }))
    .filter((c) => c.score > 0.3)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
}

import { rank, estBytes, strictMatch } from './score.mjs'

const API = 'https://api.sketchfab.com/v3'
const TOKEN = process.env.SKETCHFAB_TOKEN || ''

export const hasSketchfab = () => Boolean(TOKEN)

function pickThumb(thumbs) {
  const list = thumbs?.images || []
  const wanted = [512, 720, 1024, 256, 128]
  for (const w of wanted) {
    const hit = list.find((i) => i.width === w)
    if (hit) return hit.url
  }
  return list[0]?.url || null
}

export const upstream = { status: 0, at: 0, error: '' }

async function fetchOnce(q) {
  const url = `${API}/search?type=models&q=${encodeURIComponent(q)}&downloadable=true&archives_flavours=false&count=24`
  const r = await fetch(url, { headers: { Authorization: `Token ${TOKEN}` } })
  upstream.status = r.status
  upstream.at = Date.now()
  if (!r.ok) throw new Error(`Sketchfab search failed (${r.status})`)
  const data = await r.json()
  return (data.results || []).map((m) => ({
    id: m.uid,
    name: m.name,
    brand: m.user?.displayName || 'Sketchfab',
    thumb: pickThumb(m.thumbnails),
    faces: m.faceCount || 0,
    est: estBytes(m.faceCount || 0),
    likes: m.likeCount || 0,
    license: m.license?.label || m.license?.slug || '',
    pbr: m.isAgeRestricted === false,
    source: 'sketchfab',
    tags: (m.tags || []).map((t) => t.name),
    viewerUrl: m.viewerUrl,
    uid: m.uid,
  }))
}

// Sketchfab's own search is literal, so a product name alone often returns nothing even
// when the exact model exists. A few phrasings are tried and merged, then every candidate
// still has to pass the strict title gate.
export async function searchSketchfab(query, brand = '') {
  if (!TOKEN) return []
  const q0 = String(query || '').trim()
  const variants = [q0, `${q0} 3d model`, `${q0} 3d`]
  // Retail titles carry the brand, but Sketchfab uploads often drop it ("Era 300",
  // "Emberton II"). Searching the same product without the brand finds those, and the
  // strict gate still requires the brand in the model's own title.
  const b0 = String(brand || '').toLowerCase()
  if (b0 && q0.toLowerCase().startsWith(b0)) {
    const rest = q0.slice(b0.length).trim()
    if (rest.length > 2) variants.push(rest)
  }
  // Generation written as a word on the box and as a number on the upload, and the other
  // way round.
  variants.push(q0.replace(/\bii\b/gi, '2').replace(/\biii\b/gi, '3').replace(/\biv\b/gi, '4'))
  variants.push(q0.replace(/\b2\b/g, 'II').replace(/\b3\b/g, 'III'))
  const seen = new Map()
  for (const v of variants) {
    let list = []
    try {
      list = await fetchOnce(v)
    } catch (e) {
      upstream.error = String(e.message || e).slice(0, 80)
      continue
    }
    for (const c of list) if (!seen.has(c.uid)) seen.set(c.uid, c)
    // Enough strict matches already: stop paying for more requests.
    if ([...seen.values()].filter((c) => strictMatch(query, brand, `${c.name} ${(c.tags || []).join(' ')}`)).length >= 3) break
  }
  const candidates = [...seen.values()]
  // Only models whose own title names this exact product survive.
  const exact = candidates.filter((c) => strictMatch(query, brand, `${c.name} ${(c.tags || []).join(' ')}`))
  if (!exact.length) return []
  return rank(query, exact).map((c) => ({ ...c, url: `/api/model/${c.uid}` }))
}

export async function downloadGlb(uid) {
  if (!TOKEN) throw new Error('SKETCHFAB_TOKEN is not set')
  const r = await fetch(`${API}/models/${uid}/download`, { headers: { Authorization: `Token ${TOKEN}` } })
  if (!r.ok) throw new Error(`Sketchfab download failed (${r.status})`)
  const data = await r.json()
  const glb = data?.glb?.url || data?.gltf?.url
  if (!glb) throw new Error('No glTF/GLB archive for this model')
  const file = await fetch(glb)
  if (!file.ok) throw new Error(`Archive fetch failed (${file.status})`)
  return Buffer.from(await file.arrayBuffer())
}

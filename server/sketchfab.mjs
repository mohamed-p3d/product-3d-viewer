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

export async function searchSketchfab(query, brand = '') {
  if (!TOKEN) return []
  const url = `${API}/search?type=models&q=${encodeURIComponent(query)}&downloadable=true&archives_flavours=false&count=24`
  const r = await fetch(url, { headers: { Authorization: `Token ${TOKEN}` } })
  if (!r.ok) throw new Error(`Sketchfab search failed (${r.status})`)
  const data = await r.json()
  const candidates = (data.results || []).map((m) => ({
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

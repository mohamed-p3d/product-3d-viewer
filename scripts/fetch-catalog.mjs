import { readFile, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { rank } from '../server/score.mjs'

const TOKEN = (await readFile('/home/sandbox/.vault/sketchfab-api-token-8b1d5d/password', 'utf8')).trim()
const OUT = 'public/models'
const API = 'https://api.sketchfab.com/v3'

const PRODUCTS = [
  { id: 'airpods-pro-2', name: 'AirPods Pro 2', brand: 'Apple', query: 'AirPods Pro 2',
    tags: ['airpods', 'earbuds', 'apple', 'wireless', 'earphones', 'سماعات', 'إيربودز', 'لاسلكي'] },
  { id: 'sony-wh1000xm5', name: 'Sony WH-1000XM5', brand: 'Sony', query: 'Sony WH-1000XM5',
    tags: ['sony', 'headphones', 'wireless', 'noise cancelling', 'over-ear', 'سماعة', 'هيدفون'] },
  { id: 'iphone-15-pro', name: 'iPhone 15 Pro', brand: 'Apple', query: 'iPhone 15 Pro',
    tags: ['iphone', 'apple', 'phone', 'smartphone', 'موبايل', 'هاتف'] },
  { id: 'apple-watch-ultra', name: 'Apple Watch Ultra', brand: 'Apple', query: 'Apple Watch Ultra',
    tags: ['watch', 'apple', 'smartwatch', 'wearable', 'ساعة'] },
  { id: 'macbook-pro', name: 'MacBook Pro', brand: 'Apple', query: 'MacBook Pro',
    tags: ['macbook', 'laptop', 'apple', 'notebook', 'لابتوب', 'كمبيوتر'] },
  { id: 'jbl-speaker', name: 'JBL Portable Speaker', brand: 'JBL', query: 'JBL bluetooth speaker',
    tags: ['jbl', 'speaker', 'bluetooth', 'portable', 'audio', 'سبيكر', 'سماعة'] },
  { id: 'ps5-dualsense', name: 'PS5 DualSense Controller', brand: 'Sony', query: 'PS5 DualSense controller',
    tags: ['ps5', 'controller', 'dualsense', 'playstation', 'gaming', 'يد', 'دراع'] },
  { id: 'ipad-pro', name: 'iPad Pro', brand: 'Apple', query: 'iPad Pro',
    tags: ['ipad', 'tablet', 'apple', 'تابلت', 'ايباد'] },
  { id: 'airpods-max', name: 'AirPods Max', brand: 'Apple', query: 'AirPods Max',
    tags: ['airpods', 'max', 'apple', 'headphones', 'سماعة'] },
  { id: 'galaxy-s24', name: 'Samsung Galaxy S24', brand: 'Samsung', query: 'Samsung Galaxy S24',
    tags: ['samsung', 'galaxy', 'phone', 'smartphone', 'سامسونج', 'موبايل'] },
]

const MAX_BYTES = 26 * 1024 * 1024
const auth = { Authorization: `Token ${TOKEN}` }

async function search(q) {
  const r = await fetch(`${API}/search?type=models&q=${encodeURIComponent(q)}&downloadable=true&count=24`, { headers: auth })
  if (!r.ok) throw new Error(`search ${r.status}`)
  const d = await r.json()
  return (d.results || []).map((m) => ({
    uid: m.uid, name: m.name, faces: m.faceCount || 0, likes: m.likeCount || 0,
    license: m.license?.label || '', author: m.user?.displayName || '',
    thumb: (m.thumbnails?.images || []).sort((a, b) => Math.abs(a.width - 512) - Math.abs(b.width - 512))[0]?.url || null,
    viewerUrl: m.viewerUrl,
  }))
}

async function grab(uid) {
  const r = await fetch(`${API}/models/${uid}/download`, { headers: auth })
  if (!r.ok) return null
  const d = await r.json()
  const url = d?.glb?.url || d?.gltf?.url
  if (!url) return null
  const f = await fetch(url)
  if (!f.ok) return null
  const buf = Buffer.from(await f.arrayBuffer())
  return buf.length <= MAX_BYTES ? buf : null
}

await mkdir(OUT, { recursive: true })
await mkdir('public/thumbs', { recursive: true })
const out = []
for (const p of PRODUCTS) {
  try {
    const cands = rank(p.query, await search(p.query))
    let chosen = null
    for (const c of cands.slice(0, 4)) {
      if (c.faces < 15000) continue
      const buf = await grab(c.uid)
      if (!buf) continue
      const file = `${p.id}.glb`
      await writeFile(path.join(OUT, file), buf)
      let thumb = null
      if (c.thumb) {
        try {
          const t = await fetch(c.thumb)
          if (t.ok) {
            const tb = Buffer.from(await t.arrayBuffer())
            await writeFile(`public/thumbs/${p.id}.jpg`, tb)
            thumb = `/thumbs/${p.id}.jpg`
          }
        } catch {}
      }
      chosen = { ...c, file, bytes: buf.length, thumb }
      break
    }
    if (!chosen) { console.log(`MISS ${p.name}`); continue }
    out.push({
      id: p.id, name: p.name, brand: p.brand, url: `/models/${chosen.file}`,
      source: 'sketchfab', author: chosen.author, license: chosen.license,
      faces: chosen.faces, likes: chosen.likes, thumb: chosen.thumb,
      sketchfabName: chosen.name, viewerUrl: chosen.viewerUrl, tags: p.tags,
      mb: +(chosen.bytes / 1048576).toFixed(1),
    })
    console.log(`OK   ${p.name} <- "${chosen.name}" (${(chosen.bytes / 1048576).toFixed(1)}MB, ${chosen.faces} faces, ${chosen.license})`)
  } catch (e) {
    console.log(`ERR  ${p.name}: ${e.message}`)
  }
}
await writeFile('src/lib/catalog.json', JSON.stringify(out, null, 2))
console.log(`\n${out.length}/${PRODUCTS.length} products cached`)

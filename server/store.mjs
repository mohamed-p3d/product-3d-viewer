import { mkdir, readFile, writeFile, stat } from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'

const DIR = process.env.MODEL_DIR || (process.env.VERCEL ? path.join(os.tmpdir(), 'p3d-data') : './data')
const INDEX = path.join(DIR, 'index.json')

let indexCache = null

export function cacheKey(name) {
  return String(name || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, '-').replace(/^-|-$/g, '')
}

export async function loadIndex() {
  if (indexCache) return indexCache
  try {
    indexCache = JSON.parse(await readFile(INDEX, 'utf8'))
  } catch {
    indexCache = {}
  }
  return indexCache
}

export async function saveIndex() {
  await mkdir(DIR, { recursive: true })
  await writeFile(INDEX, JSON.stringify(indexCache, null, 2))
}

export async function getCached(query) {
  const idx = await loadIndex()
  const hit = idx[cacheKey(query)]
  if (!hit) return null
  const file = path.join(DIR, 'models', hit.file)
  try { await stat(file) } catch { return null }
  return { ...hit, file }
}

export async function putCached(query, record, bytes) {
  const idx = await loadIndex()
  await mkdir(path.join(DIR, 'models'), { recursive: true })
  const file = `${record.file || cacheKey(query) + '.glb'}`
  await writeFile(path.join(DIR, 'models', file), bytes)
  idx[cacheKey(query)] = { ...record, file, bytes: bytes.length, createdAt: new Date().toISOString() }
  await saveIndex()
  return idx[cacheKey(query)]
}

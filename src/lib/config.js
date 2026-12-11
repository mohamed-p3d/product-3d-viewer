let cached = null
export async function getConfig() {
  if (cached) return cached
  try {
    const r = await fetch('./config.json', { cache: 'no-store' })
    cached = r.ok ? await r.json() : {}
  } catch (e) {
    cached = {}
  }
  cached.apiBase = (cached.apiBase || '').replace(/\/$/, '')
  return cached
}

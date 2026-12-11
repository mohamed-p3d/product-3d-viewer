// Image-to-3D fallback. Meshy v2 image-to-3d with PBR textures.
const BASE = 'https://api.meshy.ai/openapi/v2'
const KEY = process.env.MESHY_API_KEY || ''
const TRIPO_KEY = process.env.TRIPO_API_KEY || ''

export const hasGenerator = () => Boolean(KEY || TRIPO_KEY)

const jobs = new Map()

export async function startGeneration({ query, images }) {
  if (!hasGenerator()) throw new Error('MESHY_API_KEY (or TRIPO_API_KEY) is not set')
  if (!images?.length) throw new Error('No source images supplied for image-to-3D')

  if (TRIPO_KEY && !KEY) return startTripo({ query, images })

  const r = await fetch(`${BASE}/image-to-3d`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      image_urls: images.slice(0, 4),
      enable_pbr: true,
      should_remesh: true,
      topology: 'triangle',
      target_polycount: 120000,
    }),
  })
  if (!r.ok) throw new Error(`Meshy create failed (${r.status}) ${await r.text()}`)
  const { result: jobId } = await r.json()
  jobs.set(jobId, { provider: 'meshy', query, createdAt: Date.now() })
  return { jobId, provider: 'meshy' }
}

async function startTripo({ query, images }) {
  const r = await fetch('https://api.tripo3d.ai/v2/openapi/task', {
    method: 'POST',
    headers: { Authorization: `Bearer ${TRIPO_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'image_to_model', file: { type: 'url', url: images[0] }, texture: true, pbr: true }),
  })
  if (!r.ok) throw new Error(`Tripo create failed (${r.status}) ${await r.text()}`)
  const data = await r.json()
  const jobId = data?.data?.task_id
  jobs.set(jobId, { provider: 'tripo', query, createdAt: Date.now() })
  return { jobId, provider: 'tripo' }
}

export async function pollGeneration(jobId) {
  const job = jobs.get(jobId)
  if (!job) throw new Error('Unknown job')

  if (job.provider === 'meshy') {
    const r = await fetch(`${BASE}/image-to-3d/${jobId}`, { headers: { Authorization: `Bearer ${KEY}` } })
    if (!r.ok) throw new Error(`Meshy poll failed (${r.status})`)
    const data = await r.json()
    const glb = data?.model_urls?.glb
    return { status: data.status, progress: data.progress || 0, glb, thumb: data?.thumbnail_url }
  }

  const r = await fetch(`https://api.tripo3d.ai/v2/openapi/task/${jobId}`, { headers: { Authorization: `Bearer ${TRIPO_KEY}` } })
  if (!r.ok) throw new Error(`Tripo poll failed (${r.status})`)
  const data = await r.json()
  const t = data?.data
  return { status: t?.status, progress: t?.progress || 0, glb: t?.output?.pbr_model || t?.output?.model }
}

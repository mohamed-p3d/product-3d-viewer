// Device capability tiers. One "mobile" flag is not enough: a flagship Android and a
// cheap one differ by an order of magnitude. Read the real signals once at load and
// pick a rendering tier; the runtime watchdog can still drop a tier afterwards.

const WEAK_GPU = /(adreno\s*[1-5]\d\d|adreno\s*6[0-1]\d|mali-?[t4]|mali-?g[1-5]\d|powervr\s*(sgx|rogue)|intel.*(hd|uhd)\s*g[1-4]|swiftshader|software|llvmpipe)/i
const STRONG_GPU = /(apple\s*(gpu|m[1-9])|adreno\s*7\d\d|mali-?g[7-9]\d|mali-?g[1-9]\d\d|rtx|radeon\s*rx|geforce\s*(gtx|rtx)|arc\s*a)/i

function readOverrides() {
  // Test hook: ?dev=low-android|mid-android|iphone (or explicit dm/cores/gl/dpr)
  // lets the same code path be exercised on emulated capability profiles.
  try {
    const q = new URLSearchParams(window.location.search)
    const preset = q.get('dev')
    const out = {}
    if (preset === 'low-android') Object.assign(out, { memory: 2, cores: 4, dpr: 1.5, gpu: 'Adreno (TM) 505', webgl2: false })
    if (preset === 'mid-android') Object.assign(out, { memory: 4, cores: 6, dpr: 2, gpu: 'Mali-G68 MC4', webgl2: true })
    if (preset === 'iphone') Object.assign(out, { memory: 4, cores: 6, dpr: 3, gpu: 'Apple GPU', webgl2: true })
    if (q.get('dm')) out.memory = Number(q.get('dm'))
    if (q.get('cores')) out.cores = Number(q.get('cores'))
    if (q.get('dpr')) out.dpr = Number(q.get('dpr'))
    if (q.get('gl')) out.gpu = q.get('gl')
    if (q.get('webgl2')) out.webgl2 = q.get('webgl2') === '1'
    return out
  } catch {
    return {}
  }
}

export function detectCapabilities() {
  const o = readOverrides()
  let webgl2 = o.webgl2
  let gpu = o.gpu || ''
  if (webgl2 === undefined || !gpu) {
    try {
      const c = document.createElement('canvas')
      const gl2 = c.getContext('webgl2')
      if (webgl2 === undefined) webgl2 = !!gl2
      const gl = gl2 || c.getContext('webgl')
      if (!gpu && gl) {
        const ext = gl.getExtension('WEBGL_debug_renderer_info')
        gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '')
      }
    } catch {
      if (webgl2 === undefined) webgl2 = false
    }
  }
  const memory = o.memory ?? Number(navigator.deviceMemory || 0)
  const cores = o.cores ?? Number(navigator.hardwareConcurrency || 0)
  const dpr = o.dpr ?? Number(window.devicePixelRatio || 1)

  let score = 0
  if (webgl2) score += 2
  if (STRONG_GPU.test(gpu)) score += 3
  else if (WEAK_GPU.test(gpu)) score -= 3
  if (memory >= 8) score += 2
  else if (memory >= 4) score += 1
  else if (memory && memory <= 2) score -= 2
  if (cores >= 8) score += 2
  else if (cores >= 6) score += 1
  else if (cores && cores <= 4) score -= 1
  if (dpr >= 3) score -= 1

  let tier = 'mid'
  if (!webgl2 || score <= 0) tier = 'photos'
  else if (score >= 5) tier = 'high'
  else tier = 'mid'

  return { tier, webgl2, gpu, memory, cores, dpr, score }
}

export function nextTierDown(tier) {
  if (tier === 'high') return 'mid'
  if (tier === 'mid') return 'low'
  return 'photos'
}

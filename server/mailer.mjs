// Visitor notification email. Sent through Resend to the owner's inbox.
// The key is read from RESEND_API_KEY, or from the shared Redis (mail:resend_key) so it
// can be set or rotated without touching the deployment's environment variables.
const BASE = process.env.UPSTASH_REDIS_REST_URL || ''
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || ''
const TO = process.env.VISITOR_NOTIFY_TO || 'mohamed2006719@gmail.com'
const FROM = process.env.VISITOR_NOTIFY_FROM || 'Out of the Box <onboarding@resend.dev>'

const SITE_LABEL = {
  '': 'الموقع الأول (product-3d-viewer)',
  p3d: 'الموقع الأول (product-3d-viewer)',
  obt: 'اللينك التاني (out-of-the-box-live)',
}

async function redisCmd(...args) {
  if (!BASE || !TOKEN) return null
  try {
    const r = await fetch(BASE, {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    })
    if (!r.ok) return null
    const out = await r.json()
    return out.result
  } catch {
    return null
  }
}

let cachedKey = ''

export async function resendKey() {
  if (process.env.RESEND_API_KEY) return process.env.RESEND_API_KEY
  if (cachedKey) return cachedKey
  const k = await redisCmd('GET', 'mail:resend_key')
  if (k) cachedKey = k
  return k || ''
}

export async function hasMail() {
  return Boolean(await resendKey())
}

async function send(subject, html, text) {
  const key = await resendKey()
  if (!key) return { skipped: 'no_key' }
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: [TO], subject, html, text }),
  })
  const body = await r.json().catch(() => ({}))
  return { ok: r.ok, status: r.status, id: body.id, error: body.message || body.name }
}

function esc(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

function cairo(ts) {
  try {
    return new Date(Number(ts) || Date.now()).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo', dateStyle: 'full', timeStyle: 'short' })
  } catch {
    return new Date().toISOString()
  }
}

function deviceLines(device) {
  const d = device || {}
  return [
    d.platform ? `النظام: ${d.platform}` : '',
    d.screen ? `الشاشة: ${d.screen}` : '',
    d.tz ? `التوقيت: ${d.tz}` : '',
    d.lang ? `اللغة: ${d.lang}` : '',
    d.touch ? 'شاشة لمس' : '',
    d.ua ? `المتصفح: ${String(d.ua).slice(0, 140)}` : '',
  ].filter(Boolean)
}

function personKey(site, v) {
  const d = v.device || {}
  const raw = `${String(v.first || '').toLowerCase()}|${String(v.last || '').toLowerCase()}|${d.platform || ''}|${d.screen || ''}`
  let h = 0
  for (let i = 0; i < raw.length; i += 1) h = (h * 31 + raw.charCodeAt(i)) | 0
  return `mail:person:${Math.abs(h).toString(36)}`
}

// One registration email per person. The same human signing up on the other link does not
// produce a second email: the person key is shared by both storefronts.
export async function notifyRegistration({ site, visitor }) {
  if (!visitor || !visitor.id) return { skipped: 'no_visitor' }
  if (!(await resendKey())) return { skipped: 'no_key' }
  const siteName = SITE_LABEL[site] || site
  const dedupe = `mail:reg:${site || 'p3d'}:${visitor.id}`
  const first = await redisCmd('SET', dedupe, '1', 'NX', 'EX', '2592000')
  if (first === null) return { skipped: 'already_notified' }
  const person = personKey(site, visitor)
  const other = await redisCmd('SET', person, site || 'p3d', 'NX', 'EX', '2592000')
  if (other === null) return { skipped: 'same_person_other_site' }

  const name = `${visitor.first || ''} ${visitor.last || ''}`.trim()
  const lines = deviceLines(visitor.device)
  const subject = `زائر جديد: ${name} — ${siteName}`
  const text = [
    `تسجيل جديد على ${siteName}`,
    `الاسم: ${name}`,
    `الوقت: ${cairo(visitor.firstSeen || visitor.ts)}`,
    ...lines,
    'المنتجات المختارة: لسه ماختارش',
    `رقم الزائر: ${visitor.id}`,
  ].join('\n')
  const html = `
    <div dir="rtl" style="font-family:Segoe UI,Tahoma,sans-serif;font-size:15px;line-height:1.8;color:#111">
      <h2 style="margin:0 0 12px">زائر جديد على ${esc(siteName)}</h2>
      <p style="margin:0 0 6px"><strong>الاسم:</strong> ${esc(name)}</p>
      <p style="margin:0 0 6px"><strong>الوقت:</strong> ${esc(cairo(visitor.firstSeen || visitor.ts))}</p>
      ${lines.map((l) => `<p style="margin:0 0 6px">${esc(l)}</p>`).join('')}
      <p style="margin:12px 0 6px"><strong>المنتجات المختارة:</strong> لسه ماختارش</p>
      <p style="margin:12px 0 0;color:#666;font-size:13px">رقم الزائر: ${esc(visitor.id)}</p>
    </div>`
  const out = await send(subject, html, text)
  if (!out || !out.ok) {
    await redisCmd('DEL', dedupe)
    await redisCmd('DEL', person)
  }
  return out
}

// Sent once, when the visitor has opened three different products.
export async function notifyPicks({ site, visitor, products }) {
  if (!visitor || !visitor.id) return { skipped: 'no_visitor' }
  if (!(await resendKey())) return { skipped: 'no_key' }
  const dedupe = `mail:picks:${site || 'p3d'}:${visitor.id}`
  const first = await redisCmd('SET', dedupe, '1', 'NX', 'EX', '2592000')
  if (first === null) return { skipped: 'already_notified' }
  const siteName = SITE_LABEL[site] || site
  const name = `${visitor.first || ''} ${visitor.last || ''}`.trim()
  const list = (products || []).slice(0, 3)
  const subject = `اختيارات ${name} اكتملت — ${siteName}`
  const text = [
    `${name} اختار 3 منتجات على ${siteName}`,
    ...list.map((p, i) => `${i + 1}. ${p}`),
    `الوقت: ${cairo(Date.now())}`,
  ].join('\n')
  const html = `
    <div dir="rtl" style="font-family:Segoe UI,Tahoma,sans-serif;font-size:15px;line-height:1.8;color:#111">
      <h2 style="margin:0 0 12px">${esc(name)} اختار 3 منتجات</h2>
      <p style="margin:0 0 8px;color:#555">${esc(siteName)} · ${esc(cairo(Date.now()))}</p>
      <ol style="margin:0;padding-inline-start:20px">
        ${list.map((p) => `<li style="margin:0 0 6px">${esc(p)}</li>`).join('')}
      </ol>
    </div>`
  const out = await send(subject, html, text)
  if (!out || !out.ok) await redisCmd('DEL', dedupe)
  return out
}

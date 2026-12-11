// In-site shop assistant on the Gemini API. The key stays on the server.
const KEY = process.env.GEMINI_API_KEY || ''
const MODEL = process.env.GEMINI_MODEL || 'gemini-flash-latest'
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`

export function hasAssistant() {
  return Boolean(KEY)
}

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    reply: { type: 'STRING' },
    picks: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['reply', 'picks'],
}

function systemPrompt(catalog, lang) {
  const list = (catalog || [])
    .map((p) => `- id:${p.id} | ${p.name} | ${p.brand} | ${p.category || ''}${p.price ? ` | ${p.price}` : ''}`)
    .join('\n')
  return [
    'أنت مساعد متجر «برا الصندوق» (Out of the Box) — متجر يعرض منتجات حقيقية بموديل 3D أو صور 360°.',
    'You are the shop assistant for "Out of the Box", a store where every product can be inspected in 3D or 360°.',
    '',
    'Rules:',
    '- Answer in the language the customer wrote in. Arabic in, Arabic out (Egyptian-friendly, natural). English in, English out.',
    '- Recommend only from the catalog below. Use the exact ids in "picks". If nothing fits, say so honestly and suggest the closest thing, or ask one short question.',
    '- Have an opinion: say which one you would pick and why in one line. Compare on what actually matters for the request (price, use case, platform).',
    '- Never invent a spec, a price, a colour or a feature that is not in the catalog. If you do not know, say you do not know.',
    '- Keep it short: 1-3 sentences in "reply". No lists, no headings.',
    '- The customer may ask for something under a budget ("سماعة تحت 2000") or for a use case ("laptop for programming"). Map it to catalog items and explain the pick.',
    '',
    'Catalog:',
    list || '(empty)',
    '',
    `Preferred reply language hint: ${lang === 'en' ? 'English' : 'Arabic'}`,
  ].join('\n')
}

export async function ask({ message, history, catalog, lang }) {
  if (!hasAssistant()) return { error: 'assistant is not configured' }
  const text = String(message || '').trim().slice(0, 800)
  if (!text) return { error: 'message is required' }
  const contents = []
  for (const turn of (history || []).slice(-6)) {
    const role = turn.role === 'assistant' ? 'model' : 'user'
    const t = String(turn.text || '').slice(0, 600)
    if (t) contents.push({ role, parts: [{ text: t }] })
  }
  contents.push({ role: 'user', parts: [{ text }] })

  const body = {
    systemInstruction: { parts: [{ text: systemPrompt(catalog, lang) }] },
    contents,
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 1500,
      responseMimeType: 'application/json',
      responseSchema: SCHEMA,
      thinkingConfig: { thinkingBudget: 0 },
    },
  }

  const send = async (payload) =>
    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
      body: JSON.stringify(payload),
    })
  let r = await send(body)
  let data = await r.json().catch(() => ({}))
  // Older models reject thinkingConfig: retry without it.
  if (!r.ok && /thinking|Unknown name|Invalid JSON payload/i.test(JSON.stringify(data))) {
    const { thinkingConfig, ...rest } = body.generationConfig
    r = await send({ ...body, generationConfig: rest })
    data = await r.json().catch(() => ({}))
  }
  if (!r.ok) {
    const msg = data?.error?.message || `gemini ${r.status}`
    return { error: msg }
  }
  const raw = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || ''
  let parsed = null
  try {
    parsed = JSON.parse(raw)
  } catch {
    parsed = null
  }
  // A truncated or double-encoded answer is not something to show a customer.
  if (!parsed || typeof parsed.reply !== 'string' || !parsed.reply.trim() || parsed.reply.trim().startsWith('{')) {
    const plain = raw.replace(/^\s*[{"]+|["}]\s*$/g, '').trim()
    return { reply: plain || 'مش متأكد من الإجابة دلوقتي. جرّب تسألني بصيغة تانية.', picks: [] }
  }
  const known = new Set((catalog || []).map((p) => p.id))
  return {
    reply: String(parsed.reply || '').slice(0, 900),
    picks: (parsed.picks || []).filter((id) => known.has(id)).slice(0, 3),
  }
}

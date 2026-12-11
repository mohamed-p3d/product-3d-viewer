import { useEffect, useRef, useState } from 'react'
import { getConfig } from '../lib/config'

// The shop assistant. It answers in the customer's language, recommends from the
// catalog with an opinion, and says when it does not know.
export default function Assistant({ ar, catalog, onPick, onClose }) {
  const [open, setOpen] = useState(false)
  const [log, setLog] = useState([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const boxRef = useRef(null)

  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight
  }, [log, busy])

  async function send(e) {
    e?.preventDefault()
    const message = text.trim()
    if (!message || busy) return
    setText('')
    const history = log.map((m) => ({ role: m.role, text: m.text }))
    setLog((l) => [...l, { role: 'user', text: message }])
    setBusy(true)
    try {
      const cfg = await getConfig()
      const r = await fetch(`${cfg.apiBase}/api/assistant`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, history, lang: ar ? 'ar' : 'en', catalog }),
      })
      const data = await r.json().catch(() => ({}))
      const reply = data.reply || (ar ? 'مش عارف أرد دلوقتي. جرّب تاني.' : 'I could not answer just now. Try again.')
      setLog((l) => [...l, { role: 'assistant', text: reply, picks: data.picks || [] }])
    } catch {
      setLog((l) => [...l, { role: 'assistant', text: ar ? 'النت قطع. جرّب تاني.' : 'Connection dropped. Try again.' }])
    } finally {
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <button className="as-fab" type="button" onClick={() => setOpen(true)} aria-label={ar ? 'اسأل المساعد' : 'Ask the assistant'}>
        <span>{ar ? 'اسألني' : 'Ask'}</span>
      </button>
    )
  }

  return (
    <div className="as-panel">
      <div className="as-head">
        <p className="as-title">{ar ? 'مساعد المتجر' : 'Shop assistant'}</p>
        <button className="as-x" type="button" onClick={() => { setOpen(false); onClose?.() }} aria-label={ar ? 'إغلاق' : 'Close'}>
          ✕
        </button>
      </div>
      <div className="as-log" ref={boxRef}>
        {!log.length && (
          <p className="as-hint">
            {ar
              ? 'اسألني زي ما بتسأل صاحبك: «عايز سماعة للشغل» أو «لابتوب للبرمجة». هقولك رائي بصراحة، ولو مش عارف هقول مش عارف.'
              : 'Ask me like you would ask a friend: "headphones for work" or "a laptop for programming". I give you an opinion, and I say so when I do not know.'}
          </p>
        )}
        {log.map((m, i) => (
          <div key={i} className={`as-msg ${m.role}`}>
            <p>{m.text}</p>
            {m.picks?.length ? (
              <div className="as-picks">
                {m.picks.map((id) => {
                  const p = catalog.find((c) => c.id === id)
                  if (!p) return null
                  return (
                    <button key={id} type="button" className="as-pick" onClick={() => onPick(p)}>
                      {p.name}
                    </button>
                  )
                })}
              </div>
            ) : null}
          </div>
        ))}
        {busy ? <div className="as-msg assistant"><p className="as-typing">…</p></div> : null}
      </div>
      <form className="as-form" onSubmit={send}>
        <input
          className="as-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={ar ? 'اكتب سؤالك…' : 'Type your question…'}
          dir="auto"
        />
        <button className="as-send" type="submit" disabled={busy || !text.trim()}>
          {ar ? 'ابعت' : 'Send'}
        </button>
      </form>
      <p className="as-note">{ar ? 'متكتبش بيانات شخصية هنا.' : 'Do not share personal details here.'}</p>
    </div>
  )
}

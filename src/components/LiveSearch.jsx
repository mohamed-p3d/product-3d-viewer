import { useEffect, useMemo, useRef, useState } from 'react'
import { getConfig } from '../lib/config'

// Search that never dead-ends: the curated shelf first, then a live product lookup
// that reads the brand's own page for the term the customer typed.
export default function LiveSearch({ items, ar, onPick }) {
  const [q, setQ] = useState('')
  const [live, setLive] = useState(null)
  const [busy, setBusy] = useState(false)
  const reqId = useRef(0)

  const local = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (s.length < 2) return []
    return items.filter((p) => `${p.name} ${p.brand}`.toLowerCase().includes(s)).slice(0, 8)
  }, [q, items])

  useEffect(() => {
    const s = q.trim()
    if (s.length < 2 || local.length) {
      setLive(null)
      return undefined
    }
    const id = ++reqId.current
    setBusy(true)
    const t = setTimeout(async () => {
      try {
        const cfg = await getConfig()
        const r = await fetch(`${cfg.apiBase}/api/live-search?q=${encodeURIComponent(s)}`)
        const d = await r.json().catch(() => ({}))
        if (id !== reqId.current) return
        setLive(d.found ? d : { query: s, found: false })
      } catch {
        if (id === reqId.current) setLive({ query: s, found: false })
      } finally {
        if (id === reqId.current) setBusy(false)
      }
    }, 450)
    return () => clearTimeout(t)
  }, [q, local.length])

  const open = (p) => onPick(p)

  return (
    <section className="ls">
      <input
        className="ls-input"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={ar ? 'دوّر على أي منتج… مثلًا Canon EOS R6' : 'Search any product… e.g. Canon EOS R6'}
        dir="auto"
        inputMode="search"
      />
      {q.trim().length >= 2 && local.length ? (
        <div className="ls-row">
          {local.map((p) => (
            <button key={p.id} type="button" className="ls-card" onClick={() => open(p)}>
              <img src={p.images[0]} alt={p.name} loading="lazy" />
              <span>{p.name}</span>
            </button>
          ))}
        </div>
      ) : null}
      {busy ? <p className="ls-note">{ar ? 'بندوّر في المتجر الحي…' : 'Searching the live store…'}</p> : null}
      {live && !busy ? (
        live.found ? (
          <div className="ls-live">
            <p className="ls-note">{ar ? 'من المتجر الحي (صفحة البراند)' : 'From the live store (brand page)'}</p>
            <div className="ls-row">
              <button
                type="button"
                className="ls-card"
                onClick={() =>
                  open({
                    id: `live-${live.query}`,
                    name: live.name || live.query,
                    brand: live.brand || '',
                    category: 'live',
                    source: (live.source && live.source.url) || '',
                    images: live.images,
                  })
                }
              >
                <img src={live.images[0]} alt={live.name} loading="lazy" />
                <span>{live.name || live.query}</span>
              </button>
            </div>
          </div>
        ) : (
          <p className="ls-note">{ar ? 'مفيش نتيجة للمنتج ده. جرّب اسم تاني.' : 'Nothing found for that. Try another name.'}</p>
        )
      ) : null}
    </section>
  )
}

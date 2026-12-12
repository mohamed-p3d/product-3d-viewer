import { useEffect, useState } from 'react'
import { getConfig } from '../lib/config'

// One category, filled from the live source, with its own search and sort.
export default function CategoryPage({ cat, label, ar, onBack, onPick, locked }) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState('default')

  const [loading, setLoading] = useState(true)
  const [apiBase, setApiBase] = useState('')

  // Never leave the page on skeletons: the catalogue and the live source are
  // fetched in parallel, the first answer paints, and both are time-capped.
  useEffect(() => {
    let alive = true
    setData(null)
    setErr('')
    setLoading(true)
    const seen = new Set()
    let painted = 0

    const paint = (items) => {
      if (!alive || !items.length) return
      const fresh = items.filter((p) => p && p.id && !seen.has(p.id))
      if (!fresh.length) return
      fresh.forEach((p) => seen.add(p.id))
      painted += fresh.length
      setData((prev) => {
        const base = prev?.items || []
        return { category: cat, items: [...base, ...fresh], count: base.length + fresh.length }
      })
    }

    const grab = async (url, ms, pick) => {
      const ctl = new AbortController()
      const timer = setTimeout(() => ctl.abort(), ms)
      try {
        const r = await fetch(url, { signal: ctl.signal })
        const d = await r.json().catch(() => ({}))
        if (!d.error) paint(pick(d))
      } catch {
        /* a slow or dropped call just leaves the other one to answer */
      } finally {
        clearTimeout(timer)
      }
    }

    ;(async () => {
      const cfg = await getConfig().catch(() => null)
      if (cfg?.apiBase && alive) setApiBase(cfg.apiBase)
      if (!cfg?.apiBase) {
        if (alive) { setLoading(false); setErr(ar ? 'مش قادرين نوصّل للسيرفر.' : 'Cannot reach the server.') }
        return
      }
      await Promise.all([
        grab(`${cfg.apiBase}/api/products`, 8000, (d) => (d.items || []).filter((p) => p.category === cat)),
        grab(`${cfg.apiBase}/api/category?cat=${encodeURIComponent(cat)}`, 12000, (d) => d.items || []),
      ])
      if (!alive) return
      setLoading(false)
      if (!painted) setErr(ar ? 'مفيش منتجات وصلت للفئة دي. جرّب تاني.' : 'Nothing loaded for this category. Try again.')
    })()

    return () => {
      alive = false
    }
  }, [cat, ar])

  // One card per model: the same phone arrives twice (catalogue + live crawl) with
  // different brands, so collapse on the normalised name and keep the better entry.
  const key = (p) => String(p.name || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]+/g, ' ').trim()
  const fast = (p) => (String((p.images || [])[0] || '').includes('/api/img?') ? 1 : 0)
  const items = (data?.items || [])
    .slice()
    .sort((a, b) => fast(a) - fast(b))
    .filter((p, i, arr) => arr.findIndex((x) => key(x) === key(p)) === i)
    .filter((p) => !q.trim() || `${p.name} ${p.brand}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => (sort === 'az' ? a.name.localeCompare(b.name) : sort === 'za' ? b.name.localeCompare(a.name) : 0))

  return (
    <div className="cat">
      <header className="cat-head">
        <button type="button" className="cat-back" onClick={onBack} aria-label={ar ? 'رجوع' : 'Back'}>
          ‹
        </button>
        <h1 className="cat-title">{label}</h1>
        <span className="cat-count">{data ? `${items.length}` : '…'}</span>
      </header>
      <div className="cat-tools">
        <input className="cat-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={ar ? 'دوّر جوّه الفئة…' : 'Search in this category…'} dir="auto" />
        <select className="cat-sort" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="default">{ar ? 'الترتيب' : 'Sort'}</option>
          <option value="az">A → Z</option>
          <option value="za">Z → A</option>
        </select>
      </div>
      {err ? <p className="cat-msg">{err}</p> : null}
      {!loading && !err && !items.length ? (
        <p className="cat-msg">{ar ? 'مفيش منتجات في الفئة دي دلوقتي.' : 'No products in this category yet.'}</p>
      ) : null}
      {loading && !data ? (
        <div className="cat-grid">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="cat-card skel">
              <span className="cat-shot" />
              <span className="cat-name" />
            </div>
          ))}
        </div>
      ) : null}
      <div className="cat-grid">
        {items.map((p) => (
          <button key={p.id} type="button" className="cat-card" onClick={() => onPick(p)}>
            <span className="cat-shot">
              <img
                src={p.images[0]}
                alt={p.name}
                loading="lazy"
                decoding="async"
                onError={(e) => {
                  const img = e.currentTarget
                  // Brand CDNs sometimes refuse a hotlinked request: fetch it through
                  // our own server once before giving up on the picture.
                  if (!img.dataset.px && apiBase && !String(img.src).includes('/api/img?')) {
                    img.dataset.px = '1'
                    img.src = `${apiBase}/api/img?u=${encodeURIComponent(p.images[0])}`
                    return
                  }
                  if (!img.dataset.fb) {
                    img.dataset.fb = '1'
                    img.src = './fallback.svg'
                  }
                }}
              />
              {locked(p.id) ? <span className="home-lock"><span className="home-lock-ico">🔒</span><span>{ar ? 'محتاج موافقة المسؤول' : 'Needs the admin'}</span></span> : null}
            </span>
            <span className="cat-name">{p.name}</span>
            <span className="cat-brand">{p.brand}</span>
          </button>
        ))}
      </div>
      {data && !items.length ? <p className="cat-msg">{ar ? 'مفيش منتجات هنا لسه.' : 'No products here yet.'}</p> : null}
    </div>
  )
}

import { useEffect, useState } from 'react'
import { getConfig } from '../lib/config'

// One category, filled from the live source, with its own search and sort.
export default function CategoryPage({ cat, label, ar, onBack, onPick, locked }) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState('default')

  useEffect(() => {
    let alive = true
    setData(null)
    ;(async () => {
      try {
        const cfg = await getConfig()
        const r = await fetch(`${cfg.apiBase}/api/category?cat=${encodeURIComponent(cat)}`)
        const d = await r.json().catch(() => ({}))
        if (!alive) return
        if (d.error) setErr(ar ? 'مش قادرين نجيب الفئة دي.' : 'Could not load this category.')
        else setData(d)
      } catch {
        if (alive) setErr(ar ? 'النت قطع.' : 'Connection dropped.')
      }
    })()
    return () => {
      alive = false
    }
  }, [cat, ar])

  const items = (data?.items || [])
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
      {!data && !err ? (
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
                  if (!e.currentTarget.dataset.fb) {
                    e.currentTarget.dataset.fb = '1'
                    e.currentTarget.src = './fallback.svg'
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

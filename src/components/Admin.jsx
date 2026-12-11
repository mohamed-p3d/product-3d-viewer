import { useEffect, useState } from 'react'
import { getConfig } from '../lib/config'

// Private page for the owner: everyone who signed up, when, from what device,
// and what they looked at. Reached only through the long unguessable link.
export default function Admin({ token, onClose }) {
  const [tab, setTab] = useState('visitors')
  const [prods, setProds] = useState(null)
  const [form, setForm] = useState({ id: '', name: '', brand: '', category: 'phones', image: '' })
  const [saving, setSaving] = useState(false)
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(true)

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const cfg = await getConfig()
        const r = await fetch(`${cfg.apiBase}/api/admin?key=${encodeURIComponent(token)}&t=${Date.now()}`)
        const d = await r.json().catch(() => ({}))
        if (!alive) return
        if (!r.ok) setErr(d.error === 'not allowed' ? 'اللينك مش صحيح.' : 'مش قادر أجيب البيانات.')
        else setData(d)
      } catch {
        if (alive) setErr('النت قطع.')
      } finally {
        if (alive) setBusy(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [token])

  async function decide(visitorId, approve, action) {
    try {
      const cfg = await getConfig()
      const r = await fetch(`${cfg.apiBase}/api/admin/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: token, visitorId, approve, action }),
      })
      if (!r.ok) return
      if (action === 'remove') {
        setData((d) => ({ ...d, visitors: d.visitors.filter((v) => v.id !== visitorId) }))
        return
      }
      setData((d) => ({
        ...d,
        visitors: d.visitors.map((v) => (v.id === visitorId ? { ...v, approved: approve, pending: false } : v)),
      }))
    } catch {
      /* leave the row as it was */
    }
  }

  async function loadProducts() {
    const cfg = await getConfig()
    const r = await fetch(`${cfg.apiBase}/api/products?t=${Date.now()}`)
    const d = await r.json().catch(() => ({ items: [] }))
    setProds(d)
  }

  useEffect(() => {
    if (tab === 'products' && !prods) loadProducts().catch(() => {})
  }, [tab, prods])

  async function saveProduct() {
    if (!form.name.trim() || !form.image.trim()) return
    setSaving(true)
    try {
      const cfg = await getConfig()
      await fetch(`${cfg.apiBase}/api/admin/product`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: token,
          action: 'add',
          product: {
            id: form.id || undefined,
            name: form.name,
            brand: form.brand,
            category: form.category,
            images: [form.image],
          },
        }),
      })
      setForm({ id: '', name: '', brand: '', category: 'phones', image: '' })
      setProds(null)
      await loadProducts()
    } finally {
      setSaving(false)
    }
  }

  async function removeProduct(id) {
    const cfg = await getConfig()
    await fetch(`${cfg.apiBase}/api/admin/product`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: token, action: 'delete', id }),
    })
    setProds(null)
    await loadProducts()
  }

  const when = (ts) => {
    try {
      return new Date(ts).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' })
    } catch {
      return ''
    }
  }

  return (
    <div className="adm">
      <header className="adm-head">
        <h1>الزوار المسجلين</h1>
        {data ? <p className="adm-sub">{data.total} زائر · آخر {data.visitors.length}</p> : null}
        {onClose ? (
          <button type="button" className="adm-btn" style={{ marginTop: 10 }} onClick={onClose}>
            رجوع للمتجر
          </button>
        ) : null}
      </header>
      {busy ? <p className="adm-msg">بنجيب البيانات…</p> : null}
      {err ? <p className="adm-msg bad">{err}</p> : null}
      {data?.topProducts?.length ? (
        <div className="adm-top">
          <p className="adm-top-t">الأكثر مشاهدة</p>
          {data.topProducts.map((p) => (
            <span key={p.id} className="adm-chip">
              {p.id} · {p.views}
            </span>
          ))}
        </div>
      ) : null}
      <div className="adm-tabs">
        <button type="button" className={`adm-tab ${tab === 'visitors' ? 'on' : ''}`} onClick={() => setTab('visitors')}>الزوار</button>
        <button type="button" className={`adm-tab ${tab === 'products' ? 'on' : ''}`} onClick={() => setTab('products')}>المنتجات</button>
      </div>

      {tab === 'products' ? (
        <div className="adm-prod">
          <p className="adm-sub">أضف منتج يظهر فورًا في المتجر (نفس الكتالوج للزائر وللمالك).</p>
          <input className="adm-in" placeholder="اسم المنتج" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className="adm-in" placeholder="الماركة" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} />
          <select className="adm-in" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {['phones','laptops','headphones','watches','tablets','tvs','cameras','speakers','gaming','home'].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <input className="adm-in" placeholder="رابط الصورة (https://…)" value={form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} dir="ltr" />
          <button type="button" className="adm-btn ok" onClick={saveProduct} disabled={saving}>{saving ? '…' : 'إضافة منتج'}</button>
          <div className="adm-list">
            {(prods?.items || []).map((p) => (
              <article key={p.id} className="adm-row">
                <div className="adm-name">{p.name}</div>
                <div className="adm-meta">{p.brand} · {p.category}</div>
                <div className="adm-bar">
                  <button type="button" className="adm-btn no" onClick={() => removeProduct(p.id)}>حذف</button>
                </div>
              </article>
            ))}
            {prods && !(prods.items || []).length ? <p className="adm-msg">مفيش منتجات مضافة لسه.</p> : null}
          </div>
        </div>
      ) : null}

      <div className="adm-list">
        {(data?.visitors || []).map((v) => (
          <article key={v.id} className="adm-row">
            <div className="adm-name">
              {v.first} {v.last}
              {v.pending && !v.approved ? <span className="adm-badge">طلب موافقة</span> : null}
              {v.approved ? <span className="adm-badge" style={{ background: '#6bbf8a', color: '#07130b' }}>موافَق</span> : null}
            </div>
            <div className="adm-grid">
              <span>عدد الدخول: <b>{v.visits || 0}</b></span>
              <span>أول دخول: {when(v.firstSeen || v.ts)}</span>
              <span>آخر دخول: {when(v.lastSeen || v.ts)}</span>
              <span>الطلبات: {v.pending ? 'طلب موافقة' : v.approved ? 'موافَق' : '—'}</span>
            </div>
            <div className="adm-meta">{v.device?.platform || '—'} · {v.device?.screen || ''}</div>
            <div className="adm-views">
              {v.distinctProducts} منتج · {v.viewedCount} مشاهدة
            </div>
            {v.picks?.length ? <div className="adm-detail"><span className="adm-chip">اختياراته: {v.picks.join(' · ')}</span></div> : null}
            <div className="adm-bar">
              <button type="button" className="adm-btn ok" onClick={() => decide(v.id, true)}>
                موافقة
              </button>
              <button type="button" className="adm-btn no" onClick={() => decide(v.id, false)}>
                إلغاء الموافقة
              </button>
              <button type="button" className="adm-btn no" onClick={() => decide(v.id, false, 'remove')}>
                إزالة الزائر
              </button>
            </div>
            {Object.keys(v.views || {}).length ? (
              <div className="adm-detail">
                {Object.entries(v.views).map(([id, n]) => (
                  <span key={id} className="adm-chip">
                    {id} ×{n}
                  </span>
                ))}
              </div>
            ) : null}
          </article>
        ))}
      </div>
      {data && !data.visitors.length ? <p className="adm-msg">مفيش زوار لسه.</p> : null}
    </div>
  )
}

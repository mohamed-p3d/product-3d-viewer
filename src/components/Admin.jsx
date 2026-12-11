import { useEffect, useState } from 'react'
import { getConfig } from '../lib/config'

// Private page for the owner: everyone who signed up, when, from what device,
// and what they looked at. Reached only through the long unguessable link.
export default function Admin({ token, onClose }) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(true)

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const cfg = await getConfig()
        const r = await fetch(`${cfg.apiBase}/api/admin?key=${encodeURIComponent(token)}`)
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

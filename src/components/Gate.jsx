import { useState } from 'react'
import { register } from '../lib/visitor'

// First visit: the customer tells us who they are before the store opens.
// Two fields, both required, letters only, no single-character names.
const NAME_RE = /^[\p{L}][\p{L}\s'’-]{1,39}$/u
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim()

function problem(value, ar) {
  const v = clean(value)
  if (!v) return ar ? 'مطلوب' : 'Required'
  if (/[0-9٠-٩]/.test(v)) return ar ? 'من غير أرقام' : 'No digits'
  if (v.length < 2) return ar ? 'الاسم قصير أوي' : 'Too short'
  if (!NAME_RE.test(v)) return ar ? 'حروف بس' : 'Letters only'
  return ''
}

export default function Gate({ ar, onDone }) {
  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [touched, setTouched] = useState({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const e1 = problem(first, ar)
  const e2 = problem(last, ar)

  async function submit(e) {
    e.preventDefault()
    setTouched({ first: true, last: true })
    if (e1 || e2) return
    setBusy(true)
    setErr('')
    try {
      const v = await register(clean(first), clean(last))
      onDone(v)
    } catch (ex) {
      setErr(ar ? 'مش عارفين نسجّلك دلوقتي. جرّب تاني.' : 'Could not save your name right now. Try again.')
      setBusy(false)
    }
  }

  return (
    <div className="gate-root">
      <div className="gate-card">
        <p className="gate-kicker">برا الصندوق</p>
        <div className="gate-rule" />
        <h1 className="gate-title">{ar ? 'أهلاً بيك' : 'Welcome in'}</h1>
        <p className="gate-sub">
          {ar
            ? 'اكتب اسمك الأول واسم العائلة عشان ندخّلك المتجر، وهنفتكرك في المرة الجاية.'
            : 'Tell us your first and family name to come in. We will remember you next time.'}
        </p>
        <form onSubmit={submit} noValidate>
          <label className="gate-label" htmlFor="f-first">
            {ar ? 'الاسم الأول' : 'First name'}
          </label>
          <input
            id="f-first"
            className={`gate-input ${touched.first && e1 ? 'bad' : ''}`}
            value={first}
            onChange={(e) => setFirst(e.target.value)}
            onBlur={() => setTouched((t) => ({ ...t, first: true }))}
            autoComplete="given-name"
            inputMode="text"
            dir="auto"
          />
          {touched.first && e1 ? <p className="gate-err">{e1}</p> : null}

          <label className="gate-label" htmlFor="f-last">
            {ar ? 'اسم العائلة' : 'Family name'}
          </label>
          <input
            id="f-last"
            className={`gate-input ${touched.last && e2 ? 'bad' : ''}`}
            value={last}
            onChange={(e) => setLast(e.target.value)}
            onBlur={() => setTouched((t) => ({ ...t, last: true }))}
            autoComplete="family-name"
            inputMode="text"
            dir="auto"
          />
          {touched.last && e2 ? <p className="gate-err">{e2}</p> : null}

          {err ? <p className="gate-err">{err}</p> : null}
          <button className="gate-btn" type="submit" disabled={busy}>
            {busy ? (ar ? 'لحظة…' : 'One moment…') : ar ? 'ادخل المتجر' : 'Enter the store'}
          </button>
        </form>
        <p className="gate-note">
          {ar ? 'اسمك بيتحفظ على المتجر ده بس، عشان نرحّب بيك ونحفظ اختياراتك.' : 'Your name is saved on this store only, so we can greet you and keep your picks.'}
        </p>
      </div>
    </div>
  )
}

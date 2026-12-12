import { AnimatePresence, motion } from 'framer-motion'
import { Component, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useProgress } from '@react-three/drei'

const Viewer = lazy(() => import('./components/Viewer'))

class ViewerBoundary extends Component {
  constructor(props) { super(props); this.state = { err: null } }
  static getDerivedStateFromError(err) { return { err } }
  componentDidCatch(err) { console.warn('viewer failed', err) }
  render() {
    if (this.state.err) {
      return (
        <div className="viewer-error">
          <p>{this.props.ar ? 'الموديل ده مش راضي يفتح. جرّب نتيجة تانية من البحث.' : "This model didn't load. Try another result."}</p>
          <button type="button" onClick={() => this.setState({ err: null })}>{this.props.ar ? 'إعادة المحاولة' : 'Retry'}</button>
        </div>
      )
    }
    return this.props.children
  }
}

import SearchBar from './components/SearchBar'
import ResultsSheet, { sourceLabel } from './components/ResultsSheet'
import InfoPanel from './components/InfoPanel'
import HotspotCard from './components/HotspotCard'
import { HOTSPOTS } from './lib/specs'
import CompareSheet from './components/CompareSheet'
import Turntable from './components/Turntable'
import HomeGrid from './components/HomeGrid'
import Gate from './components/Gate'
import Admin from './components/Admin'
import Assistant from './components/Assistant'
import CategoryPage from './components/CategoryPage'
import { getConfig } from './lib/config'
import { getVisitor, trackView, wishlistCall, localWishlist, saveLocalWishlist, visitorStatus, requestApproval, visitPing, syncPicks } from './lib/visitor'
import { STARTER, offerFor, FREE_PICKS } from './lib/starter'
import { strictMatch, deriveBrand } from './lib/score'
import { OFFICIAL_LINKS } from './lib/officialLinks'
import { AutoRotateIcon, CameraIcon, ExpandIcon, InfoIcon, MoonIcon, ResetIcon, ShareIcon, SunIcon } from './components/Icons'
import { searchModels, fetchProductInfo } from './lib/api'
import { LIGHTING_LIST } from './lib/lighting'
import { STRINGS, detectLang } from './lib/i18n'
import { CATALOG } from './lib/catalog'
import { detectCapabilities, nextTierDown } from './lib/perf'

const VIEWS = [
  { id: 'front', label: 'Front' },
  { id: 'back', label: 'Back' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
  { id: 'top', label: 'Top' },
  { id: 'bottom', label: 'Bottom' },
]


// The photo fallback only makes sense when the page we found is actually about this product.
function sharesWord(query, title) {
  const words = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff ]+/g, ' ').split(/\s+/).filter(Boolean)
  const q = words(query)
  const t = new Set(words(title))
  return q.some((w) => w.length > 2 && t.has(w))
}

const START_MODEL = CATALOG[0]

const BUILD_TAG = 'b2026-12-11-2'

export default function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem('p3d-theme') || 'dark')
  const [autoRotate, setAutoRotate] = useState(true)
  const [preset, setPreset] = useState(() => localStorage.getItem('p3d-preset') || 'studio')
  const [view, setView] = useState({ name: 'front', nonce: 0 })
  const [fullscreen, setFullscreen] = useState(false)
  const [lang, setLang] = useState(detectLang)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [mode, setMode] = useState('idle')
  const [active, setActive] = useState(() => {
    const want = new URLSearchParams(window.location.search).get('p')
    return (want && CATALOG.find((c) => c.id === want)) || START_MODEL
  })
  const [sheetOpen, setSheetOpen] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  const [arOpen, setArOpen] = useState(false)
  const [compareOpen, setCompareOpen] = useState(false)
  const [spot, setSpot] = useState(null)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  const [toast, setToast] = useState('')
  const viewerApi = useRef(null)
  const [initialCamera, setInitialCamera] = useState(null)
  const shellRef = useRef(null)
  const reqId = useRef(0)
  // Home shelf: a product grid that paints without three.js. Tapping a card asks
  // the customer how they want to see it (3D or 360°), it never guesses.
  const [home, setHome] = useState(() => !new URLSearchParams(window.location.search).get('p'))
  const [choice, setChoice] = useState(null)
  // Who is visiting, and what they saved. The name is required before the store opens.
  const [visitor, setVisitor] = useState(() => getVisitor())
  const [favs, setFavs] = useState(() => localWishlist())
  const [approved, setApproved] = useState(false)
  const [picks, setPicks] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('p3d.picks') || '[]')
    } catch {
      return []
    }
  })
  const [choosing, setChoosing] = useState([])
  const [category, setCategory] = useState(null)
  // Products the owner adds from the admin panel come from the same API the visitor link reads.
  const [customProducts, setCustomProducts] = useState([])
  // Ids the owner deleted or that already live in the shared catalogue. The shipped
  // starter shelf must never resurrect a product the owner removed.
  const [retired, setRetired] = useState([])
  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const cfg = await getConfig()
        const r = await fetch(`${cfg.apiBase}/api/products`)
        const d = await r.json().catch(() => ({}))
        if (alive && Array.isArray(d.items)) {
          setCustomProducts(d.items)
          setRetired([...(d.hidden || []), ...(d.seeded || [])])
        }
      } catch {
        /* the built-in shelf still works */
      }
    })()
    return () => {
      alive = false
    }
  }, [])
  const allProducts = [
    ...customProducts,
    ...STARTER.filter((p) => !retired.includes(p.id) && !customProducts.some((c) => c.name === p.name || c.id === p.id)),
  ]
  const [lockP, setLockP] = useState(null)
  const [reqState, setReqState] = useState('')
  const [showAdmin, setShowAdmin] = useState(false)

  const { progress, active: modelLoading } = useProgress()
  // Capability tier decided at load from WebGL2, GPU string, memory, cores and DPR.
  const [caps] = useState(() => detectCapabilities())
  const [tier, setTier] = useState(caps.tier)
  const [viewMode, setViewMode] = useState(null)
  const quality = tier === 'high' ? 'high' : 'low'
  const can3d = !!caps.webgl2 && tier !== 'photos'
  const no3dReason = !caps.webgl2
    ? (lang === 'ar' ? 'المتصفح مش بيدعم WebGL' : 'This browser has no WebGL')
    : (lang === 'ar' ? 'الجهاز ضعيف للـ3D' : 'This device is too weak for 3D')
  const [spinOff, setSpinOff] = useState(false)
  const [turntable, setTurntable] = useState(null)
  const [stalled, setStalled] = useState(false)
  // A turntable needs several photos. With one or two the frame never changes,
  // which looks broken on a phone, so 360 is offered only when it can really turn.
  const photoCount = (turntable?.images || []).filter(Boolean).length
  const canSpin = photoCount >= 3
  // A product with no matching 3D model never enters the 3D stage, whatever the user
  // tapped. It shows its photos and says plainly that there is no model for it.
  const noModel = !active?.url || active?.source === 'photos'
  const stage = noModel
    ? (turntable ? 'photo' : 'photo')
    : viewMode === '360' && !canSpin && turntable ? 'photo' : viewMode || (can3d ? '3d' : 'photo')
  const fps = useRef({ frames: 0, time: 0, slow: 0 })
  const gotFrame = useRef(false)
  const dropTier = useCallback((why) => {
    setTier((cur) => {
      const next = nextTierDown(cur)
      if (next !== cur) console.info(`[p3d] quality tier ${cur} -> ${next} (${why})`)
      return next
    })
  }, [])
  const onFps = useCallback((delta) => {
    gotFrame.current = true
    const a = fps.current
    a.frames += 1
    a.time += delta
    if (a.time >= 1) {
      const value = a.frames / a.time
      a.slow = value < 20 ? a.slow + 1 : 0
      // Only step down while there is a lower rendering tier; photos is reserved for
      // a hard failure (no WebGL, lost context, or a stage that never draws).
      if (a.slow >= 3) { a.slow = 0; setTier((cur) => (cur === 'high' ? 'mid' : cur)) }
      a.frames = 0
      a.time = 0
    }
  }, [dropTier])

  // Safety net: if the stage never draws, or WebGL dies mid-session, show the
  // product's official photos with a short line explaining why.
  const fallbackToPhotos = useCallback(async (reason, silent) => {
    const name = active?.name || ''
    let images = []
    let sourceUrl = ''
    if (name) {
      const info = await fetchProductInfo({ name, official: OFFICIAL_LINKS[name.toLowerCase().trim()] }).catch(() => null)
      images = (info?.images || []).filter(Boolean)
      sourceUrl = info?.source?.url || ''
    }
    if (!images.length) return
    const msg = {
      weak: lang === 'ar' ? 'جهازك مش بيقدر يشغّل 3D بسلاسة، فبنعرض صور المنتج الرسمية.' : 'This device cannot run 3D smoothly, so here are the official product photos.',
      lost: lang === 'ar' ? 'الرسم 3D اتقطع في النص، فبنعرض صور المنتج بدالها.' : 'The 3D view dropped out, so here are the official product photos.',
      slow: lang === 'ar' ? 'الموديل 3D مفتحش في الوقت المناسب، فبنعرض صور المنتج بدالها.' : 'The 3D model did not open in time, so here are the official photos.',
    }[reason] || ''
    setTurntable({ name, pageTitle: name, images, sourceUrl, sourceType: 'official', reason: msg })
    if (!silent) setViewMode('photo')
  }, [active, lang])

  useEffect(() => {
    if (turntable || !active?.name) return undefined
    // A model that has already arrived must never be covered by the photo fallback.
    if (active?.url) return undefined
    const t = setTimeout(() => { fallbackToPhotos('', true) }, 6000)
    return () => clearTimeout(t)
  }, [active?.id, active?.name, turntable, fallbackToPhotos])

  useEffect(() => {
    if (stage === '3d' || turntable) return
    fallbackToPhotos(tier === 'photos' ? 'weak' : '')
  }, [stage, tier, turntable, fallbackToPhotos])

  useEffect(() => {
    if (tier === 'photos' || turntable) return
    gotFrame.current = false
    const timer = setTimeout(() => { if (!gotFrame.current) fallbackToPhotos('slow') }, 12000)
    return () => clearTimeout(timer)
  }, [active?.id, tier, turntable, fallbackToPhotos])

  const t = STRINGS[lang]
  useEffect(() => {
    document.documentElement.dataset.tier = tier
    document.documentElement.dataset.tier0 = caps.tier
    document.documentElement.dataset.mode = stage
    document.documentElement.dataset.gpu = String(caps.gpu || '').slice(0, 60)
    document.documentElement.dataset.caps = `webgl2=${caps.webgl2};mem=${caps.memory};cores=${caps.cores};dpr=${caps.dpr};score=${caps.score}`
  }, [tier, caps, stage])


  useEffect(() => {
    localStorage.setItem('p3d-lang', lang)
    document.documentElement.lang = lang
    document.documentElement.dir = t.dir
  }, [lang, t.dir])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    localStorage.setItem('p3d-theme', theme)
  }, [theme])

  useEffect(() => {
    const m = new URLSearchParams(location.hash.replace(/^#/, ''))
    const id = m.get('p')
    if (id) {
      const found = CATALOG.find((c) => c.id === id)
      if (found) setActive(found)
    }
    if (m.get('c')) {
      const pos = m.get('c').split(',').map(Number)
      const target = (m.get('t') || '0,0,0').split(',').map(Number)
      if (pos.length === 3 && pos.every((n) => Number.isFinite(n))) setInitialCamera({ pos, target })
    }
  }, [])

  useEffect(() => {
    const onFs = () => setFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  // Debounced search
  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) {
      setResults([])
      setMode('idle')
      setSearching(false)
      setError('')
      return
    }
    setSearching(true)
    const timer = setTimeout(async () => {
      const id = ++reqId.current
      try {
        const out = await searchModels(q)
        if (id !== reqId.current) return
        // Last gate before the stage: a model only goes up when its own title names this
        // exact product. Anything doubtful is dropped here, never shown.
        const strict = (out.results || []).filter((r) => strictMatch(q, deriveBrand(q), r.name || ''))
        out.results = strict
        setMode(out.mode)
        if (out.results.length) {
          setError('')
          setTurntable(null)
          setActive(out.results[0])
          // The viewer stays the hero; results live behind the count chip.
          setSheetOpen(false)
          setView((v) => ({ name: 'front', nonce: v.nonce + 1 }))
        } else {
          // No usable 3D model for this product: show its official photos as a 360° turntable
          // instead of a dead end. Nothing is generated and no key is involved.
          setError('')
          // Whatever was on stage before belongs to a different product. Clear it first, so a
          // mismatched model can never stay on screen when this product has none.
          setResults([])
          setActive({ id: `photos-${q}`, name: q, source: 'photos', hue: '#c9a25a' })
          const info = await fetchProductInfo({ name: q, official: OFFICIAL_LINKS[q.toLowerCase().trim()] }).catch(() => null)
          if (id !== reqId.current) return
          const pics = (info?.images || []).filter(Boolean)
          if (pics.length && sharesWord(q, info.pageTitle || '')) {
            setTurntable({
              name: q,
              pageTitle: info.pageTitle || '',
              images: pics,
              sourceUrl: info.source?.url || '',
              sourceType: info.source?.type || '',
            })
            // The card shows what the user searched for; the page we read from is credited separately.
            setActive({ id: `photos-${q}`, name: q, source: 'photos', hue: '#6366f1' })
            setSheetOpen(false)
            setViewMode('360')
          } else if ((allProducts.find((p) => p.name.toLowerCase() === q.toLowerCase().trim())?.images || []).length) {
            // Nothing usable from the product page, so turn the product's own catalogue
            // photos instead. Always the right product, never a stand-in.
            const own = allProducts.find((p) => p.name.toLowerCase() === q.toLowerCase().trim())
            setTurntable({ name: q, pageTitle: '', images: own.images.filter(Boolean), sourceUrl: own.source || '', sourceType: 'catalogue' })
            setSheetOpen(false)
            setViewMode('360')
          } else if (info && (info.images || []).length === 0 && info.source) {
            // The page was found but nothing on it was a clean studio shot.
            setTurntable(null)
            setViewMode('360')
            setError(lang === 'ar'
              ? `مفيش صور نضيفة للمنتج ده (${q}). الصور اللي لقيناها مش صور استوديو.`
              : `No clean studio photos for “${q}”. What we found wasn't a clean product shot.`)
          } else {
            setTurntable(null)
            setViewMode('360')
            setError(t.noMatch(q))
          }
        }
      } catch (e) {
        if (id !== reqId.current) return
        setError(String(e.message || e))
      } finally {
        if (id === reqId.current) setSearching(false)
      }
    }, 420)
    return () => clearTimeout(timer)
  }, [query, lang, allProducts])

  const goView = (name) => setView((v) => ({ name, nonce: v.nonce + 1 }))
  const reset = () => { setAutoRotate(false); setView((v) => ({ name: 'front', nonce: v.nonce + 1 })) }
  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) await shellRef.current?.requestFullscreen?.()
      else await document.exitFullscreen?.()
    } catch (e) { /* blocked by the browser */ }
  }
  const selectResult = (r) => {
    setActive(r)
    setSheetOpen(false)
    setView((v) => ({ name: 'front', nonce: v.nonce + 1 }))
  }
  const onMeasure = useCallback(() => {}, [])
  const onApi = useCallback((api) => { viewerApi.current = api }, [])
  const ttApi = useRef({})

  const flash = (msg) => { setToast(msg); setTimeout(() => setToast(''), 1800) }

  const takeScreenshot = () => {
    const url = viewerApi.current?.capture?.(true)
    if (!url) return
    const a = document.createElement('a')
    a.href = url
    a.download = `${active.id}-${Date.now()}.png`
    a.click()
    flash(t.saved)
  }

  const share = async () => {
    const cam = viewerApi.current?.getCamera?.()
    const params = new URLSearchParams({ p: active.id })
    if (cam) {
      params.set('c', cam.pos.join(','))
      params.set('t', cam.target.join(','))
    }
    const url = `${location.origin}${location.pathname}#${params.toString()}`
    try {
      await navigator.clipboard.writeText(url)
      flash(t.linkCopied)
    } catch {
      flash(url)
    }
  }

  const dark = theme === 'dark'
  const showBar = modelLoading && progress < 100

  // Heavy models (big estimated download) open as a smooth 360 spin instead of the full-quality viewer.
  const HEAVY_MB = 10
  const estMb = (b) => (b || 0) / 1048576
  const heavy = !!active.est && estMb(active.est) > HEAVY_MB
  const spin = heavy && !spinOff
  const lightest = useMemo(
    () => results.filter((r) => r.url !== active.url && r.est).sort((a, b) => a.est - b.est)[0] || null,
    [results, active.url],
  )

  // If a model is still loading after 20s, offer the lightest alternative instead of leaving the user waiting.
  useEffect(() => {
    if (!modelLoading || progress >= 100) { setStalled(false); return undefined }
    const t0 = setTimeout(() => setStalled(true), 20000)
    return () => clearTimeout(t0)
  }, [modelLoading, progress >= 100])

  const viewedIds = (() => {
    try {
      return JSON.parse(localStorage.getItem('p3d.viewed') || '[]')
    } catch {
      return []
    }
  })()

  // Private owner page, reachable only through the long link.
  const adminToken = (() => {
    try {
      const m = /#admin=([A-Za-z0-9_-]{8,})/.exec(window.location.hash)
      return m ? m[1] : ''
    } catch {
      return ''
    }
  })()

  // Refresh the approval state so an approved visitor gets the rest of the store.
  // Count the visit once per landing, and keep the visitor's three picks on the server
  // so the owner sees them next to the request.
  useEffect(() => {
    if (!visitor || adminToken) return undefined
    visitPing(visitor.id)
    if (picks.length) syncPicks(visitor.id, picks)
    return undefined
  }, [visitor, adminToken])

  useEffect(() => {
    if (!visitor || adminToken) return undefined
    let alive = true
    visitorStatus(visitor.id)
      .then((st) => {
        if (alive && st) setApproved(Boolean(st.approved))
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [visitor, adminToken])

  // A visitor picks three products out of a five-product offer; those three are open,
  // everything else stays visible with a lock on the card.
  const locked = (id) => !adminToken && !approved && !picks.includes(id)
  const needsPick = !adminToken && !approved && picks.length < FREE_PICKS
  const savePicks = () => {
    const chosen = choosing.slice(0, FREE_PICKS)
    setPicks(chosen)
    syncPicks(visitor?.id, chosen)
    try {
      localStorage.setItem('p3d.picks', JSON.stringify(chosen))
    } catch {
      /* ignore */
    }
    setChoosing([])
  }

  const askApproval = async () => {
    if (!visitor || !lockP) return
    try {
      await requestApproval(visitor.id)
      setReqState('sent')
    } catch {
      setReqState('err')
    }
  }

  const openProduct = (p) => {
    // Free access is exactly the visitor's three picks; `isFree` was referenced here
    // without ever being defined, which threw inside the click handler and swallowed
    // the product open (the category closed, the product never appeared).
    if (!adminToken && !approved && !picks.includes(p.id)) {
      setReqState('')
      setLockP(p)
      return
    }
    setChoice(p)
    if (visitor) {
      trackView(visitor, p.id, p.name)
      try {
        const next = [...viewedIds.filter((x) => x !== p.id), p.id].slice(-20)
        localStorage.setItem('p3d.viewed', JSON.stringify(next))
      } catch {
        /* ignore */
      }
    }
  }

  const toggleFav = (id) => {
    const has = favs.includes(id)
    const next = has ? favs.filter((x) => x !== id) : [...favs, id]
    setFavs(next)
    saveLocalWishlist(next)
    wishlistCall(visitor, has ? 'remove' : 'add', id).catch(() => {})
  }

  const lastCat = (allProducts.find((p) => p.id === viewedIds[viewedIds.length - 1]) || {}).category
  const recs = allProducts.filter((p) => !viewedIds.includes(p.id) && (!lastCat || p.category === lastCat)).slice(0, 4)

  if (!visitor && !adminToken) return <Gate ar={lang === 'ar'} onDone={(v) => setVisitor(v)} />

  const CATS = [
    { id: 'phones', ar: 'موبايلات', en: 'Phones' },
    { id: 'laptops', ar: 'لابتوبات', en: 'Laptops' },
    { id: 'mice', ar: 'ماوسات', en: 'Mice' },
    { id: 'keyboards', ar: 'كيبوردات', en: 'Keyboards' },
    { id: 'headphones', ar: 'سماعات (هيدفون)', en: 'Headphones' },
    { id: 'monitors', ar: 'شاشات', en: 'Monitors' },
    { id: 'power', ar: 'بطاريات وباور بانك', en: 'Batteries & Power Banks' },
    { id: 'watches', ar: 'ساعات', en: 'Watches' },
    { id: 'accessories', ar: 'اكسسوارات', en: 'Accessories' },
  ]

  if (category) {
    const c = CATS.find((x) => x.id === category)
    return (
      <div className="app-root">
        <CategoryPage
          cat={category}
          label={lang === 'ar' ? c.ar : c.en}
          ar={lang === 'ar'}
          onBack={() => setCategory(null)}
          onPick={(p) => { setCategory(null); openProduct(p) }}
          locked={locked}
        />
      </div>
    )
  }

  if (home) {
    return (
      <div className="app-root" data-build={BUILD_TAG}>
        <HomeGrid
          items={allProducts}
          ar={lang === 'ar'}
          visitor={visitor}
          favs={favs}
          onFav={toggleFav}
          recs={recs}
          locked={locked}
          onPick={openProduct}
          cats={CATS.map((c) => ({ id: c.id, label: lang === 'ar' ? c.ar : c.en }))}
          onCategory={(id) => setCategory(id)}
          offer={offerFor(0, allProducts)}
          picking={needsPick}
          chosen={choosing}
          onChoose={(id) =>
            setChoosing((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= FREE_PICKS ? cur : [...cur, id]))
          }
          onConfirmPicks={savePicks}
          notice={
            adminToken
              ? (lang === 'ar' ? 'لينك المالك · كل المنتجات مفتوحة' : 'Owner link · everything is open')
              : approved
                ? (lang === 'ar' ? 'المتجر كله مفتوح لك' : 'The whole store is open for you')
                : picks.length < FREE_PICKS
                  ? (lang === 'ar' ? `اختار ${FREE_PICKS} منتجات تفتحهم مجانًا` : `Pick ${FREE_PICKS} products to open for free`)
                  : (lang === 'ar' ? 'اختارتك مفتوحة · الباقي بم موافقة المسؤول' : 'Your picks are open · the rest need the admin\'s approval')
          }
        />

        {lockP ? (
          <div className="choice-backdrop" onClick={() => setLockP(null)}>
            <div className="lock-card" onClick={(e) => e.stopPropagation()}>
              <p className="lock-title">{lockP.name}</p>
              <p className="lock-body">
                {lang === 'ar'
                  ? 'المنتج ده بره الـ3 المفتوحين. تقدر تطلب موافقة صاحب المتجر، وأول ما يوافق هيتفتح لك مع باقي المتجر.'
                  : 'This one is outside the three open products. Ask the owner for approval and it opens for you once they agree.'}
              </p>
              {reqState === 'sent' ? (
                <p className="lock-done">{lang === 'ar' ? 'طلبك اتبعت. هنعلمك أول ما يترد.' : 'Request sent. You will see it once it is answered.'}</p>
              ) : null}
              {reqState === 'err' ? (
                <p className="lock-body">{lang === 'ar' ? 'الطلب مروحش. جرّب تاني.' : 'The request did not go through. Try again.'}</p>
              ) : null}
              <button type="button" className="lock-btn" onClick={askApproval}>
                {lang === 'ar' ? 'اطلب موافقة' : 'Ask for approval'}
              </button>
              <button type="button" className="lock-btn ghost" onClick={() => setLockP(null)}>
                {lang === 'ar' ? 'شوف المفتوح' : 'See the open ones'}
              </button>
            </div>
          </div>
        ) : null}
        {adminToken ? (
          <button type="button" className="adm-fab" onClick={() => setShowAdmin(true)}>
            {lang === 'ar' ? 'لوحة الزوار' : 'Visitors'}
          </button>
        ) : null}
        {adminToken && showAdmin ? <Admin token={adminToken} onClose={() => setShowAdmin(false)} /> : null}
        <Assistant
          ar={lang === 'ar'}
          catalog={allProducts.map((p) => ({ id: p.id, name: p.name, brand: p.brand, category: p.category }))}
          onPick={(p) => openProduct(p)}
        />
        {choice && (
          <div className="choice-backdrop" onClick={() => setChoice(null)}>
            <div className="choice-card" onClick={(e) => e.stopPropagation()}>
              <p className="choice-name">{choice.name}</p>
              <div className="choice-actions">
                <button
                  type="button"
                  onClick={() => {
                    setChoice(null)
                    setHome(false)
                    setViewMode(null)
                    setTurntable(null)
                    setQuery(choice.name)
                  }}
                >
                  3D
                </button>
                <button
                  type="button"
                  onClick={() => {
                    // Clear any pending search first, so its async result can never
                    // overwrite the product the customer actually picked.
                    setQuery('')
                    setChoice(null)
                    setHome(false)
                    setTurntable({
                      name: choice.name,
                      pageTitle: choice.name,
                      images: choice.images,
                      sourceUrl: choice.source,
                      sourceType: 'official',
                    })
                    setActive({ id: `photos-${choice.id}`, name: choice.name, source: 'photos', hue: '#c9a25a' })
                    setViewMode('360')
                  }}
                >
                  {lang === 'ar' ? 'لفة 360°' : '360°'}
                </button>
              </div>
              <button type="button" className="choice-cancel" onClick={() => setChoice(null)}>
                {lang === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div
      ref={shellRef}
      className="relative h-full w-full overflow-hidden bg-[#eef0f5] text-slate-900 transition-colors duration-500 dark:bg-[#07080b] dark:text-slate-100"
    >
      <div className="absolute inset-0">
        {stage === '3d' && can3d && (
          <div className={`st-scene st-full ${theme === 'light' ? 'light' : 'dark'}`} aria-hidden="true">
            <div className="st-bg" />
            <div className="st-glow" />
            <div className="st-floor" />
          </div>
        )}
        {stage !== '3d' || !can3d ? (turntable ? (
          <Turntable images={turntable.images} name={turntable.name} single={stage === 'photo' || turntable.images.length < 3} reason={turntable.reason} onApi={(a) => { ttApi.current = a }} />
        ) : (
          <div className="stage-fallback"><p>{lang === 'ar' ? 'بنجهّز صور المنتج…' : 'Loading the product photos…'}</p></div>
        )) : (
        <Suspense fallback={null}>
          <ViewerBoundary ar={lang === 'ar'}>
          <Viewer url={active.url} theme={theme} autoRotate={spin ? false : autoRotate} view={view.name} viewNonce={view.nonce} onMeasure={onMeasure} preset={spin ? 'studio' : preset} quality={spin ? 'low' : quality} onFps={onFps} onApi={onApi} onContextLost={() => dropTier('context lost')} initialCamera={initialCamera} hotspots={spin ? undefined : HOTSPOTS[active.id]} onPick={setSpot} focus={spot?.pos} spinModel={spin} />
          </ViewerBoundary>
        </Suspense>
        )}
      </div>

      {(modelLoading || !ready) && !turntable && active.source !== 'photos' && (
        <LoadOverlay progress={progress} hue={active.hue} name={active.name} onReady={() => setReady(true)} />
      )}

      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_0%,rgba(255,255,255,0.75),transparent_55%)] dark:bg-[radial-gradient(120%_80%_at_50%_0%,rgba(90,110,255,0.14),transparent_60%)]" />

      {showBar && (
        <div className="absolute inset-x-0 top-0 z-40 h-[3px] bg-black/5 dark:bg-white/10">
          <div className="h-full bg-gradient-to-r from-indigo-500 to-fuchsia-500 transition-[width] duration-200" style={{ width: `${Math.max(6, progress)}%` }} />
        </div>
      )}

      <div className="absolute inset-x-0 top-0 z-30 flex flex-col gap-2.5 p-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="credit-row">
          <span className="credit-line">Created by Mohamed Mostafa</span>
        </div>
        <div className="flex items-start justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setHome(true)
              setCategory(null)
              setQuery('')
              setResults([])
              setTurntable(null)
              setChoice(null)
              setSpot(null)
              setSheetOpen(false)
            }}
            aria-label={lang === 'ar' ? 'الرئيسية' : 'Home'}
            className="glass logo-button flex shrink-0 items-center gap-3.5 rounded-full px-4 py-2 transition active:scale-95"
          >
            <span className="mark-3d shrink-0">3D</span>
            <div className="leading-none">
              {lang === 'ar' ? (
                <span className="wordmark-ar" dir="rtl">برا الصندوق</span>
              ) : (
                <span className="wordmark-en">Out of the Box</span>
              )}
            </div>
          </button>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
              className="glass grid h-11 min-w-11 place-items-center rounded-full px-3 text-[11px] font-bold tracking-tight transition active:scale-95"
              aria-label="Switch language"
            >
              {lang === 'ar' ? 'EN' : 'ع'}
            </button>
            <button
              onClick={() => setTheme(dark ? 'light' : 'dark')}
              aria-label="Toggle dark mode"
              className="glass grid h-11 w-11 place-items-center rounded-full transition active:scale-95"
            >
              {dark ? <SunIcon /> : <MoonIcon />}
            </button>
          </div>
        </div>
        <SearchBar value={query} onChange={setQuery} onSubmit={() => {}} loading={searching} placeholder={t.searchPlaceholder} />
        <div className="modes" role="group" aria-label={lang === 'ar' ? 'طريقة العرض' : 'View mode'}>
          {[
            { id: '3d', label: '3D', disabled: !can3d || noModel, why: noModel ? (lang === 'ar' ? 'موديل 3D مطابق لسه مش متاح للمنتج ده' : 'No matching 3D model for this product yet') : no3dReason },
            {
              id: '360',
              label: lang === 'ar' ? 'لفة 360°' : '360°',
              disabled: !canSpin,
              why: !turntable
                ? (lang === 'ar' ? 'بنجهّز صور المنتج…' : 'Loading photos…')
                : (lang === 'ar' ? `المنتج ده فيه ${photoCount} صورة بس، واللفة محتاجة 3 على الأقل` : `Only ${photoCount} photo${photoCount === 1 ? '' : 's'} for this product; a spin needs at least 3`),
            },
            { id: 'photo', label: lang === 'ar' ? 'صورة' : 'Photo', disabled: !turntable, why: lang === 'ar' ? 'بنجهّز صور المنتج…' : 'Loading photos…' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              className={`mode-btn ${stage === m.id ? 'on' : ''}`}
              disabled={m.disabled}
              aria-pressed={stage === m.id}
              title={m.disabled ? m.why : m.label}
              onClick={() => {
                if (m.disabled) return
                setViewMode(m.id)
                if (m.id !== '3d' && turntable?.reason) setTurntable({ ...turntable, reason: '' })
              }}
            >
              {m.label}
              {m.disabled ? <span className="mode-why">{m.why}</span> : null}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          {LIGHTING_LIST.map((l) => (
            <button
              key={l.id}
              onClick={() => { setPreset(l.id); localStorage.setItem('p3d-preset', l.id) }}
              className={`rounded-full px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] transition active:scale-95 ${
                preset === l.id
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'glass text-slate-600 dark:text-slate-300'
              }`}
            >
              {t[l.id]}
            </button>
          ))}
        </div>
        {error && (
          <p className="mx-auto max-w-md rounded-full bg-red-500/10 px-3 py-1.5 text-center text-[11px] font-medium text-red-600 dark:text-red-300">
            {error}
          </p>
        )}
      </div>

      <div className={`pointer-events-none absolute inset-x-0 bottom-[160px] z-20 ${noModel ? 'hidden' : 'flex'} justify-center px-6`}>
        <div className="glass flex max-w-[300px] items-center gap-2 rounded-full px-3 py-1.5 text-center">
          <p className="max-w-[190px] truncate text-[12px] font-semibold leading-tight tracking-tight">{active.name}</p>
          <div className="flex items-center gap-1.5">
            <span className="rounded-full bg-black/[0.06] px-2 py-0.5 text-[8px] font-semibold uppercase tracking-[0.12em] text-slate-600 dark:bg-white/10 dark:text-slate-300">
              {active.source === 'photos' ? (lang === 'ar' ? 'صور رسمية' : 'Official photos') : t['source' + (active.source === 'sketchfab' ? 'Sketchfab' : active.source === 'ai' ? 'Ai' : 'Demo')]}
            </span>
            {active.author && (
              <span className="max-w-[110px] truncate rounded-full bg-black/[0.04] px-2 py-0.5 text-[8px] font-medium text-slate-500 dark:bg-white/[0.06] dark:text-slate-400">
                {t.by} {active.author}
              </span>
            )}
            {results.length > 1 && (
              <button
                onClick={() => setSheetOpen((s) => !s)}
                className="pointer-events-auto rounded-full bg-slate-900/90 px-2 py-0.5 text-[8px] font-semibold uppercase tracking-[0.12em] text-white dark:bg-white dark:text-slate-900"
              >
                {results.length} {t.results}
              </button>
            )}
          </div>
        </div>
      </div>

      {turntable && (
        <div className="absolute inset-x-3 top-[196px] z-20">
          <div className="glass mx-auto flex max-w-md items-center gap-2 overflow-hidden rounded-full px-3 py-1.5">
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-[8px] font-bold text-white">360</span>
            <p className="min-w-0 flex-1 truncate text-[10px] font-medium text-slate-600 dark:text-slate-300">
              {lang === 'ar' ? 'مفيش موديل 3D — بنلفّ صور المنتج' : 'No 3D model — turning its photos'}
            </p>
          </div>
        </div>
      )}

      {(spin || stalled) && (
        <div className="absolute inset-x-3 top-[196px] z-20">
          <div className="glass mx-auto flex max-w-md items-start gap-2 overflow-hidden rounded-2xl px-3 py-2">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-[9px] font-bold text-white">360</span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="break-words text-[11px] font-semibold leading-snug">
                {spin
                  ? (lang === 'ar' ? 'وضع 360° — الموديل ده تقيل' : '360° mode — heavy model')
                  : (lang === 'ar' ? 'الموديل ده بياخد وقت' : 'This model is slow to load')}
              </p>
              <p className="mt-0.5 break-words text-[9.5px] leading-snug text-slate-500 dark:text-slate-400">
                {spin
                  ? (lang === 'ar' ? `بيتحرك لوحده بسلاسة (≈${estMb(active.est).toFixed(0)} ميجا)` : `Auto-spins smoothly (≈${estMb(active.est).toFixed(0)} MB)`)
                  : (lang === 'ar' ? 'تقدر تجرّب نتيجة أخف' : 'You can try a lighter result')}
              </p>
            </div>
            {lightest ? (
              <button
                type="button"
                onClick={() => { selectResult(lightest); setStalled(false) }}
                className="shrink-0 rounded-full bg-slate-900 px-3 py-1.5 text-[10px] font-semibold text-white dark:bg-white dark:text-slate-900"
              >
                {lang === 'ar' ? `أخف: ${estMb(lightest.est).toFixed(1)} ميجا` : `Lighter: ${estMb(lightest.est).toFixed(1)} MB`}
              </button>
            ) : null}
            {spin ? (
              <button
                type="button"
                onClick={() => setSpinOff(true)}
                className="shrink-0 rounded-full border border-black/10 px-2.5 py-1.5 text-[10px] font-medium dark:border-white/20"
              >
                {lang === 'ar' ? 'الجودة الكاملة' : 'Full quality'}
              </button>
            ) : null}
          </div>
        </div>
      )}

      <InfoPanel open={infoOpen} product={active} onClose={() => setInfoOpen(false)} t={t} />

      <HotspotCard spot={spot} onClose={() => setSpot(null)} t={t} lang={lang} />

      <ResultsSheet
        open={sheetOpen}
        results={results}
        activeId={active.id}
        onSelect={selectResult}
        onClose={() => setSheetOpen(false)}
        mode={mode}
        query={query}
        t={t}
      />

      {!turntable && (
      <>
      <button
        onClick={() => setCompareOpen(true)}
        className="glass absolute bottom-[206px] start-3 z-20 flex items-center gap-1.5 rounded-full px-3 py-2 text-[10px] font-semibold shadow-lg transition active:scale-95"
      >
        <span className="grid h-4 w-4 place-items-center rounded-full bg-slate-900 text-[8px] font-bold text-white dark:bg-white dark:text-slate-900">⇄</span>
        {t.compare}
      </button>

      <button
        onClick={() => setArOpen(true)}
        className="glass absolute bottom-[206px] end-3 z-20 flex items-center gap-1.5 rounded-full px-3 py-2 text-[10px] font-semibold shadow-lg transition active:scale-95"
      >
        <span className="grid h-4 w-4 place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-[8px] font-bold text-white">AR</span>
        {t.viewInRoom}
      </button>
      </>
      )}

      {/* On-screen orbit pad: the same moves as a finger drag, for anyone who cannot drag. */}
      <div className="orbit-pad" role="group" aria-label={lang === 'ar' ? 'تحكم الدوران' : 'Orbit controls'}>
        <button type="button" aria-label={lang === 'ar' ? 'لف لليسار' : 'Rotate left'} onClick={() => (noModel ? ttApi.current.turn?.(-1) : viewerApi.current.nudge?.({ dTheta: 0.32 }))}>↺</button>
        <button type="button" aria-label={lang === 'ar' ? 'لف لليمين' : 'Rotate right'} onClick={() => (noModel ? ttApi.current.turn?.(1) : viewerApi.current.nudge?.({ dTheta: -0.32 }))}>↻</button>
        <button type="button" aria-label={lang === 'ar' ? 'فوق' : 'Up'} onClick={() => (noModel ? ttApi.current.zoom?.(1.12) : viewerApi.current.nudge?.({ dPhi: -0.22 }))}>↑</button>
        <button type="button" aria-label={lang === 'ar' ? 'تحت' : 'Down'} onClick={() => (noModel ? ttApi.current.zoom?.(0.9) : viewerApi.current.nudge?.({ dPhi: 0.22 }))}>↓</button>
        <button type="button" aria-label={lang === 'ar' ? 'تكبير' : 'Zoom in'} onClick={() => (noModel ? ttApi.current.zoom?.(1.18) : viewerApi.current.nudge?.({ zoom: 0.86 }))}>＋</button>
        <button type="button" aria-label={lang === 'ar' ? 'تصغير' : 'Zoom out'} onClick={() => (noModel ? ttApi.current.zoom?.(0.85) : viewerApi.current.nudge?.({ zoom: 1.16 }))}>−</button>
        <button type="button" aria-label={lang === 'ar' ? 'إعادة الضبط' : 'Reset view'} onClick={() => (noModel ? ttApi.current.reset?.() : reset())}>⟳</button>
      </div>

      <CompareSheet open={compareOpen} base={active} onClose={() => setCompareOpen(false)} t={t} dark={dark} />

      <ArSheet open={arOpen} url={active.url} name={active.name} onClose={() => setArOpen(false)} t={t} />

      {toast && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[196px] z-40 flex justify-center">
          <div className="rounded-full bg-slate-900/90 px-3.5 py-1.5 text-[11px] font-medium text-white shadow-lg dark:bg-white dark:text-slate-900">
            {toast}
          </div>
        </div>
      )}

      {!turntable && (
      <div className="absolute inset-x-0 bottom-0 z-20 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="glass mx-auto max-w-md rounded-[26px] p-2">
          <div className="grid grid-cols-6 gap-1">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                onClick={() => goView(v.id)}
                className={`rounded-2xl py-2.5 text-[11px] font-medium tracking-tight transition active:scale-95 ${
                  view.name === v.id
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-600 hover:bg-black/5 dark:text-slate-300 dark:hover:bg-white/10'
                }`}
              >
                {t[v.id]}
              </button>
            ))}
          </div>
          <div className="mt-1.5 grid grid-cols-6 gap-1">
            <DockButton active={autoRotate} onClick={() => setAutoRotate((a) => !a)} icon={<AutoRotateIcon />} label={t.autoRotate} />
            <DockButton onClick={reset} icon={<ResetIcon />} label={t.reset} />
            <DockButton onClick={toggleFullscreen} icon={<ExpandIcon />} label={fullscreen ? t.exit : t.fullscreen} />
            <DockButton onClick={() => setInfoOpen((v) => !v)} active={infoOpen} icon={<InfoIcon />} label={t.info} />
            <DockButton onClick={takeScreenshot} icon={<CameraIcon />} label={t.screenshot} />
            <DockButton onClick={share} icon={<ShareIcon />} label={t.share} />
          </div>
        </div>
      </div>
      )}
    </div>
  )
}

function ArSheet({ open, url, name, onClose, t }) {
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    if (!open || window.customElements?.get('model-viewer')) { setLoaded(true); return }
    const s = document.createElement('script')
    s.type = 'module'
    s.src = 'https://ajax.googleapis.com/ajax/libs/model-viewer/4.0.0/model-viewer.min.js'
    s.onload = () => setLoaded(true)
    document.head.appendChild(s)
  }, [open])
  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-50 flex flex-col bg-black/70 backdrop-blur-xl">
          <div className="flex items-center justify-between p-4 text-white">
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-[0.22em] text-white/60">{t.viewInRoom}</p>
              <p className="text-[15px] font-semibold">{name}</p>
            </div>
            <button onClick={onClose} className="rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-semibold">{t.close}</button>
          </div>
          <div className="relative flex-1">
            {loaded ? (
              <model-viewer
                src={url}
                alt={name}
                ar
                ar-modes="webxr scene-viewer quick-look"
                camera-controls
                auto-rotate
                shadow-intensity="1"
                environment-image="neutral"
                style={{ width: '100%', height: '100%', background: 'transparent' }}
              />
            ) : (
              <div className="grid h-full place-items-center text-[12px] text-white/70">{t.loading}…</div>
            )}
          </div>
          <p className="p-4 text-center text-[10px] leading-relaxed text-white/60">{t.arHint}</p>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function LoadOverlay({ progress, hue = '#6366f1', name, onReady }) {
  useEffect(() => {
    if (progress >= 100) {
      const t = setTimeout(onReady, 450)
      return () => clearTimeout(t)
    }
  }, [progress, onReady])
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-4">
      <div className="absolute inset-0 backdrop-blur-2xl" style={{ background: `radial-gradient(60% 45% at 50% 45%, ${hue}55, transparent 70%)` }} />
      <div className="relative flex flex-col items-center gap-3">
        <div className="relative grid h-16 w-16 place-items-center">
          <svg viewBox="0 0 44 44" className="absolute inset-0 h-full w-full -rotate-90">
            <circle cx="22" cy="22" r="19" fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="3" />
            <circle cx="22" cy="22" r="19" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"
              strokeDasharray={119.4} strokeDashoffset={119.4 - (119.4 * Math.min(100, Math.max(0, progress))) / 100}
              className="transition-[stroke-dashoffset] duration-300" />
          </svg>
          <span className="text-[11px] font-semibold tabular-nums">{Math.round(progress)}%</span>
        </div>
        <p className="text-[11px] font-medium tracking-tight text-slate-500 dark:text-slate-400">Loading {name}…</p>
      </div>
    </div>
  )
}

function DockButton({ icon, label, onClick, active }) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-col items-center gap-1 rounded-2xl py-2 text-[9px] font-medium leading-tight transition active:scale-95 ${
        active
          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
          : 'text-slate-600 hover:bg-black/5 dark:text-slate-300 dark:hover:bg-white/10'
      }`}
    >
      {icon}
      <span className="tracking-tight">{label}</span>
    </button>
  )
}

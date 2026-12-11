import { useEffect, useMemo, useRef, useState } from 'react'

/**
 * 360° turntable built from product photos (used when a product has no usable 3D model).
 * One finger drags it round with momentum, pinch zooms, double-tap snaps back, and it
 * keeps turning on its own until someone touches it.
 */
export default function Turntable({ images, name, single, onApi }) {
  const frames = useMemo(
    () =>
      (images || [])
        .filter(Boolean)
        // Logos and vector marks make a turntable look broken; keep real photos only.
        .filter((u) => {
          let raw = u
          try { raw = decodeURIComponent(u) } catch { /* keep as is */ }
          return !/\.svg(\?|$)/i.test(raw) && !/logo/i.test(raw)
        })
        .slice(0, 6),
    [images],
  )
  const framesToUse = single ? frames.slice(0, 1) : frames
  const [index, setIndex] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [touched, setTouched] = useState(false)
  const drag = useRef({ active: false, x: 0, t: 0, v: 0, id: null })
  const raf = useRef(0)
  const pinch = useRef({ dist: 0, zoom: 1 })
  const taps = useRef({ at: 0 })

  useEffect(() => {
    setIndex(0)
    setZoom(1)
  }, [frames.join('|')])

  // Gentle auto-rotation while nobody is dragging.
  useEffect(() => {
    if (framesToUse.length < 2 || touched) return undefined
    const id = setInterval(() => setIndex((i) => (i + 1) % frames.length), 2200)
    return () => clearInterval(id)
  }, [framesToUse.length, touched])

  // Momentum: keep stepping frames while the finger's last flick still has speed.
  const coast = () => {
    cancelAnimationFrame(raf.current)
    const step = () => {
      const v = drag.current.v
      if (Math.abs(v) < 0.35) return
      drag.current.v *= 0.92
      if (frames.length > 1) {
        setIndex((i) => {
          const next = i + (v > 0 ? 1 : -1)
          return (next + frames.length) % frames.length
        })
      }
      raf.current = requestAnimationFrame(step)
    }
    raf.current = requestAnimationFrame(step)
  }
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const start = (e) => {
    const pts = e.touches ? [...e.touches] : [e]
    if (pts.length >= 2) {
      pinch.current = { dist: Math.hypot(pts[0].clientX - pts[1].clientX, pts[0].clientY - pts[1].clientY), zoom }
      drag.current.active = false
      return
    }
    setTouched(true)
    drag.current = { active: true, x: pts[0].clientX, t: performance.now(), v: 0, id: e.pointerId ?? null }
  }

  const move = (e) => {
    const pts = e.touches ? [...e.touches] : [e]
    if (pts.length >= 2 && pinch.current.dist) {
      const d = Math.hypot(pts[0].clientX - pts[1].clientX, pts[0].clientY - pts[1].clientY)
      setZoom(Math.min(2.4, Math.max(0.8, (pinch.current.zoom * d) / pinch.current.dist)))
      return
    }
    if (!drag.current.active) return
    const dx = pts[0].clientX - drag.current.x
    const now = performance.now()
    const dt = Math.max(16, now - drag.current.t)
    drag.current.v = (dx / dt) * 6
    drag.current.x = pts[0].clientX
    drag.current.t = now
    if (frames.length > 1 && Math.abs(dx) > 14) {
      setIndex((i) => (i + (dx > 0 ? 1 : -1) + frames.length) % frames.length)
    }
  }

  const end = () => {
    if (drag.current.active) coast()
    drag.current.active = false
    pinch.current.dist = 0
  }

  const onTap = () => {
    const now = performance.now()
    if (now - taps.current.at < 320) {
      setZoom(1)
      setIndex(0)
      taps.current.at = 0
      return
    }
    taps.current.at = now
  }

  // The buttons in the toolbar drive the same state the finger does.
  useEffect(() => {
    if (!onApi) return
    onApi({
      turn: (dir) => { setTouched(true); setIndex((i) => (i + (dir > 0 ? 1 : -1) + frames.length) % frames.length) },
      zoom: (f) => setZoom((z) => Math.min(2.4, Math.max(0.8, z * f))),
      reset: () => { setZoom(1); setIndex(0) },
    })
  }, [onApi, frames.length])

  if (!framesToUse.length) return null

  return (
    <div
      className="tt-stage"
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onPointerLeave={end}
      onClick={onTap}
      onTouchStart={start}
      onTouchMove={move}
      onTouchEnd={end}
    >
      <div className={`tt-plate ${framesToUse.length < 2 ? 'tt-single' : ''}`}>
        {framesToUse.map((src, k) => (
          <div
            key={`${src}-${k}`}
            className={`tt-frame ${k === index ? 'on' : ''}`}
            style={{ transform: `scale(${zoom})`, transition: 'opacity 900ms ease, transform 220ms ease' }}
          >
            <img src={src} alt={name} draggable={false} />
          </div>
        ))}
      </div>
      <div className="tt-disc" aria-hidden="true" />
      {!single && framesToUse.length > 1 && (
        <div className="tt-dots" aria-hidden="true">
          {framesToUse.map((src, k) => (
            <span key={src + k} className={k === index ? 'on' : ''} />
          ))}
        </div>
      )}
    </div>
  )
}

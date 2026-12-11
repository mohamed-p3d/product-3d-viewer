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
  const [tilt, setTilt] = useState({ x: 0, y: 0 })
  const tiltRef = useRef({ x: 0, y: 0 })
  const solo = framesToUse.length < 2
  const drag = useRef({ active: false, x: 0, t: 0, v: 0, id: null })
  const raf = useRef(0)
  const pinch = useRef({ dist: 0, zoom: 1 })
  const taps = useRef({ at: 0 })

  useEffect(() => {
    setIndex(0)
    setZoom(1)
    setTilt({ x: 0, y: 0 })
    tiltRef.current = { x: 0, y: 0 }
  }, [frames.join('|')])

  // A single photo still turns: the finger tilts it in perspective instead of stepping frames.
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
  const tiltTo = (nx, ny) => {
    const next = { x: clamp(nx, -14, 14), y: clamp(ny, -22, 22) }
    tiltRef.current = next
    setTilt(next)
  }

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
      } else {
        const t = tiltRef.current
        tiltTo(t.x, t.y + v * 3.2)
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
    drag.current = { active: true, x: pts[0].clientX, y: pts[0].clientY, t: performance.now(), v: 0, id: e.pointerId ?? null }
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
    const dy = pts[0].clientY - (drag.current.y ?? pts[0].clientY)
    drag.current.y = pts[0].clientY
    if (frames.length > 1 && Math.abs(dx) > 14) {
      setIndex((i) => (i + (dx > 0 ? 1 : -1) + frames.length) % frames.length)
    } else if (frames.length <= 1) {
      const t = tiltRef.current
      tiltTo(t.x - dy * 0.22, t.y + dx * 0.42)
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
      tiltTo(0, 0)
      setTouched(false)
      taps.current.at = 0
      return
    }
    taps.current.at = now
  }

  // The buttons in the toolbar drive the same state the finger does.
  useEffect(() => {
    if (!onApi) return
    onApi({
      turn: (dir) => {
        setTouched(true)
        if (frames.length > 1) setIndex((i) => (i + (dir > 0 ? 1 : -1) + frames.length) % frames.length)
        else tiltTo(tiltRef.current.x, tiltRef.current.y + dir * 16)
      },
      zoom: (f) => setZoom((z) => Math.min(2.4, Math.max(0.8, z * f))),
      reset: () => { setZoom(1); setIndex(0); tiltTo(0, 0); setTouched(false) },
    })
  }, [onApi, frames.length, solo])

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
            style={{
              transform: solo
                ? `perspective(1000px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) scale(${(zoom * (1 + Math.abs(tilt.y) / 130)).toFixed(3)})`
                : `scale(${zoom})`,
              transition: drag.current.active ? 'opacity 900ms ease' : 'opacity 900ms ease, transform 260ms ease',
            }}
          >
            <img
              src={src}
              alt={name}
              draggable={false}
              style={solo && touched ? { animation: 'none' } : undefined}
            />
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

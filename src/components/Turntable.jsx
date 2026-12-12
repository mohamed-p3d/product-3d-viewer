import { useEffect, useMemo, useRef, useState } from 'react'

/**
 * Photo mode: the product is one rigid layer inside a small studio scene.
 * Nothing about the product is skewed - the depth comes from the product layer
 * sliding over a still backdrop, with the contact shadow and a light sheen
 * answering the movement. Frames from a real 360 shoot step on drag instead.
 */
export default function Turntable({ images, name, single, onApi }) {
  const frames = useMemo(
    () =>
      (images || [])
        .filter(Boolean)
        .filter((u) => {
          let raw = u
          try { raw = decodeURIComponent(u) } catch { /* keep as is */ }
          return !/\.svg(\?|$)/i.test(raw) && !/logo/i.test(raw)
        })
        .slice(0, 6),
    [images],
  )
  const framesToUse = single ? frames.slice(0, 1) : frames
  const solo = framesToUse.length < 2

  const [index, setIndex] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  
  const [touched, setTouched] = useState(false)

  const posRef = useRef({ x: 0, y: 0 })
  const drag = useRef({ active: false, x: 0, y: 0, vx: 0, vy: 0, t: 0 })
  const raf = useRef(0)
  const pinch = useRef({ dist: 0, zoom: 1 })
  const taps = useRef({ at: 0 })

  const LIMIT = 16
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
  const move = (nx, ny) => {
    const next = { x: clamp(nx, -LIMIT, LIMIT), y: clamp(ny, -LIMIT * 0.6, LIMIT * 0.6) }
    posRef.current = next
    setPos(next)
  }

  useEffect(() => {
    setIndex(0)
    setZoom(1)
    move(0, 0)
  }, [frames.join('|')])

  // A single photo still feels alive: it drifts a little on its own until touched.
  useEffect(() => {
    if (!solo || touched) return undefined
    let t = 0
    const step = () => {
      t += 16
      move(Math.sin(t / 1500) * 11, Math.sin(t / 2100) * 3)
      raf.current = requestAnimationFrame(step)
    }
    raf.current = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf.current)
  }, [solo, touched])

  // Momentum: the layer keeps drifting, then settles back to centre.
  const coast = () => {
    cancelAnimationFrame(raf.current)
    const step = () => {
      const d = drag.current
      d.vx *= 0.9
      d.vy *= 0.9
      if (Math.abs(d.vx) < 0.06 && Math.abs(d.vy) < 0.06) {
        const p = posRef.current
        if (Math.abs(p.x) < 0.4 && Math.abs(p.y) < 0.4) { move(0, 0); return }
        move(p.x * 0.86, p.y * 0.86)
        raf.current = requestAnimationFrame(step)
        return
      }
      const p = posRef.current
      move(p.x + d.vx, p.y + d.vy)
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
    cancelAnimationFrame(raf.current)
    setTouched(true)
    drag.current = { active: true, x: pts[0].clientX, y: pts[0].clientY, vx: 0, vy: 0, t: performance.now() }
  }

  const onMove = (e) => {
    const pts = e.touches ? [...e.touches] : [e]
    if (pts.length >= 2 && pinch.current.dist) {
      const d = Math.hypot(pts[0].clientX - pts[1].clientX, pts[0].clientY - pts[1].clientY)
      setZoom(clamp((pinch.current.zoom * d) / pinch.current.dist, 0.85, 2.2))
      return
    }
    const d = drag.current
    if (!d.active) return
    const dx = pts[0].clientX - d.x
    const dy = pts[0].clientY - d.y
    const now = performance.now()
    const dt = Math.max(16, now - d.t)
    d.vx = (dx / dt) * 9
    d.vy = (dy / dt) * 6
    d.x = pts[0].clientX
    d.y = pts[0].clientY
    d.t = now
    if (!solo && Math.abs(dx) > 16) {
      setIndex((i) => (i + (dx > 0 ? 1 : -1) + frames.length) % frames.length)
      return
    }
    const p = posRef.current
    move(p.x + dx * 0.55, p.y + dy * 0.4)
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
      move(0, 0)
      setTouched(false)
      taps.current.at = 0
      return
    }
    taps.current.at = now
  }

  // The on-screen pad drives the same state the finger does.
  useEffect(() => {
    if (!onApi) return
    onApi({
      turn: (dir) => {
        setTouched(true)
        if (!solo) setIndex((i) => (i + (dir > 0 ? 1 : -1) + frames.length) % frames.length)
        else { cancelAnimationFrame(raf.current); move(posRef.current.x + dir * 9, posRef.current.y) }
      },
      zoom: (f) => setZoom((z) => clamp(z * f, 0.85, 2.2)),
      reset: () => { setZoom(1); setIndex(0); move(0, 0); setTouched(false) },
    })
  }, [onApi, frames.length, solo])

  if (!framesToUse.length) return null

  const px = pos.x
  const py = pos.y
  const sheen = 0.5 + px / (LIMIT * 2)

  return (
    <div
      className="tt-stage studio light"
      onPointerDown={start}
      onPointerMove={onMove}
      onPointerUp={end}
      onPointerCancel={end}
      onPointerLeave={end}
      onClick={onTap}
      onTouchStart={start}
      onTouchMove={onMove}
      onTouchEnd={end}
    >
      <div className="st-scene">
        <div className="st-bg" />
        <div className="st-glow" />
        <div className="st-floor" />
        <div
          className="st-body"
          style={{ transform: `translate3d(${px}px, ${py}px, 0) scale(${zoom})` }}
        >
          {framesToUse.map((src, k) => (
            <img
              key={`${src}-${k}`}
              className={`st-layer ${k === index ? 'on' : ''}`}
              src={src}
              alt={name}
              draggable={false}
            />
          ))}
          <div className="st-sheen" style={{ '--sheen': sheen }} />
        </div>
        <div
          className="st-shadow"
          style={{
            transform: `translateX(-50%) translateX(${px * 0.6}px) scale(${(1 - py / 120).toFixed(3)}, 1)`,
            opacity: 0.55 + Math.abs(px) / 90,
          }}
        />
      </div>
      {!solo && framesToUse.length > 1 && (
        <div className="tt-dots" aria-hidden="true">
          {framesToUse.map((src, k) => (
            <span key={src + k} className={k === index ? 'on' : ''} />
          ))}
        </div>
      )}
    </div>
  )
}

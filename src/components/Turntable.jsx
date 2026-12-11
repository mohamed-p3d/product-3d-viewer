import { useEffect, useMemo, useState } from 'react'

/**
 * 360° turntable built from product photos (used when a product has no usable 3D model).
 * The photos sit on a light product plate so a white studio background reads as part of the
 * design instead of a pasted white rectangle on the dark stage. Frames crossfade while each
 * one turns slightly, so it reads as one object rotating rather than a slideshow.
 */
export default function Turntable({ images, name, single }) {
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
  const [loaded, setLoaded] = useState(0)

  useEffect(() => {
    setIndex(0)
    setLoaded(0)
  }, [frames.join('|')])

  useEffect(() => {
    if (framesToUse.length < 2) return undefined
    const id = setInterval(() => setIndex((i) => (i + 1) % frames.length), 2200)
    return () => clearInterval(id)
  }, [framesToUse.length])

  if (!framesToUse.length) return null

  return (
    <div className="tt-stage">
      <div className={`tt-plate ${framesToUse.length < 2 ? 'tt-single' : ''}`}>
        {framesToUse.map((src, k) => (
          <div key={`${src}-${k}`} className={`tt-frame ${k === index ? 'on' : ''}`}>
            <img
              src={src}
              alt={name}
              draggable={false}
              onLoad={() => setLoaded((n) => n + 1)}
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
      {!loaded && <div className="tt-loading">…</div>}
    </div>
  )
}

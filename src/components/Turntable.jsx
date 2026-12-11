import { useEffect, useMemo, useState } from 'react'

/**
 * 360° turntable built from official product photos.
 * Used when a product has no usable 3D model: the frames crossfade on a shared stage
 * while each one turns slightly, so it reads as one object rotating, not a slideshow.
 */
export default function Turntable({ images, name }) {
  const frames = useMemo(() => (images || []).filter(Boolean).slice(0, 6), [images])
  const [index, setIndex] = useState(0)
  const [loaded, setLoaded] = useState(0)

  useEffect(() => {
    setIndex(0)
    setLoaded(0)
  }, [frames.join('|')])

  useEffect(() => {
    if (frames.length < 2) return undefined
    const id = setInterval(() => setIndex((i) => (i + 1) % frames.length), 2000)
    return () => clearInterval(id)
  }, [frames.length])

  if (!frames.length) return null

  return (
    <div className="tt-stage">
      <div className="tt-disc" aria-hidden="true" />
      <div className="tt-glow" aria-hidden="true" />
      {frames.map((src, k) => (
        <div key={`${src}-${k}`} className={`tt-frame ${k === index ? 'on' : ''}`}>
          <img
            src={src}
            alt={name}
            draggable={false}
            onLoad={() => setLoaded((n) => n + 1)}
          />
        </div>
      ))}
      <div className="tt-shadow" aria-hidden="true" />
      {frames.length > 1 && (
        <div className="tt-dots" aria-hidden="true">
          {frames.map((src, k) => (
            <span key={src + k} className={k === index ? 'on' : ''} />
          ))}
        </div>
      )}
      {!loaded && <div className="tt-loading">…</div>}
    </div>
  )
}

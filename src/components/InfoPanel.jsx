import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { SPECS } from '../lib/specs'
import { fetchProductInfo } from '../lib/api'

export default function InfoPanel({ open, product, onClose, t }) {
  const spec = SPECS[product.id]
  const [info, setInfo] = useState(null)
  const [infoState, setInfoState] = useState('idle')

  useEffect(() => {
    let alive = true
    if (!open || !product?.id) return undefined
    setInfo(null)
    setInfoState('loading')
    fetchProductInfo(product)
      .then((data) => { if (alive) { setInfo(data); setInfoState(data ? 'ready' : 'offline') } })
      .catch(() => { if (alive) setInfoState('offline') })
    return () => { alive = false }
  }, [open, product?.id])

  const colors = spec?.colors?.length ? spec.colors : (info?.colors || [])
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ y: 60, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 40, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 34 }}
          className="absolute inset-x-0 bottom-[152px] z-30 px-3"
        >
          <div className="glass mx-auto max-h-[58vh] max-w-md overflow-y-auto rounded-3xl p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[9px] font-semibold uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">{product.brand}</p>
                <h2 className="mt-1 truncate text-[17px] font-semibold tracking-tight">{product.name}</h2>
              </div>
              <button onClick={onClose} className="shrink-0 rounded-full bg-black/5 px-3 py-1 text-[10px] font-semibold dark:bg-white/10">
                {t.close}
              </button>
            </div>

            {info?.images?.length ? (
              <div className="mt-3">
                <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1">
                  {info.images.map((src) => (
                    <img key={src} src={src} alt={product.name}
                      className="h-36 w-[62%] shrink-0 snap-center rounded-2xl bg-white object-contain p-2 dark:bg-white/5" />
                  ))}
                </div>
                {info.price && (
                  <p className="mt-2 text-[13px] font-semibold">
                    {info.price.currency === 'USD' ? '$' : ''}{info.price.amount.toLocaleString()}{info.price.currency !== 'USD' ? ` ${info.price.currency}` : ''}
                  </p>
                )}
              </div>
            ) : product.thumb ? (
              <div className="mt-3 overflow-hidden rounded-2xl">
                <img src={product.thumb} alt={product.name} className="h-36 w-full object-cover" />
              </div>
            ) : null}

            {colors.length > 0 && (
              <div className="mt-4">
                <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">{t.colors}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {colors.map((c) => (
                    <span key={c.name} className="flex items-center gap-1.5 rounded-full border border-black/10 px-2 py-1 text-[10px] font-medium dark:border-white/15">
                      <span className="h-3 w-3 rounded-full ring-1 ring-black/10" style={{ background: c.hex || 'transparent', border: c.hex ? undefined : '1px dashed #94a3b8' }} />
                      {c.name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {spec?.rows ? (
              <div className="mt-4">
                <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">{t.specs}</p>
                <dl className="mt-2 divide-y divide-black/5 text-[11px] dark:divide-white/10">
                  {spec.rows.map(([k, v]) => (
                    <div key={k} className="flex gap-3 py-1.5">
                      <dt className="w-[92px] shrink-0 text-slate-500 dark:text-slate-400">{k}</dt>
                      <dd className="flex-1 font-medium leading-snug">{v}</dd>
                    </div>
                  ))}
                </dl>
                <a href={spec.source} target="_blank" rel="noreferrer" className="mt-2 inline-block text-[10px] font-medium text-indigo-600 underline underline-offset-2 dark:text-indigo-400">
                  {spec.source.replace('https://', '')}
                </a>
              </div>
            ) : (
              <p className="mt-4 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                No verified spec sheet for this product yet. The panel only shows facts we can source.
              </p>
            )}

            {info?.source && (
              <p className="mt-3 text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
                {info.source.type === 'official' ? t.officialSource : t.alternateSource}{' '}
                <a href={info.source.url} target="_blank" rel="noreferrer" className="font-medium text-indigo-600 underline underline-offset-2 dark:text-indigo-400">
                  {info.source.url.replace('https://', '')}
                </a>
                {info.note ? ` · ${info.note}` : ''}
              </p>
            )}
            {infoState === 'loading' && (
              <p className="mt-3 text-[10px] text-slate-400 dark:text-slate-500">{t.loadingInfo}</p>
            )}

            <div className="mt-4 rounded-2xl bg-black/[0.04] p-3 text-[10px] leading-relaxed text-slate-500 dark:bg-white/[0.06] dark:text-slate-400">
              <p>
                3D model by {product.author || 'unknown'} · {product.license || 'unknown licence'} ·{' '}
                {product.faces ? `${product.faces.toLocaleString()} triangles` : ''}
              </p>
              {product.viewerUrl && (
                <a href={product.viewerUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block font-medium text-indigo-600 underline underline-offset-2 dark:text-indigo-400">
                  Original on Sketchfab
                </a>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

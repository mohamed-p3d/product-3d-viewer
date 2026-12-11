import { AnimatePresence, motion } from 'framer-motion'


function estMb(bytes) {
  if (!bytes) return '—'
  return (bytes / 1048576).toFixed(1)
}

// green = light enough to load fast on a phone, amber = mid, red = heavy
function weightDot(bytes) {
  const mb = (bytes || 0) / 1048576
  const color = mb <= 6 ? 'bg-emerald-400' : mb <= 16 ? 'bg-amber-400' : 'bg-rose-400'
  return `mr-1 inline-block h-[5px] w-[5px] rounded-full align-middle ${color}`
}

export default function ResultsSheet({ open, results, activeId, onSelect, onClose, mode, query, t }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 30, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 380, damping: 34 }}
          className="absolute inset-x-0 bottom-[152px] z-30 px-3"
        >
          <div className="glass mx-auto max-w-md rounded-3xl p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                {t.notRight}
              </p>
              <button onClick={onClose} className="text-[11px] font-medium text-slate-500 underline-offset-2 hover:underline dark:text-slate-400">
                {t.close}
              </button>
            </div>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {results.map((r) => (
                <button
                  key={r.id}
                  onClick={() => onSelect(r)}
                  className={`w-[86px] shrink-0 overflow-hidden rounded-2xl border text-left transition active:scale-95 ${
                    r.id === activeId
                      ? 'border-slate-900 dark:border-white'
                      : 'border-black/5 dark:border-white/10'
                  }`}
                >
                  <div className="h-[64px] w-full" style={{ background: r.thumb ? `center/cover url(${r.thumb})` : `linear-gradient(140deg, ${r.hue || '#6366f1'}, ${r.hue || '#6366f1'}22)` }}>
                    {!r.thumb && (
                      <span className="grid h-full w-full place-items-center text-[15px] font-bold text-white/90">
                        {r.name.slice(0, 1)}
                      </span>
                    )}
                  </div>
                  <div className="px-1.5 py-1.5">
                    <p className="line-clamp-1 text-[10px] font-semibold leading-tight">{r.name}</p>
                    <p className="mt-0.5 line-clamp-1 text-[9px] text-slate-500 dark:text-slate-400">{t['source' + (r.source === 'sketchfab' ? 'Sketchfab' : r.source === 'ai' ? 'Ai' : 'Demo')]}</p>
                    {r.faces ? (
                      <p className="mt-0.5 line-clamp-1 text-[9px] tabular-nums text-slate-400 dark:text-slate-500">
                        <span className={weightDot(r.est)} />
                        {r.faces.toLocaleString('en-US')} · ≈{estMb(r.est)} MB
                      </p>
                    ) : null}
                  </div>
                </button>
              ))}
            </div>
            {mode === 'demo' && (
              <p className="mt-1.5 text-[10px] leading-snug text-slate-500 dark:text-slate-400">
                {t.cachedNote(query)}
              </p>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function sourceLabel(source) {
  if (source === 'sketchfab') return 'Sketchfab'
  if (source === 'ai') return 'AI-generated'
  if (source === 'cached') return 'Cached'
  return 'Demo model'
}

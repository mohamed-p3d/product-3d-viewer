import { AnimatePresence, motion } from 'framer-motion'

export default function HotspotCard({ spot, onClose, t, lang }) {
  const ar = lang !== 'en'
  return (
    <AnimatePresence>
      {spot && (
        <motion.div
          initial={{ opacity: 0, y: 14, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.97 }}
          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          className="absolute inset-x-3 bottom-[168px] z-40"
        >
          <div className="mx-auto max-w-md rounded-3xl border border-black/10 bg-white/95 p-3.5 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-[#0d1017]/95">
            <div className="flex items-start justify-between gap-3">
              <p className="text-[13px] font-semibold tracking-tight">{ar ? spot.label : spot.labelEn}</p>
              <button onClick={onClose} className="shrink-0 rounded-full bg-black/5 px-2.5 py-1 text-[10px] font-semibold dark:bg-white/10">
                {t.close}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
              {ar ? spot.desc : spot.descEn}
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { Environment, useGLTF } from '@react-three/drei'
import { AnimatePresence, motion } from 'framer-motion'
import * as THREE from 'three'
import { CATALOG } from '../lib/catalog'
import { SPECS } from '../lib/specs'

useGLTF.setDecoderPath('/draco/')

function NormalizedModel({ url }) {
  const { scene } = useGLTF(url, true)
  const obj = useMemo(() => {
    const root = scene.clone(true)
    const box = new THREE.Box3().setFromObject(root)
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    const max = Math.max(size.x, size.y, size.z) || 1
    const s = 1.8 / max
    root.scale.setScalar(s)
    root.position.set(-center.x * s, -center.y * s, -center.z * s)
    return root
  }, [scene])
  return <primitive object={obj} />
}

function Stage({ url, rotation, dark }) {
  return (
    <Canvas dpr={[1, 1.5]} gl={{ antialias: true }} camera={{ position: [0, 0.15, 4.2], fov: 40 }}>
      <color attach="background" args={[dark ? '#0b0c10' : '#f2f3f7']} />
      <ambientLight intensity={0.75} />
      <directionalLight position={[3, 5, 4]} intensity={2.6} />
      <directionalLight position={[-4, 2, -3]} intensity={1.1} />
      <Suspense fallback={null}>
        <group rotation={[0, rotation, 0]}>
          <NormalizedModel url={url} />
        </group>
        <Environment files="/hdri/studio_small_09.hdr" environmentIntensity={1.6} />
      </Suspense>
    </Canvas>
  )
}

export default function CompareSheet({ open, base, onClose, t, dark }) {
  const [otherId, setOtherId] = useState(CATALOG[1]?.id)
  const [angle, setAngle] = useState(0.4)
  const [spin, setSpin] = useState(true)
  const raf = useRef(0)

  useEffect(() => {
    if (!open || !spin) return
    let last = performance.now()
    const tick = (now) => {
      const dt = (now - last) / 1000
      last = now
      setAngle((a) => a + dt * 0.5)
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [open, spin])

  const other = CATALOG.find((c) => c.id === otherId) || CATALOG[1]
  const a = SPECS[base.id]
  const b = SPECS[other?.id]
  const aKeys = (a?.rows || []).map((r) => r[0])
  const bKeys = (b?.rows || []).map((r) => r[0])
  const keys = aKeys.filter((k) => bKeys.includes(k))

  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}
          className="absolute inset-0 z-50 flex flex-col bg-[#eef0f5]/95 backdrop-blur-xl dark:bg-[#07080b]/95">
          <div className="flex items-center justify-between p-4 pb-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">{t.compare}</p>
            <button onClick={onClose} className="glass rounded-full px-3 py-1.5 text-[11px] font-semibold">{t.close}</button>
          </div>

          <div className="grid grid-cols-2 gap-2 px-3">
            {[base, other].filter(Boolean).map((p) => (
              <div key={p.id} className="overflow-hidden rounded-2xl bg-white/60 dark:bg-white/5">
                <div className="h-[150px] w-full">
                  <Stage url={p.url} rotation={angle} dark={dark} />
                </div>
                <p className="truncate px-2 py-1.5 text-center text-[10px] font-semibold">{p.name}</p>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-2 px-4 pt-2">
            <button onClick={() => setSpin((s) => !s)} className={`rounded-full px-3 py-1 text-[10px] font-semibold ${spin ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'glass'}`}>
              {t.autoRotate}
            </button>
            <input type="range" min={0} max={6.28} step={0.01} value={angle} onChange={(e) => { setSpin(false); setAngle(+e.target.value) }}
              className="h-1 flex-1 accent-slate-900 dark:accent-white" aria-label="rotate" />
          </div>

          <div className="mt-2 flex gap-2 overflow-x-auto px-3 pb-2">
            {CATALOG.map((p) => (
              <button key={p.id} onClick={() => setOtherId(p.id)}
                className={`w-[64px] shrink-0 overflow-hidden rounded-xl border ${p.id === other?.id ? 'border-slate-900 dark:border-white' : 'border-black/10 dark:border-white/15'}`}>
                <div className="h-[46px] w-full bg-cover bg-center" style={{ backgroundImage: p.thumb ? `url(${p.thumb})` : undefined, background: p.thumb ? undefined : `linear-gradient(140deg, ${p.hue || '#6366f1'}, transparent)` }} />
                <p className="truncate px-1 py-1 text-[8px] font-medium">{p.name}</p>
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
            <div className="glass overflow-hidden rounded-2xl">
              <table className="w-full text-[10px]">
                <thead>
                  <tr className="border-b border-black/5 dark:border-white/10">
                    <th className="p-2 text-start font-medium text-slate-500 dark:text-slate-400" />
                    <th className="p-2 text-start font-semibold">{base.name}</th>
                    <th className="p-2 text-start font-semibold">{other?.name}</th>
                  </tr>
                </thead>
                <tbody>
                  {keys.length === 0 && (
                    <tr><td colSpan={3} className="p-3 text-slate-500 dark:text-slate-400">{t.noSharedSpecs}</td></tr>
                  )}
                  {keys.map((k) => (
                    <tr key={k} className="border-b border-black/5 last:border-0 dark:border-white/10">
                      <td className="p-2 text-slate-500 dark:text-slate-400">{k}</td>
                      <td className="p-2 align-top">{a?.rows.find((r) => r[0] === k)?.[1] || <span className="text-slate-400 dark:text-slate-500">{t.notDocumented}</span>}</td>
                      <td className="p-2 align-top">{b?.rows.find((r) => r[0] === k)?.[1] || <span className="text-slate-400 dark:text-slate-500">{t.notDocumented}</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, OrbitControls, useGLTF } from '@react-three/drei'
import { EffectComposer, Bloom, N8AO, Vignette } from '@react-three/postprocessing'
import * as THREE from 'three'
import { enhanceMaterials } from '../lib/materials'
import { LIGHTING } from '../lib/lighting'

useGLTF.setDecoderPath('/draco/')

const ZERO = new THREE.Vector3(0, 0, 0)
const LOOK_AT = new THREE.Vector3(0, 0.1, 0)

const DIRS = {
  front: [0, 0, 1],
  back: [0, 0, -1],
  left: [-1, 0, 0],
  right: [1, 0, 0],
  top: [0, 1, 0.0001],
  bottom: [0, -1, 0.0001],
}

/** Loads any glTF/GLB and normalizes it: centered on the origin, longest side = 2 units. */
function Model({ url, onMeasure }) {
  const gl = useThree((s) => s.gl)
  const extend = useCallback((loader) => {
    const ktx2 = new KTX2Loader().setTranscoderPath('/basis/').detectSupport(gl)
    loader.setKTX2Loader(ktx2)
  }, [gl])
  const { scene } = useGLTF(url, true, true, extend)
  const prepared = useMemo(() => {
    const root = scene.clone(true)
    root.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true }
    })
    try { enhanceMaterials(root) } catch (e) { console.error('material upgrade failed', e) }
    let box
    try { box = new THREE.Box3().setFromObject(root) } catch (e) { console.error('bounds failed', e); box = new THREE.Box3(new THREE.Vector3(-1,-1,-1), new THREE.Vector3(1,1,1)) }
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    const maxDim = Math.max(size.x, size.y, size.z) || 1
    const s = 2 / maxDim
    root.scale.setScalar(s)
    root.position.set(-center.x * s, -center.y * s, -center.z * s)
    return { object: root, bottom: (-size.y * s) / 2, size: size.multiplyScalar(s) }
  }, [scene])

  useEffect(() => { onMeasure?.(prepared) }, [prepared, onMeasure])
  return <primitive object={prepared.object} />
}


function HotspotMarker({ spot, dark, onPick }) {
  const [hover, setHover] = useState(false)
  return (
    <group position={spot.pos}>
      <mesh
        renderOrder={999}
        onClick={(e) => { e.stopPropagation(); onPick?.(spot) }}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer' }}
        onPointerOut={() => { setHover(false); document.body.style.cursor = 'auto' }}
      >
        <sphereGeometry args={[hover ? 0.055 : 0.042, 24, 24]} />
        <meshBasicMaterial color={hover ? '#ffffff' : '#4f7cff'} toneMapped={false} depthTest={false} depthWrite={false} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.085, 20, 20]} />
        <meshBasicMaterial color="#4f7cff" transparent opacity={0.22} toneMapped={false} depthTest={false} depthWrite={false} />
      </mesh>
    </group>
  )
}

function Scene({ url, theme, autoRotate, view, viewNonce, onMeasure, preset, quality, onFps, hotspots, onPick, focus, spinModel }) {
  const spinRef = useRef(null)
  const { size, camera } = useThree()
  const controls = useThree((s) => s.controls)
  const goal = useRef(null)
  const targetGoal = useRef(LOOK_AT.clone())
  const [bottom, setBottom] = useState(-1)
  const handleMeasure = useCallback((m) => { setBottom(m.bottom); onMeasure?.(m) }, [onMeasure])

  // Narrow screens put a lot of chrome over the stage, so the product sits further back.
  const distance = useMemo(() => (size.width < 640 ? 6.6 : 4.6) * (spinModel ? 1.45 : 1), [size.width, spinModel])

  useEffect(() => {
    const dir = new THREE.Vector3(...(DIRS[view] || DIRS.front)).normalize()
    goal.current = dir.multiplyScalar(distance)
    targetGoal.current = LOOK_AT.clone()
  }, [view, viewNonce, distance])

  useEffect(() => {
    if (!controls) return
    const stop = () => { goal.current = null }
    controls.addEventListener('start', stop)
    return () => controls.removeEventListener('start', stop)
  }, [controls])

  useEffect(() => {
    if (!focus) return
    const spot = new THREE.Vector3(...focus)
    const dir = spot.clone().normalize()
    goal.current = dir.multiplyScalar(distance * 0.95)
    targetGoal.current = spot.clone()
  }, [focus, distance])

  useFrame((state, delta) => {
    if (onFps) onFps(delta)
    if (spinModel && spinRef.current) spinRef.current.rotation.y += delta * 0.55
    const g = goal.current
    if (!g) return
    camera.position.lerp(g, 0.18)
    if (controls) { controls.target.lerp(targetGoal.current, 0.18); controls.update() }
    if (camera.position.distanceTo(g) < 0.02) goal.current = null
  })

  const dark = theme === 'dark'
  const L = LIGHTING[preset] || LIGHTING.studio
  const bg = dark ? L.bgDark : L.bgLight

  return (
    <>
      <ambientLight intensity={L.ambient} />
      <directionalLight position={[3.5, 6, 4]} intensity={L.key} castShadow />
      <directionalLight position={[-4, 2.5, -3]} intensity={L.fill} color={dark ? '#9fb4ff' : '#ffffff'} />
      <directionalLight position={[0, -3, 2]} intensity={L.rim} />
      <Suspense fallback={null}>
        <group ref={spinRef}>
          <Model key={url} url={url} onMeasure={handleMeasure} />
        </group>
        {(hotspots || []).map((h) => (
          <HotspotMarker key={h.id} spot={h} dark={dark} onPick={onPick} />
        ))}
        <Environment key={L.hdr} files={L.hdr} environmentIntensity={L.envIntensity} />
      </Suspense>
      <ContactShadows
        key={theme}
        position={[0, bottom - 0.008, 0]}
        opacity={dark ? 0.86 : 0.5}
        scale={6.5}
        blur={1.9}
        far={3.2}
        resolution={1024}
        color={dark ? '#000000' : '#2a2d36'}
      />
    </>
  )
}

function ApiBridge({ onApi }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls)
  useEffect(() => {
    if (!onApi) return
    onApi({
      capture(transparent = true) {
        const bg = scene.background
        const alpha = gl.getClearAlpha()
        if (transparent) { scene.background = null; gl.setClearAlpha(0) }
        gl.render(scene, camera)
        const url = gl.domElement.toDataURL('image/png')
        scene.background = bg
        gl.setClearAlpha(alpha)
        return url
      },
      getCamera() {
        return {
          pos: camera.position.toArray().map((n) => +n.toFixed(3)),
          target: (controls?.target || new THREE.Vector3()).toArray().map((n) => +n.toFixed(3)),
        }
      },
      setCamera({ pos, target }) {
        if (pos) camera.position.set(...pos)
        if (target && controls) { controls.target.set(...target); controls.update() }
      },
      // Buttons and double-tap reset drive the same camera the finger does.
      nudge({ dTheta = 0, dPhi = 0, zoom = 1 } = {}) {
        if (!controls) return
        const offset = camera.position.clone().sub(controls.target)
        const sph = new THREE.Spherical().setFromVector3(offset)
        sph.theta += dTheta
        sph.phi = THREE.MathUtils.clamp(sph.phi + dPhi, 0.42, Math.PI - 0.42)
        sph.radius = THREE.MathUtils.clamp(sph.radius * zoom, 1.3, 11)
        camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(sph))
        controls.update()
      },
      reset() {
        if (!controls) return
        controls.reset?.()
      },
    })
  }, [onApi, gl, scene, camera, controls])
  return null
}

function Exposure({ value }) {
  const gl = useThree((s) => s.gl)
  useEffect(() => { gl.toneMappingExposure = value }, [gl, value])
  return null
}

function RestoreCamera({ initialCamera }) {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls)
  const done = useRef(false)
  useEffect(() => {
    if (done.current || !initialCamera || !controls) return
    camera.position.set(...initialCamera.pos)
    controls.target.set(...initialCamera.target)
    controls.update()
    done.current = true
  }, [initialCamera, camera, controls])
  return null
}

export default function Viewer({ url, theme, autoRotate, view, viewNonce, onMeasure, preset = 'studio', quality = 'high', onFps, onApi, initialCamera, hotspots, onPick, focus, spinModel, onContextLost }) {
  const L = LIGHTING[preset] || LIGHTING.studio
  return (
    <Canvas
      shadows
      dpr={quality === 'high' ? [1, 2] : 1}
      gl={{ antialias: true, preserveDrawingBuffer: true, alpha: true }}
      camera={{ position: [0, 0.35, 5.6], fov: 40, near: 0.1, far: 120 }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault()
          if (onContextLost) onContextLost()
        })
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.outputColorSpace = THREE.SRGBColorSpace
      }}
    >
      <Exposure value={L.exposure} />
      <ApiBridge onApi={onApi} />
      <RestoreCamera initialCamera={initialCamera} />
      <Scene hotspots={hotspots} onPick={onPick} focus={focus} url={url} theme={theme} autoRotate={autoRotate} view={view} viewNonce={viewNonce} onMeasure={onMeasure} preset={preset} quality={quality} onFps={onFps} spinModel={spinModel} />
      {quality === 'high' && (
      <EffectComposer multisampling={0}>
        <N8AO aoRadius={1.4} intensity={LIGHTING[preset]?.ao ?? 1} quality="performance" halfRes color="#000000" />
        <Bloom intensity={LIGHTING[preset]?.bloom ?? 0.3} luminanceThreshold={0.62} luminanceSmoothing={0.24} mipmapBlur radius={0.7} />
        <Vignette eskil={false} offset={0.22} darkness={theme === 'dark' ? 0.62 : 0.35} />
      </EffectComposer>
      )}
      <OrbitControls
        makeDefault
        enablePan
        enableZoom
        enableRotate
        enableDamping
        dampingFactor={0.08}
        rotateSpeed={0.85}
        zoomSpeed={0.85}
        panSpeed={0.8}
        minDistance={1.3}
        maxDistance={11}
        minPolarAngle={0.42}
        maxPolarAngle={Math.PI - 0.42}
        autoRotate={autoRotate}
        autoRotateSpeed={1.15}
      />
    </Canvas>
  )
}

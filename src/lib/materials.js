import * as THREE from 'three'

/**
 * Upgrades standard PBR materials to MeshPhysicalMaterial with the extra
 * lobes the brief asks for: clearcoat on glossy plastic, sheen on fabric,
 * anisotropy on brushed metal. Textures and colours are preserved.
 */
export function enhanceMaterials(root) {
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return
    if (Array.isArray(o.material)) o.material = o.material.map(upgrade)
    else o.material = upgrade(o.material)
  })
}

function upgrade(m) {
  if (!m || !m.isMeshStandardMaterial) return m
  if (m.isMeshPhysicalMaterial && (m.clearcoat > 0 || m.sheen > 0 || m.anisotropy > 0)) return m

  const physical = new THREE.MeshPhysicalMaterial({
    name: m.name,
    color: m.color ? m.color.clone() : new THREE.Color('#ffffff'),
    map: m.map || null,
    normalMap: m.normalMap || null,
    normalScale: m.normalScale ? m.normalScale.clone() : new THREE.Vector2(1, 1),
    roughnessMap: m.roughnessMap || null,
    metalnessMap: m.metalnessMap || null,
    aoMap: m.aoMap || null,
    aoMapIntensity: m.aoMapIntensity ?? 1,
    emissive: m.emissive ? m.emissive.clone() : new THREE.Color('#000000'),
    emissiveMap: m.emissiveMap || null,
    emissiveIntensity: m.emissiveIntensity ?? 1,
    alphaMap: m.alphaMap || null,
    transparent: m.transparent,
    opacity: m.opacity,
    side: m.side,
    flatShading: m.flatShading,
    vertexColors: m.vertexColors,
    roughness: m.roughness ?? 0.5,
    metalness: m.metalness ?? 0,
    envMapIntensity: m.envMapIntensity ?? 1.45,
  })

  const metal = m.metalness ?? 0
  const rough = m.roughness ?? 0.5

  if (metal > 0.55) {
    physical.anisotropy = 0.55
    physical.anisotropyRotation = Math.PI / 4
    physical.roughness = Math.min(0.45, Math.max(0.18, rough))
  } else if (rough <= 0.3) {
    physical.clearcoat = 1
    physical.clearcoatRoughness = 0.08
  } else if (rough >= 0.62) {
    physical.sheen = 0.7
    physical.sheenRoughness = 0.85
    physical.sheenColor = new THREE.Color('#ffffff')
  }

  physical.needsUpdate = true
  return physical
}

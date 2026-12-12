export const LIGHTING = {
  studio: {
    id: 'studio', label: 'Studio', hdr: '/hdri/studio_small_09.hdr',
    envIntensity: 1.95, exposure: 1.14, ambient: 0.26, key: 2.25, fill: 0.9, rim: 0.5,
    bloom: 0.32, ao: 1.0, bgDark: '#07080b', bgLight: '#eef0f5',
  },
  outdoor: {
    id: 'outdoor', label: 'Outdoor', hdr: '/hdri/venice_sunset.hdr',
    envIntensity: 1.15, exposure: 1.02, ambient: 0.22, key: 2.7, fill: 0.5, rim: 0.7,
    bloom: 0.42, ao: 0.9, bgDark: '#0a0f16', bgLight: '#dde6f0',
  },
  showroom: {
    id: 'showroom', label: 'Showroom', hdr: '/hdri/empty_warehouse_01.hdr',
    envIntensity: 1.3, exposure: 0.98, ambient: 0.42, key: 1.5, fill: 1.1, rim: 0.3,
    bloom: 0.22, ao: 1.25, bgDark: '#08080a', bgLight: '#f5f5f7',
  },
}

export const LIGHTING_LIST = Object.values(LIGHTING)

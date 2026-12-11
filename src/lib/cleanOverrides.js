// Curated official studio shots for products where the automated gallery scan
// finds nothing usable (JS-only PDPs, bot walls). Each URL is a brand CDN asset
// that was opened and checked to have a plain white/transparent background.
const KDP = (id) => `https://images.samsung.com/kdp/goods/2023/12/28/${id}.png?$Q90_776_776_F_JPG$`

export const CLEAN_OVERRIDES = [
  {
    match: /galaxy\s*s24(?!\s*(ultra|plus|\+))/i,
    name: 'Samsung Galaxy S24',
    source: 'https://www.samsung.com/sec/smartphones/galaxy-s24-sm-s921/SM-S921NZAEKOD/',
    images: [
      KDP('15b5c01e-57b0-4b19-929c-42987dfa0cf5'),
      KDP('fd6c5687-324e-4abe-bd47-bc84b95df29a'),
      KDP('7cd266c9-318a-4b6f-8f8d-1adcceb3b03d'),
      KDP('0d9b3d3b-21a5-4492-a48a-8ad0d9f21bb3'),
    ],
  },
]

export function cleanOverride(name) {
  const n = String(name || '')
  return CLEAN_OVERRIDES.find((o) => o.match.test(n)) || null
}

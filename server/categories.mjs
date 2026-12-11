// Server-side gate for what may appear in the store. A wrong product is worse than a
// missing one, so every title is classified before it can reach the UI.

export const ELECTRONICS_CATEGORIES = ['phones', 'laptops', 'mice', 'keyboards', 'headphones', 'monitors', 'power', 'watches', 'accessories', 'tablets', 'speakers', 'cameras']

// eBay (EBAY_US) leaf category ids for the store's own categories. The Browse call is
// restricted to these, so a search can never come back with a sofa or a board game.
export const EBAY_CATEGORY_IDS = {
  phones: ['9355'],
  laptops: ['177'],
  mice: ['152539'],
  keyboards: ['33963'],
  headphones: ['112529'],
  monitors: ['80053', '11071'],
  power: ['48619', '176988'],
  tablets: ['171485'],
  watches: ['178893'],
  speakers: ['14990'],
  cameras: ['625'],
  accessories: ['182095', '176984', '123417', '20349'],
}

const RULES = {
  phones: ['phone', 'smartphone', 'iphone', 'galaxy s', 'galaxy z', 'pixel', 'oneplus', 'xiaomi 1', 'redmi', 'poco', 'oppo', 'vivo', 'honor', 'nothing phone', 'p60', 'mate '],
  laptops: ['laptop', 'notebook', 'macbook', 'thinkpad', 'ideapad', 'zenbook', 'vivobook', 'xps', 'spectre', 'pavilion', 'chromebook', 'matebook', 'surface laptop'],
  headphones: ['headphone', 'headset', 'earbud', 'earphone', 'airpods', 'buds', 'wh 1000', 'wf 1000', '1000xm', '1000xm5', 'quietcomfort', 'momentum', 'beats', 'freebuds', 'soundcore', 'liberty'],
  watches: ['watch', 'smartwatch', 'apple watch', 'galaxy watch', 'garmin', 'forerunner', 'fenix', 'amazfit', 'band '],
  tablets: ['tablet', 'ipad', 'galaxy tab', 'matepad', 'pad 6', 'pad 7', 'lenovo tab', 'surface pro', 'surface go'],
  monitors: ['monitor', 'display', 'tv', 'television', 'oled', 'qled', 'neo qled', 'bravia', 'smart tv', 'projector', 'ultrawide'],
  mice: ['mouse', 'mice', 'trackball', 'gaming mouse', 'mx master', 'mx anywhere'],
  keyboards: ['keyboard', 'keypad', 'keychron', 'mechanical keyboard', 'magic keyboard'],
  accessories: ['cable', 'usb c', 'usb-c', 'adapter', 'adaptor', 'hub', 'docking station', 'dock', 'charger', 'charging case', 'case for', 'sleeve', 'stand', 'stand for', 'magsafe', 'lightning cable', 'hdmi', 'car mount', 'phone holder'],
  power: ['power bank', 'powerbank', 'battery', 'batteries', 'charger', 'charging station', 'gan', 'magsafe battery', 'portable charger', 'power station'],
  cameras: ['camera', 'dslr', 'mirrorless', 'eos', 'alpha ', 'lumix', 'fujifilm x', 'gopro', 'hero 1', 'lens', 'instax', 'dji osmo', 'pocket 3'],
  speakers: ['speaker', 'soundbar', 'boombox', 'homepod', 'sonos', 'jbl', 'partybox', 'soundlink', 'emberton', 'willen', 'stanmore', 'acton', 'charge 5', 'flip 6', 'echo '],
}

// Anything on this list is never a product for this store, whatever else matches.
const REJECT = [
  'fruit', 'apple fruit', 'banana', 'orange', 'mango', 'vegetable', 'food', 'snack', 'coffee pod', 'tea',
  'sofa', 'couch', 'chair', 'table', 'bed', 'mattress', 'curtain', 'carpet', 'rug', 'kitchen', 'fridge',
  'refrigerator', 'washing machine', 'microwave', 'dishwasher', 'vacuum cleaner bag', 'toothbrush head',
  'board game', 'video game', 'console game', 'lego', 'puzzle', 'toy', 'doll', 'book', 'ebook', 'magazine',
  'shirt', 'dress', 'shoe', 'sneaker', 'bag', 'watch strap only', 'phone case', 'screen protector',
  'shampoo', 'cream', 'perfume', 'vitamin', 'supplement', 'pet', 'plant', 'seed', 'car part', 'tyre', 'tire',
]

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff ]+/g, ' ').replace(/\s+/g, ' ').trim()

export function isRejected(title) {
  const t = norm(title)
  if (!t) return true
  return REJECT.some((w) => t.includes(w))
}

// Which electronics category a title belongs to, or null when it belongs to none.
export function classify(title, hint = '') {
  if (isRejected(title)) return null
  const t = norm(title)
  const h = norm(hint)
  // A category hint from the caller wins when the title itself is ambiguous.
  const order = h && RULES[h] ? [h, ...Object.keys(RULES).filter((k) => k !== h)] : Object.keys(RULES)
  for (const cat of order) {
    if (RULES[cat].some((w) => t.includes(w))) return cat
  }
  return null
}

// True only when the title is electronics and, if a category was asked for, belongs to it.
export function allowed(title, cat = '') {
  const found = classify(title, cat)
  if (!found) return false
  if (cat && ELECTRONICS_CATEGORIES.includes(cat)) return found === cat
  return true
}

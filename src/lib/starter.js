// The products a new visitor can open for free. Change this list to change the offer.
export const FREE_IDS = ['iphone-15-pro', 'bose-qc-ultra', 'galaxy-s24']
export const isFree = (id) => FREE_IDS.includes(id)

// Starter shelf: well-known products whose official pages publish clean studio shots.
// Every image URL was opened and checked to have a plain white/transparent background.
export const STARTER = [
  {
    id: 'iphone-15-pro',
    name: 'iPhone 15 Pro',
    brand: 'Apple',
    category: 'phones',
    source: 'https://www.apple.com/shop/product/ftqm3ll/a/Refurbished-iPhone-15-Pro-128GB-Black-Titanium-Unlocked',
    images: [
      'https://store.storeimages.cdn-apple.com/1/as-images.apple.com/is/refurb-iphone-15-pro-blacktitanium-202412_AV1_GEO_US?wid=1000&hei=1000&fmt=jpeg&qlt=90',
      'https://store.storeimages.cdn-apple.com/1/as-images.apple.com/is/refurb-iphone-15-pro-blacktitanium-202412?wid=1000&hei=1000&fmt=jpeg&qlt=95&.v=1731695492138',
    ],
  },
  {
    id: 'bose-qc-ultra',
    name: 'Bose QuietComfort Ultra',
    brand: 'Bose',
    category: 'headphones',
    source: 'https://www.bose.com/p/headphones/bose-quietcomfort-ultra-headphones/QCUH-HEADPHONEARN.html',
    images: [
      'https://assets.bosecreative.com/transform/0030bb24-fa1a-4b4f-acd2-966244b3181b/QCUHLE24_PDP_GALLERY_SF_Sandstone_01_2400x1800?quality=90',
      'https://assets.bosecreative.com/transform/5fb0b800-29fc-4d16-9d0f-95f9693e865b/SF_QCUH_black_gallery_2_Jefferson_816x612_x2?quality=90&io=width:816,height:612,transform:fit',
    ],
  },
  {
    id: 'galaxy-s24',
    name: 'Samsung Galaxy S24',
    brand: 'Samsung',
    category: 'phones',
    source: 'https://www.samsung.com/sec/smartphones/galaxy-s24-sm-s921/SM-S921NZAEKOD/',
    images: [
      'https://images.samsung.com/kdp/goods/2023/12/28/15b5c01e-57b0-4b19-929c-42987dfa0cf5.png?$Q90_776_776_F_JPG$',
      'https://images.samsung.com/kdp/goods/2023/12/28/fd6c5687-324e-4abe-bd47-bc84b95df29a.png?$Q90_776_776_F_JPG$',
      'https://images.samsung.com/kdp/goods/2023/12/28/7cd266c9-318a-4b6f-8f8d-1adcceb3b03d.png?$Q90_776_776_F_JPG$',
      'https://images.samsung.com/kdp/goods/2023/12/28/0d9b3d3b-21a5-4492-a48a-8ad0d9f21bb3.png?$Q90_776_776_F_JPG$',
    ],
  },
]

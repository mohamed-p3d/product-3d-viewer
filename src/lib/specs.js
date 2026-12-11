export const SPECS = {
  'airpods-pro-2': {
    source: 'https://en.wikipedia.org/wiki/AirPods_Pro',
    rows: [
      ['Processor', 'Apple H2 (earbuds) · Apple U1 (charging case)'],
      ['Bluetooth', 'Bluetooth 5.3 · 5 GHz radio (USB-C model)'],
      ['Battery', 'Up to 6 h listening with ANC · 30 h with the case'],
      ['Charging', 'USB-C, Qi, MagSafe, Apple Watch charger'],
      ['Weight', '5.3 g per earbud · 50.8 g charging case'],
      ['Type', 'In-ear, closed · silicone tips XS/S/M/L'],
      ['Size', 'Earbud 30.9 x 21.8 x 24.0 mm · case 45.2 x 60.6 x 21.7 mm'],
    ],
  },
  'iphone-15-pro': {
    source: 'https://en.wikipedia.org/wiki/IPhone_15_Pro',
    colors: [
      { name: 'Natural Titanium', hex: '#b8b0a6' },
      { name: 'Blue Titanium', hex: '#3d4a5c' },
      { name: 'White Titanium', hex: '#e8e6e1' },
      { name: 'Black Titanium', hex: '#3a3a3c' },
    ],
    rows: [
      ['Processor', 'Apple A17 Pro · 8 GB RAM'],
      ['Display', '6.1 inch Super Retina XDR OLED, 120 Hz, 2556 x 1179'],
      ['Main camera', '48 MP f/1.78 wide · 12 MP ultrawide · 12 MP 3x tele'],
      ['Battery', '3274 mAh · USB-C fast charge, MagSafe, Qi2'],
      ['Weight', '187 g'],
      ['Body', 'Titanium · 146.6 x 70.6 x 8.25 mm'],
      ['Storage', '128 GB / 256 GB / 512 GB / 1 TB'],
    ],
  },
  'sony-wh1000xm5': {
    source: 'https://www.sony.com/en-eg/electronics/headband-headphones/wh-1000xm5/specifications',
    rows: [
      ['Processor', 'Sony Integrated Processor V1 + HD Noise Cancelling Processor QN1 · 8 mics'],
      ['Bluetooth', 'Bluetooth 5.2 · A2DP, AVRCP, HFP, HSP · multipoint (2 devices)'],
      ['Battery', 'Max. 30 h music with NC on · 40 h with NC off'],
      ['Charging', 'USB charging · full charge about 3.5 h · 3 min gives 3 h playback (USB-PD)'],
      ['Weight', 'Approx. 250 g'],
      ['Type', 'Over-ear, closed, dynamic · 30 mm driver · detachable 1.2 m cable'],
      ['Frequency response', '20 Hz-20,000 Hz (44.1 kHz) · up to 40,000 Hz on LDAC 96 kHz'],
      ['Codecs', 'SBC, AAC, LDAC'],
    ],
  },
  'apple-watch-ultra': {
    source: 'https://en.wikipedia.org/wiki/Apple_Watch_Ultra',
    rows: [
      ['Processor', 'Apple S9 (Ultra 2) · S11 (Ultra 4)'],
      ['Display', '49 mm flat sapphire · up to 2000 nits (Ultra) and 3000 nits (Ultra 2)'],
      ['Battery', '36 h typical use · about 60 h in low power mode'],
      ['Charging', 'Magnetic fast charge, USB-C cable'],
      ['Weight', '49 mm titanium case'],
      ['Type', 'Rugged titanium · multi-band GPS L1+L5 · cellular on every model'],
      ['Extras', 'Action button · 86 dB emergency siren'],
    ],
  },
  'airpods-max': {
    source: 'https://en.wikipedia.org/wiki/AirPods_Max',
    rows: [
      ['Processor', 'Apple H1 in each ear cup (1st gen) · Apple H2 (2nd gen)'],
      ['Bluetooth', 'Bluetooth 5.0 (1st gen) · Bluetooth 5.3 (2nd gen)'],
      ['Battery', 'Up to 20 h listening · 5 min charge gives 1.5 h'],
      ['Charging', 'Lightning (2020-2024) · USB-C (from Sept 2024)'],
      ['Weight', '384.8 g headphones · 134.5 g Smart Case'],
      ['Type', 'Over-ear · Digital Crown · ANC and Transparency · spatial audio'],
    ],
  },
}

// Hand-placed hotspots. The downloaded models have no named parts (Object_0…),
// so each anchor is a position we placed and checked against the render by eye.
export const HOTSPOTS = {
  'airpods-pro-2': [
    { id: 'case', label: 'علبة الشحن', labelEn: 'Charging case', desc: 'علبة MagSafe بمنفذ USB-C وسبيكر للتتبع، وزنها 50.8 جم.', descEn: 'MagSafe case with USB-C and a built-in speaker for Find My. 50.8 g.', pos: [0.62, -0.62, 0.75] },
    { id: 'bud', label: 'الإيربد', labelEn: 'Earbud', desc: 'شيب H2، 5.3 جم للواحدة، سيلكون بأربع مقاسات.', descEn: 'H2 chip, 5.3 g each, four silicone tip sizes.', pos: [-0.15, 0.85, 0.6] },
    { id: 'bud2', label: 'الإيربد التانية', labelEn: 'Second earbud', desc: 'نفس التصميم، مقاومة للعرق والمية IPX4.', descEn: 'Same design, IPX4 sweat and water resistance.', pos: [-0.9, -0.1, 0.7] },
  ],
  'sony-wh1000xm5': [
    { id: 'cup', label: 'الإير كاب', labelEn: 'Ear cup', desc: 'جلد Soft fit leather و8 مايكات في كل كاب.', descEn: 'Soft fit leather with four mics per cup.', pos: [0.2, -0.12, 0.42] },
    { id: 'band', label: 'الهيد باند', labelEn: 'Headband', desc: 'سلايدر بدون درجات وجسم خفيف، الوزن الكلي 250 جم.', descEn: 'Stepless slider, 250 g total.', pos: [0, 0.9, 0.12] },
    { id: 'driver', label: 'الدرايفر', labelEn: 'Driver', desc: 'درايفر 30 مم بدوم كربون فايبر ومغناطيس نيوديميوم.', descEn: '30 mm driver, carbon-fibre dome, neodymium magnet.', pos: [-0.2, -0.12, 0.42] },
  ],
  'iphone-15-pro': [
    { id: 'cam', label: 'الكاميرا', labelEn: 'Camera', desc: 'كاميرا 48 ميجابكسل أساسية + ألترا وايد + تلي 3x.', descEn: '48 MP main, ultrawide and 3x tele.', pos: [0.08, 0.5, 0.28] },
    { id: 'body', label: 'الإطار', labelEn: 'Frame', desc: 'تيتانيوم، 187 جم، 146.6 × 70.6 × 8.25 مم.', descEn: 'Titanium, 187 g, 146.6 x 70.6 x 8.25 mm.', pos: [0, -0.15, 0.3] },
    { id: 'port', label: 'USB-C', labelEn: 'USB-C', desc: 'منفذ USB-C للشحن ونقل البيانات بسرعة USB 3.', descEn: 'USB-C for charging and USB 3 data.', pos: [-0.04, -0.62, 0.26] },
  ],
}

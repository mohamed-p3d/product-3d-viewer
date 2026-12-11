export const STRINGS = {
  en: {
    dir: 'ltr',
    brand: 'Product', brand2: 'Viewer',
    searchPlaceholder: 'Search any product… e.g. AirPods Pro 2',
    nowViewing: 'Now viewing',
    results: 'results',
    notRight: 'Not the right product?',
    close: 'Close',
    studio: 'Studio', outdoor: 'Outdoor', showroom: 'Showroom',
    front: 'Front', back: 'Back', left: 'Left', right: 'Right', top: 'Top', bottom: 'Bottom',
    notDocumented: 'Not documented yet', officialSource: 'Official brand page:', alternateSource: 'Alternative source:', loadingInfo: 'Loading official photos and specs…', noSharedSpecs: 'These two are different product categories, so they share no verified spec rows.', autoRotate: 'Auto-rotate', reset: 'Reset', fullscreen: 'Fullscreen', exit: 'Exit',
    loading: 'Loading',
    noMatch: (q) => `No match for “${q}”. Try a more specific name.`,
    cachedNote: (q) => `Cached catalog results for “${q}” (real Sketchfab models). Live search for any product turns on when the backend is hosted.`,
    sourceSketchfab: 'Sketchfab', sourceAi: 'AI-generated', sourceDemo: 'Cached model',
    by: 'by',
    specs: 'Specs', colors: 'Colors', materials: 'Materials', about: 'About',
    screenshot: 'Screenshot', share: 'Share', compare: 'Compare', info: 'Info',
    linkCopied: 'Link copied', saved: 'Saved',
    viewInRoom: 'View in your room',
    arHint: 'On a supported phone this opens the camera and places the product on your floor at real size. On desktop you can still drag to look around.',
    arNote: '',
  },
  ar: {
    dir: 'rtl',
    brand: 'عارض', brand2: 'المنتجات 3D',
    searchPlaceholder: 'دوّر على أي منتج… مثال: AirPods Pro 2',
    nowViewing: 'بتشوف دلوقتي',
    results: 'نتيجة',
    notRight: 'مش المنتج اللي تقصده؟',
    close: 'إغلاق',
    studio: 'ستوديو', outdoor: 'خارجي', showroom: 'شوروم',
    front: 'أمام', back: 'خلف', left: 'يسار', right: 'يمين', top: 'أعلى', bottom: 'أسفل',
    notDocumented: 'مش موثّق', officialSource: 'صفحة البراند الرسمية:', alternateSource: 'مصدر بديل:', loadingInfo: 'بيجيب صور ومواصفات من الموقع الرسمي…', noSharedSpecs: 'المنتجين دول من فئتين مختلفتين، فمفيش صفوف مواصفات مشتركة بينهم.', autoRotate: 'لف تلقائي', reset: 'إعادة', fullscreen: 'ملء الشاشة', exit: 'خروج',
    loading: 'بيتحمّل',
    noMatch: (q) => `مفيش نتيجة لـ«${q}». جرّب اسم أدق.`,
    cachedNote: (q) => `نتايج من الكتالوج المحفوظ لـ«${q}» (موديلات حقيقية من Sketchfab). البحث الحقيقي عن أي منتج يتشغّل لما الباك-إند يترفع على هوست.`,
    sourceSketchfab: 'Sketchfab', sourceAi: 'متولّد بالذكاء الاصطناعي', sourceDemo: 'موديل مخزّن',
    by: 'بواسطة',
    specs: 'المواصفات', colors: 'الألوان', materials: 'الخامات', about: 'نبذة',
    screenshot: 'سكرين شوت', share: 'مشاركة', compare: 'مقارنة', info: 'معلومات',
    linkCopied: 'اللينك اتنسخ', saved: 'اتحفظ',
    viewInRoom: 'شوفه في أوضتك',
    arHint: 'على موبايل مدعوم بيفتح الكاميرا ويحط المنتج على أرضية أوضتك بمقاسه الحقيقي. على الكمبيوتر تقدر تلفّه بالماوس.',
    arNote: '',
  },
}

export function detectLang() {
  const saved = localStorage.getItem('p3d-lang')
  if (saved === 'ar' || saved === 'en') return saved
  const nav = (navigator.language || '').toLowerCase()
  if (nav.startsWith('ar')) return 'ar'
  return 'ar'
}

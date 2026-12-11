import LiveSearch from './LiveSearch'
// Home: a fast shelf of products. No three.js and no model request on first paint.
const onImgError = (e) => {
  const img = e.currentTarget
  if (!img.dataset.step) {
    img.dataset.step = 'proxy'
    img.src = `https://product-3d-viewer.vercel.app/api/img?u=${encodeURIComponent(img.dataset.src || img.src)}`
    return
  }
  if (img.dataset.step === 'proxy') {
    img.dataset.step = 'fallback'
    img.src = './fallback.svg'
  }
}

export default function HomeGrid({
  items, onPick, ar, visitor, favs = [], onFav, recs = [], locked = () => false, notice = '',
  offer = [], picking = false, chosen = [], onChoose, onConfirmPicks, cats = [], onCategory,
}) {
  const favItems = favs.map((id) => items.find((p) => p.id === id)).filter(Boolean)
  return (
    <div className="home">
      <p className="home-credit">Created by Mohamed Mostafa</p>

      <header className="home-head">
        <h1 className="home-title">{ar ? 'برا الصندوق' : 'Out of the Box'}</h1>
        <p className="home-sub">
          {ar ? 'اختار منتج وشوفه 3D أو لفة 360°' : 'Pick a product, then view it in 3D or spin it 360°'}
        </p>
        {notice ? <p className="home-notice">{notice}</p> : null}
      </header>

      {visitor ? (
        <p className="home-hello">
          {ar ? 'أهلاً يا ' : 'Welcome back, '}
          <b>{visitor.first}</b>
          {ar ? ' 👋' : ' 👋'}
        </p>
      ) : null}

            {picking ? (
        <section className="pick">
          <p className="pick-title">{ar ? 'اختار 3 منتجات تفتحهم مجانًا' : 'Pick 3 products to open for free'}</p>
          <p className="pick-sub">
            {ar ? `من ${offer.length} منتجات معروضة · باقي المتجر تحت، ظاهر ومقفول` : `Out of ${offer.length} offered · the rest of the store is below, visible and locked`}
          </p>
          <div className="pick-grid">
            {offer.map((p) => {
              const on = chosen.includes(p.id)
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`pick-card ${on ? 'on' : ''}`}
                  onClick={() => onChoose?.(p.id)}
                  aria-pressed={on}
                >
                  <span className="pick-shot">
                    <img src={p.images[0]} alt={p.name} data-src={p.images[0]} loading="lazy" onError={onImgError} />
                  </span>
                  <span className="pick-name">{p.name}</span>
                  {on ? <span className="pick-tick">✓</span> : null}
                </button>
              )
            })}
          </div>
          <div className="pick-bar">
            <span className="pick-count">{`${chosen.length} من 3`}</span>
            <button type="button" className="pick-confirm" disabled={chosen.length !== 3} onClick={onConfirmPicks}>
              {ar ? 'تأكيد الاختيار' : 'Confirm picks'}
            </button>
          </div>
        </section>
      ) : null}

      <LiveSearch items={items} ar={ar} onPick={onPick} />

      {cats.length ? (
        <>
          <p className="home-sect">{ar ? 'الفئات' : 'Categories'}</p>
          <div className="cats">
            {cats.map((c) => {
              const rep = items.find((p) => p.category === c.id)
              return (
                <button key={c.id} type="button" className="cat-tile" onClick={() => onCategory?.(c.id)}>
                  {rep ? <img src={rep.images[0]} alt={c.label} data-src={rep.images[0]} loading="lazy" onError={onImgError} /> : <span style={{ width: 46, height: 46 }} />}
                  <span>{c.label}</span>
                </button>
              )
            })}
          </div>
        </>
      ) : null}

      {favItems.length ? (
        <>
          <p className="home-sect">{ar ? 'مفضلتك' : 'Your wishlist'}</p>
          <div className="home-fav">
            {favItems.map((p) => (
              <button key={p.id} type="button" className="home-fav-item" onClick={() => onPick(p)}>
                <img src={p.images[0]} alt={p.name} data-src={p.images[0]} loading="lazy" onError={onImgError} />
                <span>{p.name}</span>
              </button>
            ))}
          </div>
        </>
      ) : null}

      {recs.length ? (
        <>
          <p className="home-sect">{ar ? 'مختار ليك' : 'Picked for you'}</p>
          <div className="home-fav">
            {recs.map((p) => (
              <button key={p.id} type="button" className="home-fav-item" onClick={() => onPick(p)}>
                <img src={p.images[0]} alt={p.name} data-src={p.images[0]} loading="lazy" onError={onImgError} />
                <span>{p.name}</span>
              </button>
            ))}
          </div>
        </>
      ) : null}

      <p className="home-sect">{ar ? 'كل المنتجات' : 'All products'}</p>
      <div className="home-grid">
        {items.map((p) => (
          <button key={p.id} type="button" className="home-card" onClick={() => onPick(p)}>
            <span
              className="home-heart"
              role="button"
              tabIndex={0}
              aria-label={ar ? 'احفظ في المفضلة' : 'Save to wishlist'}
              onClick={(e) => {
                e.stopPropagation()
                onFav?.(p.id)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation()
                  onFav?.(p.id)
                }
              }}
            >
              {favs.includes(p.id) ? '♥' : '♡'}
            </span>
            <span className="home-shot">
              <img src={p.images[0]} alt={p.name} data-src={p.images[0]} loading="lazy" decoding="async" onError={onImgError} />
              {locked(p.id) ? (
                <span className="home-lock">
                  <span className="home-lock-ico">🔒</span>
                  <span>{ar ? 'محتاج موافقة المسؤول' : 'Needs the admin'}</span>
                </span>
              ) : null}
            </span>
            <span className="home-name">{p.name}</span>
            <span className="home-brand">{p.brand}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

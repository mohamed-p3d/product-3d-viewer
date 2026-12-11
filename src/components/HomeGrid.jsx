// Home: a fast shelf of products. No three.js and no model request on first paint.
export default function HomeGrid({ items, onPick, ar, visitor, favs = [], onFav, recs = [], locked = () => false, notice = '' }) {
  const favItems = favs.map((id) => items.find((p) => p.id === id)).filter(Boolean)
  return (
    <div className="home">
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

      {favItems.length ? (
        <>
          <p className="home-sect">{ar ? 'مفضلتك' : 'Your wishlist'}</p>
          <div className="home-fav">
            {favItems.map((p) => (
              <button key={p.id} type="button" className="home-fav-item" onClick={() => onPick(p)}>
                <img
                  src={p.images[0]}
                  alt={p.name}
                  loading="lazy"
                  onError={(e) => {
                    if (!e.currentTarget.dataset.fb) {
                      e.currentTarget.dataset.fb = '1'
                      e.currentTarget.src = './fallback.svg'
                    }
                  }}
                />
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
                <img
                  src={p.images[0]}
                  alt={p.name}
                  loading="lazy"
                  onError={(e) => {
                    if (!e.currentTarget.dataset.fb) {
                      e.currentTarget.dataset.fb = '1'
                      e.currentTarget.src = './fallback.svg'
                    }
                  }}
                />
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
              <img
                src={p.images[0]}
                alt={p.name}
                loading="lazy"
                decoding="async"
                onError={(e) => {
                  if (!e.currentTarget.dataset.fb) {
                    e.currentTarget.dataset.fb = '1'
                    e.currentTarget.src = './fallback.svg'
                  }
                }}
              />
              {locked(p.id) ? (
                <span className="home-lock">
                  <span className="home-lock-ico">🔒</span>
                  <span>{ar ? 'محتاج موافقة' : 'Needs approval'}</span>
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

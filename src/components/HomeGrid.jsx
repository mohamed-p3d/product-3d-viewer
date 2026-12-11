// Home: a fast shelf of products. No three.js and no model request on first paint.
export default function HomeGrid({ items, onPick, ar }) {
  return (
    <div className="home">
      <header className="home-head">
        <h1 className="home-title">{ar ? 'برا الصندوق' : 'Out of the Box'}</h1>
        <p className="home-sub">
          {ar ? 'اختار منتج وشوفه 3D أو لفة 360°' : 'Pick a product, then view it in 3D or spin it 360°'}
        </p>
      </header>
      <div className="home-grid">
        {items.map((p) => (
          <button key={p.id} type="button" className="home-card" onClick={() => onPick(p)}>
            <span className="home-shot">
              <img src={p.images[0]} alt={p.name} loading="lazy" decoding="async" />
            </span>
            <span className="home-name">{p.name}</span>
            <span className="home-brand">{p.brand}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

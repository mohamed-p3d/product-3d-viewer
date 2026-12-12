// One quiet click for every interaction on the site.
// Browsers block audio until the user has touched the page, so the first
// pointer/key event unlocks the same element the clicks reuse.
let el = null
let started = false

function audio() {
  if (el) return el
  el = new Audio(`${import.meta.env.BASE_URL}ui_click.mp3`)
  el.preload = 'auto'
  el.volume = 0.35
  return el
}

export function initClickSound() {
  if (started || typeof window === 'undefined') return
  started = true
  const unlock = () => {
    const a = audio()
    a.play().then(() => { a.pause(); a.currentTime = 0 }).catch(() => {})
    window.removeEventListener('pointerdown', unlock)
    window.removeEventListener('keydown', unlock)
    window.removeEventListener('touchstart', unlock)
  }
  window.addEventListener('pointerdown', unlock, { passive: true })
  window.addEventListener('touchstart', unlock, { passive: true })
  window.addEventListener('keydown', unlock)

  document.addEventListener(
    'click',
    (e) => {
      const hit = e.target?.closest?.('button, a, [role="button"], [role="tab"], summary, select, input[type="checkbox"], input[type="radio"], .clickable')
      if (!hit) return
      const a = audio()
      try {
        a.currentTime = 0
        a.volume = 0.35
        a.play().catch(() => {})
      } catch {
        /* never let a sound break the page */
      }
    },
    true,
  )
}

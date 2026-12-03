// DOM playback of the same pixelfx sprite sheet used in the 3D scene.
// Used for the Reserve button and as the visual feedback in the static fallback.
const COLS = 7
const ROWS = 6
const FRAMES = 42
const FPS = 30
const W = 112
const H = 108

export function playBurst(x, y, fx = 'gold', scale = 3) {
  const el = document.createElement('div')
  el.className = 'burst'
  el.style.cssText = `left:${x - (W * scale) / 2}px;top:${y - (H * scale) / 2 - 8 * scale}px;width:${W * scale}px;height:${H * scale}px;background-image:url(${import.meta.env.BASE_URL}fx/burst-${fx}.png);background-size:${COLS * 100}% ${ROWS * 100}%`
  document.body.appendChild(el)
  const t0 = performance.now()
  const tick = (now) => {
    const f = Math.floor(((now - t0) / 1000) * FPS)
    if (f >= FRAMES) return el.remove()
    el.style.backgroundPosition = `${((f % COLS) / (COLS - 1)) * 100}% ${(Math.floor(f / COLS) / (ROWS - 1)) * 100}%`
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

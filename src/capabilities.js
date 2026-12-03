// Decide up-front whether to auto-load the 3D canvas.
// Returns { webgl, reduced, lowPower, auto, reason }
export function detect() {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  const nav = navigator
  const saveData = nav.connection?.saveData === true
  const slowNet = /(^|-)2g$/.test(nav.connection?.effectiveType || '')
  const lowMem = (nav.deviceMemory ?? 8) <= 2
  const lowCpu = (nav.hardwareConcurrency ?? 8) <= 2
  const lowPower = saveData || slowNet || lowMem || lowCpu

  let webgl = false
  try {
    const c = document.createElement('canvas')
    webgl = !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    webgl = false
  }
  const forced = /[?&]3d=(1|on)/.test(location.search)
  const off = /[?&]3d=(0|off)/.test(location.search)
  const auto = webgl && !off && (forced || (!reduced && !lowPower))
  let reason = ''
  if (!webgl) reason = 'WebGL is unavailable on this device.'
  else if (off) reason = '3D is switched off.'
  else if (reduced) reason = 'Reduced motion is on, so the 3D scene is paused.'
  else if (lowPower) reason = 'Data saver or a low-power device was detected.'
  return { webgl, reduced, lowPower, auto, reason }
}

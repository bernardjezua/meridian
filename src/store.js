// Tiny shared mutable store. The scroll handler writes, the render loop reads —
// nothing here goes through React state, so scrolling never re-renders the scene.
export const store = {
  // layout anchors measured from the DOM
  stage: 0,            // index of nearest stage (hero, craft, config, end)
  craftProgress: 0,    // 0..1 inside the craft section
  // user input
  dragX: 0,            // radians added by dragging the configurator stage
  dragY: 0,
  pointerX: 0,         // -1..1
  pointerY: 0,
  // pixel fx
  burstSeq: 0,
  burstAt: [0, 0, 0],
  burstFx: 'gold',
  // flags
  reduced: false,
}

export function triggerBurst(at, fx = 'gold') {
  store.burstAt = at
  store.burstFx = fx
  store.burstSeq++
  window.dispatchEvent(new CustomEvent('meridian:burst', { detail: { fx } }))
}

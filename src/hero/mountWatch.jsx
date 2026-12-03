import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { MathUtils } from 'three'
import Watch from '../three/Watch'
import { Studio } from '../three/Experience'
import Poster from '../ui/Poster'
import { store } from '../store'
import { detect } from '../capabilities'
import { DEFAULT_CONFIG } from '../config'

// The hero's watch wears the shade you pick: each shade is named after a configurator dial,
// so the dial id doubles as the shade id.
const configFor = (shade) => ({ ...DEFAULT_CONFIG, dial: shade })

// Places the watch on the right of the screen (centred and lower on phones), tilts it
// toward the cursor, and lets it breathe. Same easing idea as the shader's mouse.
function Rig({ config }) {
  const group = useRef()
  const rig = useRef({ explode: 0 })
  const { camera } = useThree()
  const s = useRef({ x: 0, y: 0, rx: 0.2, ry: -0.5, init: false })

  useEffect(() => {
    const move = (e) => {
      store.pointerX = (e.clientX / innerWidth) * 2 - 1
      store.pointerY = (e.clientY / innerHeight) * 2 - 1
    }
    addEventListener('pointermove', move, { passive: true })
    return () => removeEventListener('pointermove', move)
  }, [])

  useFrame(({ clock, size }, dt) => {
    dt = Math.min(dt, 0.05)
    const st = s.current
    const worldH = 2 * camera.position.z * Math.tan((camera.fov * Math.PI) / 360)
    const worldW = worldH * (size.width / size.height)
    const narrow = size.width < 900
    const scale = worldH * (narrow ? 0.2 : 0.29)
    const tx = narrow ? 0 : worldW * 0.2
    const ty = narrow ? -worldH * 0.2 : 0
    const t = store.reduced ? 0 : clock.elapsedTime
    const trx = 0.2 + store.pointerY * 0.14 + Math.sin(t * 0.6) * 0.03
    const try_ = -0.5 + store.pointerX * 0.3 + Math.sin(t * 0.45) * 0.1
    const k = st.init ? 1 - Math.exp(-dt * 6) : 1
    st.init = true
    st.x = MathUtils.lerp(st.x, tx, k)
    st.y = MathUtils.lerp(st.y, ty + Math.sin(t * 0.8) * 0.05, k)
    st.rx = MathUtils.lerp(st.rx, trx, k)
    st.ry = MathUtils.lerp(st.ry, try_, k)
    const g = group.current
    g.position.set(st.x, st.y, 0)
    g.scale.setScalar(scale)
    g.rotation.set(st.rx, st.ry, 0, 'YXZ')
  })

  return (
    <group ref={group}>
      <Watch config={config} rig={rig} />
    </group>
  )
}

function HeroWatch({ initial }) {
  const caps = useRef(detect()).current
  const [shade, setShade] = useState(initial)
  const [ready, setReady] = useState(false)
  store.reduced = caps.reduced

  useEffect(() => {
    const on = (e) => setShade(e.detail.id)
    addEventListener('hero:shade', on)
    return () => removeEventListener('hero:shade', on)
  }, [])

  const config = configFor(shade)

  // Reduced motion / low power / no WebGL: the same static SVG watch the configurator uses.
  if (!caps.auto) {
    return (
      <div className="watch-poster">
        <Poster config={config} />
      </div>
    )
  }

  return (
    <div className={`watch3d ${ready ? 'is-ready' : ''}`} aria-hidden="true">
      <Canvas
        dpr={[1, Math.min(window.devicePixelRatio || 1, 1.75)]}
        camera={{ position: [0, 0, 9], fov: 32, near: 0.5, far: 40 }}
        gl={{ antialias: true, alpha: true }}
        onCreated={({ gl }) => {
          gl.setClearColor(0x000000, 0)
          requestAnimationFrame(() => requestAnimationFrame(() => setReady(true)))
        }}
        style={{ position: 'absolute', inset: 0 }}
      >
        <ambientLight intensity={0.12} />
        <directionalLight position={[3, 4, 6]} intensity={0.9} color="#ffe9cc" />
        <Studio />
        <Rig config={config} />
      </Canvas>
    </div>
  )
}

export function mountWatch(el, initial) {
  createRoot(el).render(<HeroWatch initial={initial} />)
}

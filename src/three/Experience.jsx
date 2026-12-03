import { useEffect, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Color, DoubleSide, MathUtils, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, Scene } from 'three'
import Watch from './Watch'
import { store } from '../store'

// One pose per page stage: hero, craft (exploded), configurator, finale.
const POSES = [
  { rx: 0.2, ry: -0.5, rz: 0.0, explode: 0, k: 0.72, km: 0.5 },
  { rx: -0.55, ry: 0.78, rz: 0.1, explode: 1, k: 0.62, km: 0.44 },
  { rx: 0.03, ry: 0.0, rz: 0.0, explode: 0, k: 0.66, km: 0.64 },
  { rx: 0.3, ry: 0.42, rz: -0.12, explode: 0, k: 0.66, km: 0.46 },
]

const smooth = (a, b, x) => {
  const t = MathUtils.clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

// Cache DOM measurements; the render loop never touches layout.
function useAnchors() {
  const anchors = useRef({ stages: [], bounds: [], vh: 1, scrollY: 0 })
  useEffect(() => {
    const measure = () => {
      const a = anchors.current
      a.vh = window.innerHeight
      a.scrollY = window.scrollY
      a.stages = [0, 1, 2, 3].map((i) => {
        const el = document.querySelector(`[data-anchor="${i}"]`)
        if (!el) return null
        const r = el.getBoundingClientRect()
        return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, size: Math.min(r.width, r.height) }
      })
      a.bounds = [0, 1, 2].map((i) => {
        const el = document.querySelector(`[data-section="${i}"]`)
        return el ? el.getBoundingClientRect().bottom + window.scrollY : 0
      })
      const craft = document.querySelector('[data-section="1"]')
      if (craft) {
        const r = craft.getBoundingClientRect()
        const span = r.height - window.innerHeight
        store.craftProgress = MathUtils.clamp(-r.top / Math.max(1, span), 0, 1)
      }
    }
    measure()
    const onScroll = () => measure()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    const ro = new ResizeObserver(onScroll)
    ro.observe(document.body)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      ro.disconnect()
    }
  }, [])
  return anchors
}

function Rig({ config }) {
  const group = useRef()
  const rig = useRef({ explode: 0 })
  const anchors = useAnchors()
  const state = useRef({ x: 0, y: 0, s: 1, rx: 0.2, ry: -0.5, rz: 0, ex: 0, init: false })
  const { camera } = useThree()

  useEffect(() => {
    const move = (e) => {
      store.pointerX = (e.clientX / window.innerWidth) * 2 - 1
      store.pointerY = (e.clientY / window.innerHeight) * 2 - 1
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => window.removeEventListener('pointermove', move)
  }, [])

  useFrame(({ clock, size }, dt) => {
    const a = anchors.current
    const st = state.current
    dt = Math.min(dt, 0.05)

    // which two poses are we between? (windows centred on section boundaries)
    const v = a.scrollY + a.vh * 0.5
    const w = a.vh * 0.38
    let i = 0
    while (i < 3 && v > a.bounds[i] + w) i++
    let t = 0
    if (i < 3) t = smooth(a.bounds[i] - w, a.bounds[i] + w, v)
    // `i` now is the stage we are leaving (or the last one)
    const from = i === 3 ? 3 : i
    const to = i === 3 ? 3 : i + 1
    const A = a.stages[from]
    const B = a.stages[to] || A
    if (!A) return
    const pose = {}
    const PA = POSES[from]
    const PB = POSES[to]
    for (const key of ['rx', 'ry', 'rz', 'explode', 'k', 'km']) pose[key] = MathUtils.lerp(PA[key], PB[key], t)
    const clampY = (c) => MathUtils.clamp(c, a.vh * 0.3, a.vh * 0.72)
    const cx = MathUtils.lerp(A.cx, B.cx, t)
    const cy = MathUtils.lerp(clampY(A.cy), clampY(B.cy), t)
    const size_px = MathUtils.lerp(A.size, B.size, t)
    store.stage = t < 0.5 ? from : to

    // pixel -> world units at z=0
    const fov = (camera.fov * Math.PI) / 180
    const worldH = 2 * camera.position.z * Math.tan(fov / 2)
    const upp = worldH / size.height
    const tx = (cx - size.width / 2) * upp
    const ty = -(cy - size.height / 2) * upp
    const ts = ((size.width < 900 ? pose.km : pose.k) * size_px * upp) / 2

    // idle motion + pointer parallax + drag
    const time = store.reduced ? 0 : clock.elapsedTime
    const inConfig = store.stage === 2
    const dragX = inConfig ? store.dragX : 0
    const dragY = inConfig ? store.dragY : 0
    const px = store.reduced ? 0 : store.pointerX
    const py = store.reduced ? 0 : store.pointerY
    const sway = inConfig ? 0.08 : 0.12
    const trx = pose.rx + py * 0.12 + dragY + Math.sin(time * 0.6) * 0.03
    const try_ = pose.ry + px * 0.22 + dragX + Math.sin(time * 0.45) * sway
    const trz = pose.rz + Math.sin(time * 0.35) * 0.02

    const k = st.init ? 1 - Math.exp(-dt * 7) : 1
    st.init = true
    st.x = MathUtils.lerp(st.x, tx, k)
    st.y = MathUtils.lerp(st.y, ty + (store.reduced ? 0 : Math.sin(time * 0.8) * 6 * upp), k)
    st.s = MathUtils.lerp(st.s, ts, k)
    st.rx = MathUtils.lerp(st.rx, trx, k)
    st.ry = MathUtils.lerp(st.ry, try_, k)
    st.rz = MathUtils.lerp(st.rz, trz, k)
    st.ex = MathUtils.lerp(st.ex, pose.explode, k)
    rig.current.explode = st.ex

    const g = group.current
    g.position.set(st.x, st.y, 0)
    g.scale.setScalar(st.s)
    g.rotation.set(st.rx, st.ry, st.rz, 'YXZ')
  })

  return (
    <group ref={group}>
      <Watch config={config} rig={rig} />
    </group>
  )
}

// Procedural studio lighting: a handful of emissive softboxes baked once into a PMREM
// environment map. No HDR download.
const SOFTBOXES = [
  { p: [0, 5, 3], s: [12, 2.2], i: 4.5, c: '#ffffff' },
  { p: [-6, 1, 2], s: [8, 1.6], i: 2.4, c: '#ffd9a8' },
  { p: [6, -1, 2], s: [8, 1.4], i: 2.0, c: '#a8c8ff' },
  { p: [0, -5, 2], s: [10, 1.2], i: 1.2, c: '#ffffff' },
  { p: [0, 0, 11], s: [22, 14], i: 0.9, c: '#fff4e0' },
  { p: [-3, 3, 8], s: [5, 3], i: 2.2, c: '#ffffff' },
  { p: [0, 0, 7], s: [4, 4], i: 1.4, c: '#ffffff' },
]
export function Studio() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const env = new Scene()
    env.background = new Color('#0d0c0a')
    const geos = []
    const mats = []
    for (const b of SOFTBOXES) {
      const g = new PlaneGeometry(b.s[0], b.s[1])
      const m = new MeshBasicMaterial({ color: new Color(b.c).multiplyScalar(b.i), side: DoubleSide, toneMapped: false })
      const mesh = new Mesh(g, m)
      mesh.position.set(...b.p)
      mesh.lookAt(0, 0, 0)
      env.add(mesh)
      geos.push(g)
      mats.push(m)
    }
    const pm = new PMREMGenerator(gl)
    const rt = pm.fromScene(env, 0.035)
    scene.environment = rt.texture
    pm.dispose()
    return () => {
      scene.environment = null
      rt.dispose()
      geos.forEach((g) => g.dispose())
      mats.forEach((m) => m.dispose())
    }
  }, [gl, scene])
  return null
}

// Drop the pixel ratio to 1 if the frame rate stays low for a couple of seconds.
function AdaptiveDpr({ onLow }) {
  const acc = useRef({ f: 0, t: 0, strikes: 0 })
  useFrame((_, dt) => {
    const a = acc.current
    a.f++
    a.t += dt
    if (a.t < 2) return
    const fps = a.f / a.t
    a.strikes = fps < 40 ? a.strikes + 1 : 0
    a.f = 0
    a.t = 0
    if (a.strikes >= 2) onLow()
  })
  return null
}

function PerfHud() {
  const { gl } = useThree()
  const acc = useRef({ f: 0, t: 0 })
  useFrame((_, dt) => {
    const el = document.getElementById('perf')
    if (!el) return
    const a = acc.current
    a.f++
    a.t += dt
    if (a.t > 0.5) {
      const { render, memory } = gl.info
      el.textContent = `${Math.round(a.f / a.t)} fps · ${render.calls} calls · ${(render.triangles / 1000).toFixed(1)}k tris · ${memory.geometries} geo · ${memory.textures} tex · dpr ${gl.getPixelRatio().toFixed(2)}`
      a.f = 0
      a.t = 0
    }
  })
  return null
}

export default function Experience({ config, onReady }) {
  const [dpr, setDpr] = useState(Math.min(window.devicePixelRatio || 1, 1.75))
  const perf = typeof location !== 'undefined' && /[?&]perf/.test(location.search)

  return (
    <Canvas
      dpr={[1, dpr]}
      camera={{ position: [0, 0, 9], fov: 32, near: 0.5, far: 40 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'default' }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0)
        requestAnimationFrame(() => requestAnimationFrame(() => onReady?.()))
      }}
      style={{ position: 'absolute', inset: 0 }}
    >
      <AdaptiveDpr onLow={() => setDpr(1)} />
      <ambientLight intensity={0.12} />
      <directionalLight position={[3, 4, 6]} intensity={0.9} color="#ffe9cc" />
      <Studio />
      <Rig config={config} />
      {perf && <PerfHud />}
    </Canvas>
  )
}

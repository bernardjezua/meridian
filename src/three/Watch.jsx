import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  AdditiveBlending,
  DoubleSide,
  ExtrudeGeometry,
  LatheGeometry,
  MathUtils,
  Matrix4,
  NearestFilter,
  Object3D,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
} from 'three'
import { getCase, getDial, getStrap } from '../config'
import { store } from '../store'
import { drawDial, makeDialTexture } from './dialTexture'
import { braceletMatrices, makeStrapGeometry, STRAP } from './strapGeometry'

// ---------------------------------------------------------------- geometry helpers

const lathe = (pts, seg = 96) => {
  const g = new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), seg)
  g.rotateX(Math.PI / 2) // lathe axis Y -> watch axis Z (face looks at +Z)
  return g
}

const handShape = (kind, L, w) => {
  const s = new Shape()
  if (kind === 'dauphine') {
    s.moveTo(-w * 0.35, -0.16 * L)
    s.lineTo(w * 0.35, -0.16 * L)
    s.lineTo(w * 0.95, 0.22 * L)
    s.lineTo(0, L)
    s.lineTo(-w * 0.95, 0.22 * L)
  } else if (kind === 'sword') {
    s.moveTo(-w * 0.55, -0.14 * L)
    s.lineTo(w * 0.55, -0.14 * L)
    s.lineTo(w * 0.55, 0.5 * L)
    s.lineTo(0, L)
    s.lineTo(-w * 0.55, 0.5 * L)
  } else {
    s.moveTo(-w * 0.5, -0.16 * L)
    s.lineTo(w * 0.5, -0.16 * L)
    s.lineTo(w * 0.5, L)
    s.lineTo(-w * 0.5, L)
  }
  s.closePath()
  return new ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: false })
}

// rounded box built from an extruded rounded rectangle
const roundedBox = (w, h, d, r) => {
  const s = new Shape()
  const x = -w / 2
  const y = -h / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.quadraticCurveTo(x + w, y, x + w, y + r)
  s.lineTo(x + w, y + h - r)
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  s.lineTo(x + r, y + h)
  s.quadraticCurveTo(x, y + h, x, y + h - r)
  s.lineTo(x, y + r)
  s.quadraticCurveTo(x, y, x + r, y)
  const g = new ExtrudeGeometry(s, { depth: d - 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 6 })
  g.translate(0, 0, -(d - 0.04) / 2)
  return g
}

const gearGeometry = (r, teeth, depth, hole = 0.05) => {
  const s = new Shape()
  const step = (Math.PI * 2) / teeth
  for (let i = 0; i < teeth; i++) {
    const a = i * step
    const pts = [
      [a, r * 0.86],
      [a + step * 0.2, r * 0.86],
      [a + step * 0.3, r],
      [a + step * 0.6, r],
      [a + step * 0.7, r * 0.86],
    ]
    pts.forEach(([ang, rr], j) => {
      const x = Math.cos(ang) * rr
      const y = Math.sin(ang) * rr
      i === 0 && j === 0 ? s.moveTo(x, y) : s.lineTo(x, y)
    })
  }
  s.closePath()
  const h = new Shape()
  h.absarc(0, 0, hole, 0, Math.PI * 2, true)
  s.holes.push(h)
  // spokes cut-outs
  const spokes = Math.max(3, Math.round(teeth / 8))
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2
    const c = new Shape()
    c.absarc(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.2, 0, Math.PI * 2, true)
    s.holes.push(c)
  }
  return new ExtrudeGeometry(s, { depth, bevelEnabled: false })
}

// ---------------------------------------------------------------- layer offsets for the exploded view
const EXPLODE = { crystal: 1.55, hands: 0.95, dial: 0.42, movement: -0.55, back: -1.3 }

// ---------------------------------------------------------------- pixelfx sprite bursts

const SHEET = { cols: 7, rows: 6, frames: 42, fps: 30 }
const loader = new TextureLoader()
const sheets = {}
function sheet(fx) {
  if (!sheets[fx]) {
    const t = loader.load(`${import.meta.env.BASE_URL}fx/burst-${fx}.png`)
    t.magFilter = t.minFilter = NearestFilter
    t.generateMipmaps = false
    t.colorSpace = SRGBColorSpace
    t.repeat.set(1 / SHEET.cols, 1 / SHEET.rows)
    sheets[fx] = t
  }
  return sheets[fx]
}

function Bursts() {
  // pool of 3 so quick successive changes can overlap
  const slots = useRef([0, 1, 2].map(() => ({ t0: -1, mesh: null, fx: 'gold', mats: {} })))
  const seen = useRef(0)
  useEffect(() => {
    sheet('gold')
    sheet('ice') // warm both sheets so the first change never waits on a download
  }, [])
  const next = useRef(0)

  useFrame(({ clock }) => {
    const now = clock.elapsedTime
    if (seen.current !== store.burstSeq) {
      seen.current = store.burstSeq
      if (!store.reduced) {
        const s = slots.current[next.current++ % 3]
        s.t0 = now
        s.fx = store.burstFx
        s.mesh.position.set(...store.burstAt)
      }
    }
    for (const s of slots.current) {
      if (!s.mesh) continue
      const f = Math.floor((now - s.t0) * SHEET.fps)
      if (s.t0 < 0 || f >= SHEET.frames) {
        s.mesh.visible = false
        continue
      }
      s.mesh.visible = true
      const tex = sheet(s.fx)
      if (s.mesh.material.map !== tex) {
        s.mesh.material.map = tex
        s.mesh.material.needsUpdate = true
      }
      const col = f % SHEET.cols
      const row = Math.floor(f / SHEET.cols)
      tex.offset.set(col / SHEET.cols, 1 - (row + 1) / SHEET.rows)
    }
  })

  return (
    <>
      {slots.current.map((s, i) => (
        <sprite key={i} ref={(m) => (s.mesh = m)} scale={[2.8, 2.7, 1]} visible={false} renderOrder={999}>
          <spriteMaterial
            transparent
            depthTest={false}
            depthWrite={false}
            toneMapped={false}
            blending={AdditiveBlending}
          />
        </sprite>
      ))}
    </>
  )
}

// ---------------------------------------------------------------- parts

function Strap({ strap, caseCfg, length }) {
  const up = useMemo(() => makeStrapGeometry(1, length), [length])
  const down = useMemo(() => makeStrapGeometry(-1, length), [length])
  useEffect(() => () => (up.dispose(), down.dispose()), [up, down])
  if (strap.kind === 'bracelet') return <Bracelet cfg={caseCfg} length={length} />
  return (
    <group>
      {[up, down].map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshStandardMaterial color={strap.color} roughness={strap.rough} metalness={0.02} vertexColors envMapIntensity={0.7} />
        </mesh>
      ))}
    </group>
  )
}

function Bracelet({ cfg, length }) {
  const refs = [useRef(), useRef(), useRef()]
  const COUNT = Math.round(15 * (length / STRAP.length))
  useLayoutEffect(() => {
    const dummy = new Object3D()
    const tmp = new Matrix4()
    const w = STRAP.width
    const colX = [0, -w * 0.31, w * 0.31]
    ;[1, -1].forEach((dir, d) => {
      const { matrices, step } = braceletMatrices(dir, COUNT, length)
      void step
      matrices.forEach((m, i) => {
        refs.forEach((r, c) => {
          dummy.matrix.copy(m)
          // shift each column across the strap width (local X), brick-offset the side links
          dummy.matrix.multiply(tmp.makeTranslation(colX[c], 0, 0))
          r.current.setMatrixAt(d * COUNT + i, dummy.matrix)
        })
      })
    })
    refs.forEach((r) => (r.current.instanceMatrix.needsUpdate = true))
  }, [COUNT, length])
  const step = length / COUNT
  const sizes = [
    [STRAP.width * 0.4, step * 0.9, 0.11],
    [STRAP.width * 0.2, step * 0.9, 0.095],
    [STRAP.width * 0.2, step * 0.9, 0.095],
  ]
  return (
    <group>
      {sizes.map((sz, i) => (
        <instancedMesh key={i + '-' + COUNT} ref={refs[i]} args={[null, null, COUNT * 2]} frustumCulled={false}>
          <boxGeometry args={sz} />
          <meshStandardMaterial color={cfg.color} metalness={1} roughness={cfg.rough} envMapIntensity={1.2} />
        </instancedMesh>
      ))}
    </group>
  )
}

function Hands({ kind, color, rig, matRef }) {
  const hour = useRef()
  const min = useRef()
  const sec = useRef()
  const gH = useMemo(() => handShape(kind, 0.5, 0.062), [kind])
  const gM = useMemo(() => handShape(kind, 0.72, 0.05), [kind])
  const gS = useMemo(() => handShape('baton', 0.8, 0.016), [])
  useEffect(() => () => (gH.dispose(), gM.dispose(), gS.dispose()), [gH, gM, gS])

  useFrame(({ clock }) => {
    let h, m, s
    if (store.reduced) {
      h = 10
      m = 10
      s = 30
    } else {
      const d = new Date()
      s = d.getSeconds() + d.getMilliseconds() / 1000
      m = d.getMinutes() + s / 60
      h = (d.getHours() % 12) + m / 60
    }
    hour.current.rotation.z = -(h / 12) * Math.PI * 2
    min.current.rotation.z = -(m / 60) * Math.PI * 2
    sec.current.rotation.z = -(s / 60) * Math.PI * 2
    void clock
  })

  return (
    <group>
      <mesh ref={hour} geometry={gH} position={[0, 0, 0.215]}>
        <meshStandardMaterial ref={matRef} color={color} metalness={1} roughness={0.2} />
      </mesh>
      <mesh ref={min} geometry={gM} position={[0, 0, 0.232]}>
        <meshStandardMaterial color={color} metalness={1} roughness={0.2} />
      </mesh>
      <group ref={sec} position={[0, 0, 0.25]}>
        <mesh geometry={gS}>
          <meshStandardMaterial color="#d9a441" metalness={0.9} roughness={0.25} emissive="#d9a441" emissiveIntensity={0.25} />
        </mesh>
        <mesh position={[0, 0, 0]}>
          <cylinderGeometry args={[0.035, 0.035, 0.03, 20]} />
          <meshStandardMaterial color="#d9a441" metalness={1} roughness={0.2} />
        </mesh>
      </group>
      <mesh position={[0, 0, 0.245]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.05, 0.05, 0.05, 24]} />
        <meshStandardMaterial color={color} metalness={1} roughness={0.15} />
      </mesh>
    </group>
  )
}

function Movement({ matRef }) {
  const big = useRef()
  const small = useRef()
  const balance = useRef()
  const gBig = useMemo(() => gearGeometry(0.46, 32, 0.035, 0.06), [])
  const gSmall = useMemo(() => gearGeometry(0.2, 14, 0.035, 0.035), [])
  useEffect(() => () => (gBig.dispose(), gSmall.dispose()), [gBig, gSmall])
  useFrame(({ clock }) => {
    const t = store.reduced ? 0 : clock.elapsedTime
    big.current.rotation.z = -t * 0.18
    small.current.rotation.z = t * 0.18 * (32 / 14)
    balance.current.rotation.z = Math.sin(t * 6.2) * 1.1
  })
  return (
    <group>
      <mesh position={[0, 0, 0.0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.8, 0.8, 0.04, 64]} />
        <meshStandardMaterial ref={matRef} color="#b88a4a" metalness={1} roughness={0.38} />
      </mesh>
      <mesh ref={big} geometry={gBig} position={[-0.18, 0.12, 0.03]}>
        <meshStandardMaterial color="#d6b06a" metalness={1} roughness={0.25} />
      </mesh>
      <mesh ref={small} geometry={gSmall} position={[0.3, -0.17, 0.03]}>
        <meshStandardMaterial color="#c9ccd1" metalness={1} roughness={0.25} />
      </mesh>
      <group ref={balance} position={[0.2, 0.34, 0.05]}>
        <mesh>
          <torusGeometry args={[0.17, 0.018, 8, 40]} />
          <meshStandardMaterial color="#c9ccd1" metalness={1} roughness={0.2} />
        </mesh>
        <mesh>
          <boxGeometry args={[0.34, 0.016, 0.012]} />
          <meshStandardMaterial color="#c9ccd1" metalness={1} roughness={0.2} />
        </mesh>
      </group>
      {[
        [-0.18, 0.12],
        [0.3, -0.17],
        [0.2, 0.34],
        [-0.38, -0.34],
      ].map(([x, y], i) => (
        <mesh key={i} position={[x, y, 0.075]}>
          <sphereGeometry args={[0.035, 14, 10]} />
          <meshStandardMaterial color="#c8203a" roughness={0.1} metalness={0.2} emissive="#7a0f20" emissiveIntensity={0.6} />
        </mesh>
      ))}
    </group>
  )
}

// ---------------------------------------------------------------- the watch

export default function Watch({ config, rig }) {
  const gl = useThree((s) => s.gl)
  const caseCfg = getCase(config.case)
  const dial = getDial(config.dial)
  const strap = getStrap(config.strap)
  const compact = useThree((s) => s.size.width < 900) // phones get shorter strap tails so they fit the stage

  const parts = {
    crystal: useRef(),
    hands: useRef(),
    dial: useRef(),
    movement: useRef(),
    back: useRef(),
  }
  const mats = { crystal: useRef(), hands: useRef(), dial: useRef(), movement: useRef(), back: useRef() }
  const glow = useRef([0, 0, 0, 0, 0])

  // dial texture is redrawn only when the dial changes (and once fonts are ready)
  const dialTex = useMemo(() => makeDialTexture(dial, gl), [dial, gl])
  useEffect(() => () => dialTex.dispose(), [dialTex])

  // Re-draw once the webfonts are loaded so the dial wordmark uses Fraunces.
  useEffect(() => {
    let live = true
    Promise.all([document.fonts?.load('500 56px "Fraunces Variable"'), document.fonts?.load('600 24px "DM Sans Variable"')])
      .then(() => {
        if (!live) return
        drawDial(dialTex.image, dial)
        dialTex.needsUpdate = true
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [dialTex, dial])

  const midCase = useMemo(
    () => lathe([[0.78, -0.2], [0.97, -0.2], [1.0, -0.17], [1.0, 0.17], [0.97, 0.2], [0.78, 0.2], [0.78, -0.2]]),
    []
  )
  const bezel = useMemo(
    () => lathe([[0.79, 0.19], [0.79, 0.27], [0.84, 0.31], [0.97, 0.3], [1.03, 0.26], [1.04, 0.2], [1.02, 0.17], [0.79, 0.19]]),
    []
  )
  const lug = useMemo(() => roundedBox(0.2, 0.52, 0.3, 0.05), [])
  const crystal = useMemo(() => {
    const g = new SphereGeometry(1, 56, 16, 0, Math.PI * 2, 0, Math.PI / 2)
    g.rotateX(Math.PI / 2)
    g.scale(0.84, 0.84, 0.075)
    return g
  }, [])
  useEffect(() => () => (midCase.dispose(), bezel.dispose(), crystal.dispose(), lug.dispose()), [midCase, bezel, crystal, lug])

  const bodyProps = { color: caseCfg.color, metalness: 1, roughness: caseCfg.rough, envMapIntensity: 1.25 }

  useFrame((_, dt) => {
    const e = rig.current.explode
    parts.crystal.current.position.z = EXPLODE.crystal * e
    parts.hands.current.position.z = EXPLODE.hands * e
    parts.dial.current.position.z = EXPLODE.dial * e
    parts.movement.current.position.z = EXPLODE.movement * e
    parts.back.current.position.z = EXPLODE.back * e

    // soft highlight on the layer being described in the craft section
    const active = e > 0.6 ? Math.min(4, Math.floor(store.craftProgress * 5)) : -1
    const k = 1 - Math.exp(-dt * 8)
    const order = ['crystal', 'hands', 'dial', 'movement', 'back']
    order.forEach((name, i) => {
      glow.current[i] = MathUtils.lerp(glow.current[i], active === i ? 1 : 0, k)
      const m = mats[name].current
      if (!m) return
      const g = glow.current[i]
      if (name === 'crystal') m.opacity = 0.16 + g * 0.3
      else {
        m.emissiveIntensity = g * (name === 'dial' ? 0.55 : 0.5)
      }
    })
  })

  return (
    <group>
      {/* mid case + bezel + lugs + crown share one material (caseback uses it too) */}
      <mesh geometry={midCase}>
        <meshStandardMaterial {...bodyProps} side={DoubleSide} />
      </mesh>
      <mesh geometry={bezel}>
        <meshStandardMaterial {...bodyProps} roughness={Math.max(0.08, caseCfg.rough - 0.06)} />
      </mesh>
      {[
        [-0.46, 1.0],
        [0.46, 1.0],
        [-0.46, -1.0],
        [0.46, -1.0],
      ].map(([x, y], i) => (
        <mesh key={i} geometry={lug} position={[x, y, -0.03]}>
          <meshStandardMaterial {...bodyProps} />
        </mesh>
      ))}
      <mesh position={[1.1, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.1, 0.1, 0.2, 18]} />
        <meshStandardMaterial {...bodyProps} roughness={0.4} flatShading />
      </mesh>

      <group ref={parts.back}>
        <mesh position={[0, 0, -0.24]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.93, 0.97, 0.09, 80]} />
          <meshStandardMaterial ref={mats.back} {...bodyProps} />
        </mesh>
        <mesh position={[0, 0, -0.292]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.6, 0.6, 0.012, 64]} />
          <meshPhysicalMaterial color="#10161c" roughness={0.05} metalness={0.3} clearcoat={1} />
        </mesh>
      </group>

      <group ref={parts.movement} position={[0, 0, 0.05]}>
        <Movement matRef={mats.movement} />
      </group>

      <group ref={parts.dial}>
        <mesh position={[0, 0, 0.17]}>
          <circleGeometry args={[0.8, 96]} />
          <meshStandardMaterial
            ref={mats.dial}
            map={dialTex}
            emissive="#ffffff"
            emissiveMap={dialTex}
            emissiveIntensity={0}
            roughness={0.45}
            metalness={0.15}
          />
        </mesh>
      </group>

      <group ref={parts.hands}>
        <Hands kind={config.hands} color={dial.light ? '#2f2a24' : caseCfg.hand} rig={rig} matRef={mats.hands} />
      </group>

      <group ref={parts.crystal}>
        <mesh geometry={crystal} position={[0, 0, 0.24]} renderOrder={5}>
          <meshPhysicalMaterial
            ref={mats.crystal}
            color="#ffffff"
            transparent
            opacity={0.16}
            roughness={0.02}
            metalness={0}
            clearcoat={1}
            envMapIntensity={2.2}
            depthWrite={false}
          />
        </mesh>
      </group>

      <Strap strap={strap} caseCfg={caseCfg} length={compact ? 1.3 : STRAP.length} />

      <Bursts />
    </group>
  )
}


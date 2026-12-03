import { BoxGeometry, Float32BufferAttribute, Matrix4, Vector3 } from 'three'

// A strap path leaves the lugs straight, then curls back behind the case
// (-z) like it would around a wrist. dir = +1 (12 o'clock) or -1 (6 o'clock).
export const STRAP = { s0: 0.45, radius: 1.45, length: 3.1, width: 0.8, z0: -0.04, startY: 1.02 }

export function pathAt(s, dir) {
  const { s0, radius, z0, startY } = STRAP
  if (s <= s0) {
    return { p: new Vector3(0, dir * (startY + s), z0), t: new Vector3(0, dir, 0), n: new Vector3(0, 0, 1) }
  }
  const th = (s - s0) / radius
  const y = startY + s0 + radius * Math.sin(th)
  const z = z0 - radius * (1 - Math.cos(th))
  return {
    p: new Vector3(0, dir * y, z),
    t: new Vector3(0, dir * Math.cos(th), -Math.sin(th)),
    n: new Vector3(0, dir * Math.sin(th), Math.cos(th)),
  }
}

export function makeStrapGeometry(dir, length = STRAP.length, thickness = 0.1) {
  const { width } = STRAP
  const g = new BoxGeometry(width, length, thickness, 1, 56, 1)
  const pos = g.attributes.position
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const s = pos.getY(i) + length / 2 // 0..length
    const zz = pos.getZ(i)
    const { p, n } = pathAt(s, dir)
    // taper toward the tail end like a real strap
    const taper = 1 - 0.18 * (s / length)
    pos.setXYZ(i, x * taper, p.y + n.y * zz, p.z + n.z * zz)
    const shade = 0.78 + 0.22 * (1 - s / length)
    colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = shade
  }
  g.setAttribute('color', new Float32BufferAttribute(colors, 3))
  if (dir < 0) {
    // mirrored in y: flip triangle winding so faces stay outward
    const idx = g.index
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i + 1)
      idx.setX(i + 1, idx.getX(i + 2))
      idx.setX(i + 2, a)
    }
  }
  g.computeVertexNormals()
  return g
}

// Bracelet link transforms (instanced).
export function braceletMatrices(dir, count = 15, length = STRAP.length) {
  const out = []
  const step = length / count
  const m = new Matrix4()
  const x = new Vector3(1, 0, 0)
  for (let i = 0; i < count; i++) {
    const { p, t, n } = pathAt(step * (i + 0.5) + 0.02, dir)
    // basis: X across, Y along path, Z out of the wrist (x flips with dir to keep handedness)
    m.makeBasis(x.clone().multiplyScalar(dir), t, n)
    m.setPosition(p)
    out.push(m.clone())
  }
  return { matrices: out, step }
}

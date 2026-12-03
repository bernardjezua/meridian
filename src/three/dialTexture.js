import { CanvasTexture, SRGBColorSpace } from 'three'

const S = 1024
const C = S / 2

function pattern(ctx, dial) {
  ctx.fillStyle = dial.base
  ctx.fillRect(0, 0, S, S)

  if (dial.pattern === 'sunburst') {
    // brushed rays: many thin wedges with alternating alpha
    for (let i = 0; i < 360; i++) {
      const a0 = (i / 360) * Math.PI * 2
      const a1 = ((i + 1) / 360) * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(C, C)
      ctx.arc(C, C, C, a0, a1 + 0.003)
      ctx.closePath()
      const v = Math.sin(i * 12.9898) * 43758.5453
      const r = v - Math.floor(v)
      ctx.fillStyle = `rgba(255,255,255,${0.02 + r * 0.07})`
      ctx.fill()
    }
    const g = ctx.createRadialGradient(C, C * 0.8, 10, C, C, C)
    g.addColorStop(0, 'rgba(255,255,255,0.10)')
    g.addColorStop(1, 'rgba(0,0,0,0.38)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, S, S)
  } else if (dial.pattern === 'grain') {
    for (let i = 0; i < 26000; i++) {
      const x = Math.random() * S
      const y = Math.random() * S
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'
      ctx.fillRect(x, y, 2, 2)
    }
    const g = ctx.createRadialGradient(C, C, 50, C, C, C)
    g.addColorStop(0, 'rgba(255,255,255,0.05)')
    g.addColorStop(1, 'rgba(0,0,0,0.22)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, S, S)
  } else {
    // guilloche: interlaced rosettes
    ctx.lineWidth = 1.4
    for (let k = 0; k < 60; k++) {
      ctx.beginPath()
      const off = (k / 60) * Math.PI * 2
      for (let t = 0; t <= 360; t++) {
        const a = (t / 360) * Math.PI * 2
        const r = 150 + 90 * Math.sin(a * 10 + off) * 0.5 + (k / 60) * 230
        const x = C + Math.cos(a) * r
        const y = C + Math.sin(a) * r
        t === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
      }
      ctx.strokeStyle = k % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.16)'
      ctx.stroke()
    }
  }
}

export function drawDial(canvas, dial) {
  const ctx = canvas.getContext('2d')
  pattern(ctx, dial)

  // outer chapter ring
  ctx.beginPath()
  ctx.arc(C, C, C - 6, 0, Math.PI * 2)
  ctx.arc(C, C, C - 86, 0, Math.PI * 2, true)
  ctx.fillStyle = dial.ring
  ctx.globalAlpha = 0.55
  ctx.fill('evenodd')
  ctx.globalAlpha = 1

  ctx.strokeStyle = dial.mark
  ctx.fillStyle = dial.mark

  // minute track
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI / 2
    const five = i % 5 === 0
    ctx.lineWidth = five ? 0 : 3
    if (five) continue
    ctx.beginPath()
    ctx.moveTo(C + Math.cos(a) * (C - 44), C + Math.sin(a) * (C - 44))
    ctx.lineTo(C + Math.cos(a) * (C - 22), C + Math.sin(a) * (C - 22))
    ctx.globalAlpha = 0.7
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  // applied hour batons
  for (let i = 0; i < 12; i++) {
    ctx.save()
    ctx.translate(C, C)
    ctx.rotate((i / 12) * Math.PI * 2)
    const long = i % 3 === 0
    ctx.shadowColor = 'rgba(0,0,0,0.5)'
    ctx.shadowBlur = 6
    ctx.shadowOffsetY = 3
    ctx.fillRect(-9 - (long ? 3 : 0), -(C - 46), 18 + (long ? 6 : 0), long ? 112 : 80)
    ctx.restore()
  }

  // wordmark & text
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = dial.text
  ctx.font = '500 56px "Fraunces Variable", Georgia, serif'
  ctx.letterSpacing = '14px'
  ctx.fillText('MERIDIAN', C + 7, C - 170)
  ctx.font = '600 24px "DM Sans Variable", system-ui, sans-serif'
  ctx.letterSpacing = '9px'
  ctx.globalAlpha = 0.75
  ctx.fillText('AUTOMATIC · 100 M', C + 4, C + 190)
  ctx.globalAlpha = 1
  return canvas
}

export function makeDialTexture(dial, gl) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = S
  drawDial(canvas, dial)
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = Math.min(8, gl?.capabilities?.getMaxAnisotropy?.() ?? 4)
  tex.needsUpdate = true
  return tex
}

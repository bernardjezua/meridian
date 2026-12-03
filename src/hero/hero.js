import '@fontsource-variable/fraunces/wght.css'
import '@fontsource-variable/fraunces/wght-italic.css'
import '@fontsource-variable/dm-sans/wght.css'
import './hero.css'

// ---------------------------------------------------------------------------
// SHADES: five palettes named after the configurator's dials.
// Each is 5 colour stops, darkest -> brightest. The shader maps its brightness
// field onto this ramp, so swapping the palette re-colours everything.
// ---------------------------------------------------------------------------

const SHADES = [
  { id: 'ink',   name: 'Midnight Ink', stops: ['#060a12', '#101b30', '#2f5489', '#7fa4d6', '#e8e3d5'] },
  { id: 'ivory', name: 'Ivory Grain',  stops: ['#0d0b09', '#2a251c', '#8c7a55', '#d8cfba', '#f7f1e2'] },
  { id: 'moss',  name: 'Moss',         stops: ['#050a07', '#18281e', '#3d6b4b', '#9fc79a', '#ece6d2'] },
  { id: 'ember', name: 'Ember Red',    stops: ['#0c0504', '#4a1511', '#a8402c', '#e89a5c', '#f6d57a'] },
  { id: 'slate', name: 'Slate Mono',   stops: ['#08090a', '#23262b', '#4f5560', '#9aa0aa', '#f0f0ee'] },
]

const hexToRgb = (h) => {
  const n = parseInt(h.slice(1), 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
const flatten = (s) => new Float32Array(s.stops.flatMap(hexToRgb))

// ---------------------------------------------------------------------------
// VERTEX SHADER: one oversized triangle that covers the screen. The art is
// all per-pixel in the fragment shader.
// ---------------------------------------------------------------------------
const VERT = `#version 300 es
in vec2 p;
void main(){ gl_Position = vec4(p, 0.0, 1.0); }`

// ---------------------------------------------------------------------------
// FRAGMENT SHADER: runs once per pixel per frame.
// Input: gl_FragCoord (which pixel am I?) + uniforms. Output: one colour.
// ---------------------------------------------------------------------------
const FRAG = `#version 300 es
precision highp float;
uniform vec2  u_resolution; // canvas size in device pixels
uniform float u_time;       // seconds (own clock: freezes when hidden / reduced motion)
uniform vec2  u_mouse;      // cursor 0..1, y up, eased in JS
uniform vec3  u_pal[5];     // the chosen shade: 5 stops, dark -> light
out vec4 o;

// 1. Noise toolkit. hash = random number per grid cell; noise blends them
//    smoothly; fbm stacks 3 octaves (3, not 4: softer, silkier, cheaper).
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
             mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for(int i=0;i<3;i++){ v += a*noise(p); p = p*2.02 + 17.0; a *= 0.5; }
  return v;
}

// 2. Colour ramp: brightness 0..1 -> blend between the 5 palette stops.
vec3 ramp(float t){
  float x = clamp(t, 0.0, 1.0) * 4.0;
  int i = min(int(floor(x)), 3);
  return mix(u_pal[i], u_pal[i+1], smoothstep(0.0, 1.0, x - float(i)));
}

void main(){
  // 3. uv: pixel coords -> 0..1, x scaled by aspect so shapes stay round.
  vec2 uv = gl_FragCoord.xy / u_resolution;
  float aspect = u_resolution.x / u_resolution.y;
  vec2 st = vec2(uv.x*aspect, uv.y);
  vec2 m  = vec2(u_mouse.x*aspect, u_mouse.y);

  // 4. Mouse lean: pixels near the cursor are pulled toward it, soft falloff.
  vec2 toM = m - st;
  float near = exp(-dot(toM, toM) * 3.5);
  st += toM * near * 0.30;

  // 5. Domain warp: bend the coordinates with noise, then sample noise there.
  //    Slow time -> the flow feels like fabric, not smoke.
  float t = u_time * 0.045;
  vec2 q = vec2(fbm(st*1.1 + vec2(0.0, t)), fbm(st*1.1 + vec2(5.2, -t)));
  float f = fbm(st + 2.6*q + vec2(t*0.5, 0.0));

  // 6. Two layers from the same field f:
  //    glow    = a broad soft curtain, fading toward the top of the screen
  //    threads = fine bright contour lines of f (sin of f, sharpened with pow)
  //              -> thin silk strands, a nod to the guilloché dials.
  float lift   = 1.0 - smoothstep(0.0, 1.1, uv.y + (q.x-0.5)*0.5);
  float glow   = smoothstep(0.2, 0.85, f) * (0.35 + 0.65*lift);
  float threads = pow(0.5 + 0.5*sin(f*14.0 - t*3.0 + q.y*4.0), 10.0) * glow;
  float v = glow*0.70 + threads*0.34 + near*0.14;
  vec3 col = ramp(v);

  // 7. Readability: darken the left side where the headline sits, plus a vignette.
  float textZone = 1.0 - smoothstep(0.15, 0.95, uv.x);
  col *= 1.0 - 0.60*textZone;
  col *= 1.0 - 0.45*smoothstep(0.5, 1.2, length(uv-0.5)*1.4);

  // 8. Film grain, re-rolled ~12x/sec. Also dithers the dark gradients (no banding).
  col += (hash(gl_FragCoord.xy + floor(u_time*12.0)) - 0.5) * 0.04;

  o = vec4(col, 1.0);
}`

// ---------------------------------------------------------------------------
// Shade state + picker UI (works with or without WebGL: the CSS accent still changes)
// ---------------------------------------------------------------------------
const swatchesEl = document.getElementById('swatches')
const nameEl = document.getElementById('shade-name')
const fromHash = () => SHADES.findIndex((s) => `#shade=${s.id}` === location.hash)
let shadeIndex = Math.max(0, fromHash())
let onShade = () => {}

const buttons = SHADES.map((s, i) => {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'swatch'
  b.title = s.name
  b.setAttribute('aria-label', s.name)
  // swatch = a little preview of the ramp
  b.style.background = `radial-gradient(circle at 35% 30%, ${s.stops[3]}, ${s.stops[2]} 55%, ${s.stops[1]})`
  b.addEventListener('click', () => select(i))
  swatchesEl.appendChild(b)
  return b
})

function select(i) {
  shadeIndex = i
  const s = SHADES[i]
  buttons.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)))
  nameEl.textContent = s.name
  document.documentElement.style.setProperty('--accent', s.stops[3] === '#d8cfba' ? s.stops[4] : s.stops[3])
  history.replaceState(null, '', `#shade=${s.id}`)
  dispatchEvent(new CustomEvent('hero:shade', { detail: { id: s.id } }))
  onShade()
}

// ---------------------------------------------------------------------------
// WebGL setup
// ---------------------------------------------------------------------------
const canvas = document.getElementById('hero-canvas')
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' })

function compile(g, type, src) {
  const s = g.createShader(type)
  g.shaderSource(s, src)
  g.compileShader(s)
  if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s))
  return s
}

function start(g) {
  const prog = g.createProgram()
  g.attachShader(prog, compile(g, g.VERTEX_SHADER, VERT))
  g.attachShader(prog, compile(g, g.FRAGMENT_SHADER, FRAG))
  g.linkProgram(prog)
  if (!g.getProgramParameter(prog, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(prog))
  g.useProgram(prog)

  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer())
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW)
  const loc = g.getAttribLocation(prog, 'p')
  g.enableVertexAttribArray(loc)
  g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0)

  const uRes = g.getUniformLocation(prog, 'u_resolution')
  const uTime = g.getUniformLocation(prog, 'u_time')
  const uMouse = g.getUniformLocation(prog, 'u_mouse')
  const uPal = g.getUniformLocation(prog, 'u_pal')

  // Perf: cap devicePixelRatio at 1.5 (per-pixel cost grows with DPR squared)
  const DPR_CAP = 1.5
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP)
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr))
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr))
    g.viewport(0, 0, canvas.width, canvas.height)
    g.uniform2f(uRes, canvas.width, canvas.height)
  }

  // Mouse + palette both ease toward their targets (drift, never snap).
  const target = { x: 0.7, y: 0.6 }
  const cur = { x: 0.7, y: 0.6 }
  let palTarget = flatten(SHADES[shadeIndex])
  const palCur = new Float32Array(palTarget)

  addEventListener('pointermove', (e) => {
    target.x = e.clientX / innerWidth
    target.y = 1 - e.clientY / innerHeight // GL's y points up
  }, { passive: true })

  const draw = (time) => {
    g.uniform1f(uTime, time)
    g.uniform2f(uMouse, cur.x, cur.y)
    g.uniform3fv(uPal, palCur)
    g.drawArrays(g.TRIANGLES, 0, 3)
  }

  resize()
  addEventListener('resize', () => { resize(); if (reduced) draw(14) })

  if (reduced) {
    // Reduced motion: one still frame, no loop, no pointer follow. A shade change just redraws it.
    onShade = () => { palCur.set(flatten(SHADES[shadeIndex])); draw(14) }
    draw(14)
    return
  }

  onShade = () => { palTarget = flatten(SHADES[shadeIndex]) }
  let raf = 0
  let last = performance.now()
  let clock = 14
  const frame = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    clock += dt                                  // own clock: pauses cleanly, no jump on resume
    const k = 1 - Math.exp(-dt * 3)              // frame-rate independent easing
    cur.x += (target.x - cur.x) * k
    cur.y += (target.y - cur.y) * k
    const kp = 1 - Math.exp(-dt * 2.2)           // palette cross-fades in about a second
    for (let i = 0; i < 15; i++) palCur[i] += (palTarget[i] - palCur[i]) * kp
    draw(clock)
    raf = requestAnimationFrame(frame)
  }
  const play = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame) } }
  const pause = () => { cancelAnimationFrame(raf); raf = 0 }
  // Perf: no rendering at all while the tab is hidden
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()))
  play()
}

select(shadeIndex)
if (!gl) {
  canvas.remove() // CSS gradient on <body> (same family of colours) shows instead
} else {
  try {
    start(gl)
  } catch (err) {
    console.error('Hero shader failed, using CSS gradient:', err)
    canvas.remove()
  }
}

// ---------------------------------------------------------------------------
// 3D watch: lazy-loaded after first paint so the shader hero shows instantly.
// It reuses the configurator's procedural watch and wears the chosen shade as its dial.
// ---------------------------------------------------------------------------
const loadWatch = () => import('./mountWatch.jsx').then((m) => m.mountWatch(document.getElementById('watch-root'), SHADES[shadeIndex].id))
if ('requestIdleCallback' in window) requestIdleCallback(loadWatch, { timeout: 1200 })
else setTimeout(loadWatch, 200)

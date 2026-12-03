import '@fontsource-variable/fraunces/wght.css'
import '@fontsource-variable/fraunces/wght-italic.css'
import '@fontsource-variable/dm-sans/wght.css'

// ---------------------------------------------------------------------------
// VERTEX SHADER: a single oversized triangle that covers the screen.
// All the art happens per-pixel in the fragment shader below.
// ---------------------------------------------------------------------------
const VERT = `#version 300 es
in vec2 p;
void main(){ gl_Position = vec4(p, 0.0, 1.0); }`

// ---------------------------------------------------------------------------
// FRAGMENT SHADER: runs once for every pixel, every frame.
// Input: gl_FragCoord (which pixel am I?) + uniforms. Output: one colour.
// ---------------------------------------------------------------------------
const FRAG = `#version 300 es
precision highp float;
uniform vec2  u_resolution; // canvas size in device pixels
uniform float u_time;       // seconds (frozen when paused / reduced motion)
uniform vec2  u_mouse;      // cursor, 0..1, y up, eased in JS
out vec4 o;

// --- 1. noise toolkit: a hash gives each grid cell a random number,
//        value noise smoothly blends those, fbm stacks 4 octaves for detail.
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);                         // smoothstep easing between cells
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
             mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for(int i=0;i<4;i++){ v += a*noise(p); p = p*2.03 + 17.0; a *= 0.5; }
  return v;
}

// --- 2. palette: Meridian's own colours (ink black -> deep blue -> plum -> gold).
vec3 palette(float t){
  vec3 ink  = vec3(0.043, 0.039, 0.035);
  vec3 blue = vec3(0.17, 0.30, 0.52);
  vec3 plum = vec3(0.45, 0.22, 0.34);
  vec3 gold = vec3(0.85, 0.64, 0.25);
  vec3 hi   = vec3(0.96, 0.84, 0.48);
  vec3 c = mix(ink, blue, smoothstep(0.15, 0.45, t));
  c = mix(c, plum, smoothstep(0.40, 0.65, t));
  c = mix(c, gold, smoothstep(0.60, 0.85, t));
  return mix(c, hi, smoothstep(0.85, 1.0, t));
}

void main(){
  // --- 3. uv: turn pixel coords into resolution-independent coords.
  //        x,y in 0..1, then x is scaled by aspect so circles stay circles.
  vec2 uv = gl_FragCoord.xy / u_resolution;
  float aspect = u_resolution.x / u_resolution.y;
  vec2 st = vec2(uv.x*aspect, uv.y);
  vec2 m  = vec2(u_mouse.x*aspect, u_mouse.y);

  // --- 4. mouse influence: pixels near the cursor get pushed toward it,
  //        so the flow field "leans" at the cursor with a soft falloff.
  vec2 toM = m - st;
  float near = exp(-dot(toM, toM) * 3.0);
  st += toM * near * 0.35;

  // --- 5. domain warping: bend the coordinates with noise twice
  //        (noise of noise) -> flowing curtain shapes. Time slides it along.
  float t = u_time * 0.06;
  vec2 q = vec2(fbm(st*1.4 + vec2(0.0, t)),
                fbm(st*1.4 + vec2(5.2, -t)));
  vec2 r = vec2(fbm(st*1.8 + 3.0*q + vec2(1.7, 9.2) + t*1.3),
                fbm(st*1.8 + 3.0*q + vec2(8.3, 2.8) - t));
  float f = fbm(st*1.2 + 3.2*r);

  // --- 6. shape it into aurora bands: bright ribbons that rise from the bottom
  //        and fade toward the top, brighter again near the cursor.
  float ribbon = smoothstep(0.25, 0.9, f) * (0.35 + 0.65*(1.0 - smoothstep(0.0, 1.05, uv.y + (q.x-0.5)*0.5)));
  float v = ribbon + near*0.18;
  vec3 col = palette(clamp(v, 0.0, 1.0));

  // --- 7. readability: darken the left ~55% where the headline sits, plus a vignette.
  //        Contrast is part of the design, not an afterthought.
  float textZone = 1.0 - smoothstep(0.15, 0.95, uv.x); // 1 on the left, 0 on the right
  col *= 1.0 - 0.62*textZone;
  col *= 1.0 - 0.45*smoothstep(0.5, 1.2, length(uv-0.5)*1.4);

  // --- 8. film grain: per-pixel random, re-rolled ~12x/sec, tiny amplitude.
  //        It also dithers the dark gradients so they don't band.
  float g = hash(gl_FragCoord.xy + floor(u_time*12.0)) - 0.5;
  col += g * 0.045;

  o = vec4(col, 1.0);
}`

const canvas = document.getElementById('hero-canvas')
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' })

if (!gl) {
  canvas.remove() // body's CSS gradient (same palette) shows through
} else {
  const compile = (type, src) => {
    const s = gl.createShader(type)
    gl.shaderSource(s, src); gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
    return s
  }
  try {
    const prog = gl.createProgram()
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT))
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG))
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog))
    gl.useProgram(prog)

    // one big triangle covering clip space
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

    const uRes = gl.getUniformLocation(prog, 'u_resolution')
    const uTime = gl.getUniformLocation(prog, 'u_time')
    const uMouse = gl.getUniformLocation(prog, 'u_mouse')

    // Perf: cap devicePixelRatio at 1.5 (the shader is per-pixel, cost scales with pixels^2 of DPR)
    const DPR_CAP = 1.5
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP)
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr))
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr))
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(uRes, canvas.width, canvas.height)
    }

    // Mouse: target follows the pointer, current value eases toward it each frame (feels like drift, not a snap)
    const target = { x: 0.7, y: 0.6 }, cur = { x: 0.7, y: 0.6 }
    addEventListener('pointermove', (e) => {
      target.x = e.clientX / innerWidth
      target.y = 1 - e.clientY / innerHeight // flip: GL's y points up
    }, { passive: true })

    const draw = (time) => {
      gl.uniform1f(uTime, time)
      gl.uniform2f(uMouse, cur.x, cur.y)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    resize()
    addEventListener('resize', resize)

    if (reduced) {
      // Reduced motion: render ONE still frame (fixed time, centred mouse), no loop, no pointer follow.
      draw(14.0)
    } else {
      let raf = 0, last = performance.now(), clock = 14.0
      const frame = (now) => {
        const dt = Math.min(0.1, (now - last) / 1000); last = now
        clock += dt                                   // our own clock: pauses cleanly, no time jump on resume
        const k = 1 - Math.exp(-dt * 3)               // frame-rate independent easing
        cur.x += (target.x - cur.x) * k
        cur.y += (target.y - cur.y) * k
        draw(clock)
        raf = requestAnimationFrame(frame)
      }
      const start = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame) } }
      const stop = () => { cancelAnimationFrame(raf); raf = 0 }
      // Perf: stop rendering entirely while the tab is hidden
      document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()))
      start()
    }
  } catch (err) {
    console.error('Hero shader failed, using CSS gradient:', err)
    canvas.remove()
  }
}

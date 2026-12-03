# FE-AA3: Signature Hero (fullscreen shader)

**Live URL:** _add after deploy_ → `<your-site>/hero/`
**Route:** `/hero/` (separate page, the FE-AA2 configurator at `/` is untouched)
**Files:** `hero/index.html` · `src/hero/hero.js` (shader + picker) · `src/hero/mountWatch.jsx` (3D watch) · `src/hero/hero.css`

## What it is

A gold-and-ink "silk aurora" fullscreen fragment shader behind a Meridian headline, with the real 3D watch from the configurator floating on top. The flow field leans toward your cursor. Five shades (named after the configurator dials: Midnight Ink, Ivory Grain, Moss, Ember Red, Slate Mono) recolour the shader and swap the watch's dial. The choice is kept in the URL (`#shade=ember`).

## Reduced-motion / perf fallback (one-liner)

> Reduced-motion users get one still shader frame (no loop, no cursor tracking) and a static SVG watch instead of 3D; no WebGL falls back to a same-family CSS gradient. DPR is capped at 1.5 for the shader and 1.75 for the watch, and rendering stops while the tab is hidden.

## How the shader thinks (uv / time / mouse)

The fragment shader runs once for **every pixel, every frame**. It only knows *which pixel it is* and a few numbers I hand it (uniforms), and it must output one colour.

| Uniform | Meaning | Used for |
|---|---|---|
| `u_resolution` | canvas size in pixels | turning pixel coords into `uv` (0..1) |
| `u_time` | seconds, from my own clock | slides the noise so it flows; re-rolls grain |
| `u_mouse` | cursor 0..1, eased in JS | pulls the flow toward the cursor |
| `u_pal[5]` | the chosen shade's 5 colours | the colour ramp |

## The shader, section by section

1. **Noise toolkit**: `hash` gives each grid cell a random number, `noise` blends those smoothly, `fbm` stacks 3 layers of noise at finer detail. This is the raw "organic" material.
2. **Colour ramp**: turns a brightness number (0..1) into a colour by blending between the shade's 5 stops, dark to light. Change the palette and everything recolours.
3. **uv**: divides the pixel position by the canvas size so the picture is resolution-independent, and multiplies x by the aspect ratio so shapes aren't stretched.
4. **Mouse lean**: `near` is a soft bubble around the cursor (`exp` falloff). Pixels inside it are shifted toward the cursor, so the flow bends toward you.
5. **Domain warp**: I bend the coordinates with noise (`q`), then sample noise at the bent position (`f`). Noise-of-noise gives flowing curtain shapes. Time moves it slowly so it feels like fabric.
6. **Glow + silk threads**: from the same field `f` I make a broad soft `glow` that fades toward the top, and thin bright `threads` (sine of `f`, sharpened with `pow`). The threads are a nod to guilloché dials. They add up into one brightness value, then go through the ramp.
7. **Readability**: the left side (where the headline sits) is darkened with a smooth mask, plus a vignette, so the text keeps its contrast.
8. **Grain**: tiny per-pixel random noise, re-rolled about 12 times a second. It adds a film feel and breaks up banding in dark gradients.

### Full source (GLSL ES 3.00)

```glsl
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
}
```

(The tiny vertex shader just draws one big triangle covering the screen. All the art is above.)

## Perf and accessibility notes

- `devicePixelRatio` capped (shader 1.5, watch 1.75). The shader is per-pixel, so cost grows with DPR squared.
- Own animation clock + `visibilitychange`: rendering stops while the tab is hidden, with no time jump on return.
- Mouse and palette are eased with frame-rate-independent smoothing.
- `prefers-reduced-motion`: single still frame, no loop, no pointer follow; picking a shade just redraws that frame.
- Watch is lazy-loaded after first paint; the static SVG poster is used for reduced-motion, low-power or no-WebGL.
- Shader compile/link failure or no WebGL2: canvas is removed and the CSS gradient shows.
- Shade buttons are real `<button>`s with labels and `aria-pressed`.

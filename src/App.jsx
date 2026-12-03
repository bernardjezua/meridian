import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CASES, DIALS, HANDS, STRAPS, BASE_PRICE,
  decodeConfig, encodeConfig, getCase, getDial, getHands, getStrap, priceOf,
} from './config'
import { store, triggerBurst } from './store'
import { detect } from './capabilities'
import { playBurst } from './fxDom'
import Poster from './ui/Poster'
import Logo from './ui/Logo'

// The whole 3D stack (three + react-three-fiber) lives behind this dynamic import.
const Experience = lazy(() => import('./three/Experience'))

const LAYERS = [
  { n: '01', t: 'Sapphire crystal', d: 'Domed and glare-proofed on both faces. Scratch resistance second only to diamond.' },
  { n: '02', t: 'Hands', d: 'Cut, polished and set by hand. Pick baton, dauphine or sword; the seconds hand stays a quiet gold.' },
  { n: '03', t: 'Dial', d: 'Applied indices over a hand-finished surface: sunburst, grain or guilloché, in five colours.' },
  { n: '04', t: 'Movement', d: 'Automatic calibre, 72 hours of reserve, 28,800 vph. Every jewel set under a loupe.' },
  { n: '05', t: 'Case & caseback', d: '40 mm, 100 m water resistance. Steel, rose gold or black DLC, with a sapphire display back.' },
]

const SPOTS = { case: [0.95, 0.55, 0.45], dial: [0, 0.15, 0.55], hands: [0.05, 0.3, 0.6], strap: [0, -1.9, 0.3] }
const fmt = (n) => '$' + n.toLocaleString('en-US')

export default function App() {
  const caps = useMemo(() => detect(), [])
  const [config, setConfig] = useState(() => decodeConfig(location.hash))
  const [enable3d, setEnable3d] = useState(caps.auto)
  const [ready, setReady] = useState(false)
  const [layer, setLayer] = useState(0)
  const [toast, setToast] = useState('')
  const toastTimer = useRef()

  store.reduced = caps.reduced

  // ---- load the canvas only after the page has painted
  const [mountCanvas, setMountCanvas] = useState(false)
  useEffect(() => {
    if (!enable3d) return
    const go = () => setMountCanvas(true)
    const id = 'requestIdleCallback' in window ? requestIdleCallback(go, { timeout: 1500 }) : setTimeout(go, 300)
    return () => ('cancelIdleCallback' in window ? cancelIdleCallback(id) : clearTimeout(id))
  }, [enable3d])

  // ---- scroll state for the DOM (stage + craft layer); the 3D rig reads the same sections itself
  useEffect(() => {
    let raf = 0
    const read = () => {
      raf = 0
      const secs = [0, 1, 2, 3].map((i) => document.querySelector(`[data-section="${i}"]`))
      const craft = secs[1]
      if (craft) {
        const r = craft.getBoundingClientRect()
        const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight)))
        store.craftProgress = p
        setLayer(Math.min(4, Math.floor(p * 5)))
      }
    }
    const on = () => !raf && (raf = requestAnimationFrame(read))
    read()
    window.addEventListener('scroll', on, { passive: true })
    window.addEventListener('resize', on)
    return () => {
      window.removeEventListener('scroll', on)
      window.removeEventListener('resize', on)
    }
  }, [])

  // ---- keep the URL shareable
  useEffect(() => {
    history.replaceState(null, '', '#' + encodeConfig(config))
  }, [config])

  // ---- pixelfx in the static fallback: same sprite sheet, played in the DOM
  useEffect(() => {
    if (ready) return
    const h = (e) => {
      const a = document.querySelector('[data-anchor="2"]')
      if (!a) return
      const r = a.getBoundingClientRect()
      playBurst(r.left + r.width / 2, r.top + r.height / 2, e.detail.fx, 3)
    }
    window.addEventListener('meridian:burst', h)
    return () => window.removeEventListener('meridian:burst', h)
  }, [ready])

  const change = useCallback((key, id) => {
    setConfig((c) => (c[key] === id ? c : { ...c, [key]: id }))
    const fx = key === 'case' ? getCase(id).fx : 'gold'
    triggerBurst(SPOTS[key], fx)
  }, [])

  const price = priceOf(config)
  const cs = getCase(config.case)
  const dl = getDial(config.dial)
  const hd = getHands(config.hands)
  const sp = getStrap(config.strap)

  const say = (m) => {
    setToast(m)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 3200)
  }
  const reserve = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    playBurst(r.left + r.width / 2, r.top + r.height / 2, 'gold', 3)
    say('Demo only: no order was placed. Your build is saved in the link.')
  }
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(location.href)
      say('Link copied. Anyone opening it sees your exact watch.')
    } catch {
      say('Copy the address bar to share your build.')
    }
  }

  const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: caps.reduced ? 'auto' : 'smooth' })

  // ---- drag / keyboard rotate on the configurator stage
  const drag = useRef(null)
  const onDown = (e) => {
    drag.current = { x: e.clientX, y: e.clientY }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const onMove = (e) => {
    if (!drag.current) return
    store.dragX += (e.clientX - drag.current.x) * 0.009
    store.dragY = Math.max(-0.7, Math.min(0.7, store.dragY + (e.clientY - drag.current.y) * 0.004))
    drag.current = { x: e.clientX, y: e.clientY }
  }
  const onUp = () => (drag.current = null)
  const onKey = (e) => {
    if (e.key === 'ArrowLeft') store.dragX -= 0.3
    else if (e.key === 'ArrowRight') store.dragX += 0.3
    else if (e.key === 'ArrowUp') store.dragY = Math.max(-0.7, store.dragY - 0.15)
    else if (e.key === 'ArrowDown') store.dragY = Math.min(0.7, store.dragY + 0.15)
    else if (e.key === 'Home') (store.dragX = 0), (store.dragY = 0)
    else return
    e.preventDefault()
  }

  const show3d = ready
  const anchorFallback = (i) => (!show3d ? <Poster config={config} className={i === 1 ? 'poster--dim' : ''} /> : null)

  return (
    <>
      <div className="fx-layer" aria-hidden="true" />
      <div className={`stage3d ${show3d ? 'is-ready' : ''}`} aria-hidden="true">
        {mountCanvas && (
          <Suspense fallback={null}>
            <Experience config={config} onReady={() => setReady(true)} />
          </Suspense>
        )}
      </div>
      <div className="grain" aria-hidden="true" />
      <div id="perf" className="perf" aria-hidden="true" />

      <header className="nav">
        <a className="wordmark" href="#top" onClick={(e) => (e.preventDefault(), window.scrollTo({ top: 0, behavior: caps.reduced ? 'auto' : 'smooth' }))}>
          <Logo className="wordmark__mark" />
          <span>MERIDIAN</span>
        </a>
        <nav aria-label="Primary">
          <button onClick={() => scrollTo('craft')}>Craft</button>
          <button onClick={() => scrollTo('configure')}>Configure</button>
          <button className="nav__cta" onClick={() => scrollTo('configure')}>
            <span>Build yours</span>
            <b>{fmt(price)}</b>
          </button>
        </nav>
      </header>

      <main id="top">
        {/* ---------------------------------------------------------------- hero */}
        <section className="hero" data-section="0">
          <div className="hero__copy">
            <p className="eyebrow">Automatic chronometer · Made to order</p>
            <h1>
              Time, <em>tuned</em> to&nbsp;you.
            </h1>
            <p className="lede">
              One 40&nbsp;mm case, built from the parts you choose. Turn it, take it apart, change the dial,
              then reserve the exact watch on your screen.
            </p>
            <div className="hero__actions">
              <button className="btn btn--gold" onClick={() => scrollTo('configure')}>
                Build yours
              </button>
              <button className="btn btn--ghost" onClick={() => scrollTo('craft')}>
                See what’s inside
              </button>
            </div>
          </div>
          <div className="hero__anchor" data-anchor="0">
            {anchorFallback(0)}
          </div>
          <ul className="specs" aria-label="Key specifications">
            <li><b>40 mm</b><span>Case</span></li>
            <li><b>72 h</b><span>Power reserve</span></li>
            <li><b>100 m</b><span>Water resistant</span></li>
            <li><b>Sapphire</b><span>Crystal & caseback</span></li>
          </ul>
        </section>

        {/* ---------------------------------------------------------------- craft (exploded view) */}
        <section className="craft" id="craft" data-section="1">
          <div className="craft__sticky">
            <div className="craft__copy">
              <p className="eyebrow">Anatomy</p>
              <h2>Five layers.<br />Nothing hidden.</h2>
              <ol className="layers">
                {LAYERS.map((l, i) => (
                  <li key={l.n} className={i === layer ? 'is-active' : ''} aria-current={i === layer}>
                    <span className="layers__n">{l.n}</span>
                    <div>
                      <h3>{l.t}</h3>
                      <p>{l.d}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <p className="scrollhint" aria-hidden="true">Scroll to take it apart</p>
            </div>
            <div className="craft__anchor" data-anchor="1">
              {anchorFallback(1)}
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------------- configurator */}
        <section className="config" id="configure" data-section="2">
          <div
            className="config__stage"
            data-anchor="2"
            tabIndex={0}
            role="group"
            aria-label="Watch preview. Drag or use the arrow keys to rotate, Home to reset."
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onDoubleClick={() => ((store.dragX = 0), (store.dragY = 0))}
            onKeyDown={onKey}
          >
            {anchorFallback(2)}
            <p className="config__hint">{show3d ? 'Drag to rotate · double-click to reset' : 'Preview'}</p>
          </div>

          <aside className="panel" aria-label="Configure your watch">
            <div className="panel__head">
              <p className="eyebrow">Configure</p>
              <h2>Your Meridian</h2>
            </div>

            <fieldset>
              <legend>Case <span>{cs.name}</span></legend>
              <div className="swatches">
                {CASES.map((c) => (
                  <Swatch key={c.id} active={config.case === c.id} label={c.name} onClick={() => change('case', c.id)}
                    style={{ background: `linear-gradient(135deg,#fff8 0%,${c.color} 45%,#0006 100%)` }} />
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend>Dial <span>{dl.name}</span></legend>
              <div className="swatches">
                {DIALS.map((d) => (
                  <Swatch key={d.id} active={config.dial === d.id} label={d.name} onClick={() => change('dial', d.id)}
                    style={{ background: `radial-gradient(circle at 35% 30%, #fff3, ${d.base} 55%)` }} />
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend>Hands <span>{hd.name}</span></legend>
              <div className="seg" role="radiogroup" aria-label="Hands">
                {HANDS.map((h) => (
                  <button key={h.id} role="radio" aria-checked={config.hands === h.id}
                    className={config.hands === h.id ? 'is-on' : ''} onClick={() => change('hands', h.id)}>
                    {h.name}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend>Strap <span>{sp.name}</span></legend>
              <div className="swatches">
                {STRAPS.map((s) => (
                  <Swatch key={s.id} active={config.strap === s.id} label={s.name} onClick={() => change('strap', s.id)}
                    square style={{ background: s.kind === 'bracelet'
                      ? 'repeating-linear-gradient(90deg,#e4e8ec 0 6px,#8d949c 6px 8px)'
                      : `linear-gradient(135deg,${s.color},#000a)` }} />
                ))}
              </div>
            </fieldset>

            <div className="panel__foot">
              <div className="price">
                <span>Total</span>
                <b key={price} aria-live="polite">{fmt(price)}</b>
                <small>from {fmt(BASE_PRICE)}</small>
              </div>
              <div className="panel__btns">
                <button className="btn btn--gold" onClick={reserve}>Reserve this watch</button>
                <button className="btn btn--ghost" onClick={copyLink}>Copy link</button>
              </div>
            </div>
          </aside>
        </section>

        {/* ---------------------------------------------------------------- finale */}
        <section className="end" data-section="3">
          <div className="end__anchor" data-anchor="3">{anchorFallback(3)}</div>
          <div className="end__copy">
            <p className="eyebrow">Made for one wrist</p>
            <h2>Yours, in about twelve weeks.</h2>
            <dl className="summary">
              <div><dt>Case</dt><dd>{cs.name}</dd></div>
              <div><dt>Dial</dt><dd>{dl.name}</dd></div>
              <div><dt>Hands</dt><dd>{hd.name}</dd></div>
              <div><dt>Strap</dt><dd>{sp.name}</dd></div>
              <div className="summary__total"><dt>Total</dt><dd>{fmt(price)}</dd></div>
            </dl>
            <div className="hero__actions">
              <button className="btn btn--gold" onClick={reserve}>Reserve this watch</button>
              <button className="btn btn--ghost" onClick={() => scrollTo('configure')}>Keep tuning</button>
            </div>
          </div>
        </section>
      </main>

      <footer className="foot">
        <span>MERIDIAN is a fictional brand made for a front-end 3D assignment.</span>
        <span>3D with React Three Fiber · sparkles are a <a href="https://github.com/patch-gg/pixelfx" target="_blank" rel="noreferrer">pixelfx</a> sprite sheet</span>
      </footer>

      {!enable3d && caps.webgl && (
        <div className="notice" role="status">
          <p>{caps.reason} Showing the lightweight version.</p>
          <button className="btn btn--ghost" onClick={() => setEnable3d(true)}>Enable 3D</button>
        </div>
      )}
      {!caps.webgl && (
        <div className="notice" role="status"><p>{caps.reason} Showing the lightweight version.</p></div>
      )}
      <div className={`toast ${toast ? 'is-on' : ''}`} role="status">{toast}</div>
    </>
  )
}

function Swatch({ active, label, onClick, style, square }) {
  return (
    <button className={`sw ${square ? 'sw--sq' : ''} ${active ? 'is-on' : ''}`} onClick={onClick}
      aria-label={label} aria-pressed={active} title={label}>
      <i style={style} />
    </button>
  )
}

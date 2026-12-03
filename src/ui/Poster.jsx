import { getCase, getDial, getStrap } from '../config'

// Static, config-aware SVG watch. It is the first thing painted (so there is never an
// empty hero), and the permanent fallback for reduced-motion / low-power / no-WebGL.
export default function Poster({ config, className = '' }) {
  const c = getCase(config.case)
  const d = getDial(config.dial)
  const s = getStrap(config.strap)
  const handColor = d.light ? '#2f2a24' : c.hand
  const tick = (i, long) => {
    const a = (i / 12) * Math.PI * 2
    const r1 = long ? 74 : 78
    const r2 = 88
    return (
      <line
        key={i}
        x1={100 + Math.sin(a) * r1}
        y1={100 - Math.cos(a) * r1}
        x2={100 + Math.sin(a) * r2}
        y2={100 - Math.cos(a) * r2}
        stroke={d.mark}
        strokeWidth={long ? 4 : 2.6}
        strokeLinecap="butt"
      />
    )
  }
  return (
    <svg className={`poster ${className}`} viewBox="0 0 200 330" role="img" aria-label={`Meridian watch: ${c.name} case, ${d.name} dial, ${s.name}`}>
      <defs>
        <linearGradient id="pc" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".7" />
          <stop offset=".45" stopColor={c.color} />
          <stop offset="1" stopColor="#000" stopOpacity=".45" />
        </linearGradient>
        <radialGradient id="pd" cx=".4" cy=".35" r=".85">
          <stop offset="0" stopColor="#fff" stopOpacity=".18" />
          <stop offset="1" stopColor="#000" stopOpacity=".4" />
        </radialGradient>
      </defs>
      {/* strap */}
      <rect x="62" y="0" width="76" height="115" rx="6" fill={s.color} />
      <rect x="62" y="215" width="76" height="115" rx="6" fill={s.color} />
      {s.kind === 'bracelet' &&
        Array.from({ length: 12 }).map((_, i) => (
          <g key={i} fill="none" stroke="#000" strokeOpacity=".35" strokeWidth="1">
            <line x1="62" x2="138" y1={8 + i * 9} y2={8 + i * 9} />
            <line x1="62" x2="138" y1={222 + i * 9} y2={222 + i * 9} />
          </g>
        ))}
      <rect x="62" y="0" width="76" height="115" rx="6" fill="url(#pd)" opacity=".5" />
      <rect x="62" y="215" width="76" height="115" rx="6" fill="url(#pd)" opacity=".5" />
      {/* lugs, crown, case */}
      <g transform="translate(0 65)">
        <rect x="55" y="-10" width="14" height="46" rx="5" fill="url(#pc)" />
        <rect x="131" y="-10" width="14" height="46" rx="5" fill="url(#pc)" />
        <rect x="55" y="164" width="14" height="46" rx="5" fill="url(#pc)" />
        <rect x="131" y="164" width="14" height="46" rx="5" fill="url(#pc)" />
        <rect x="190" y="90" width="9" height="20" rx="3" fill="url(#pc)" />
        <circle cx="100" cy="100" r="99" fill="url(#pc)" transform="scale(.97) translate(3 3)" />
        <circle cx="100" cy="100" r="88" fill={d.base} />
        <circle cx="100" cy="100" r="88" fill="url(#pd)" />
        <circle cx="100" cy="100" r="88" fill="none" stroke={d.ring} strokeWidth="9" opacity=".6" />
        {Array.from({ length: 12 }).map((_, i) => tick(i, i % 3 === 0))}
        <text x="100" y="142" textAnchor="middle" fontFamily="Fraunces Variable, Georgia, serif" fontSize="10" letterSpacing="3.5" fill={d.text}>
          MERIDIAN
        </text>
        {/* hands at 10:10 */}
        <g stroke={handColor} strokeLinecap="butt">
          <line x1="100" y1="100" x2="74" y2="64" strokeWidth={config.hands === 'baton' ? 5 : 6} />
          <line x1="100" y1="100" x2="132" y2="45" strokeWidth={config.hands === 'baton' ? 3.6 : 4.4} />
        </g>
        <line x1="100" y1="112" x2="100" y2="30" stroke="#d9a441" strokeWidth="1.2" />
        <circle cx="100" cy="100" r="4.5" fill={handColor} />
        <circle cx="100" cy="100" r="95" fill="none" stroke="#fff" strokeOpacity=".16" />
      </g>
    </svg>
  )
}

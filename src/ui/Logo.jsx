// MERIDIAN mark: a Roman M with a plumb line hanging from a gold "noon" sun.
// Black parts use currentColor so it works on any background.
export default function Logo({ className = '', title = 'Meridian' }) {
  return (
    <svg className={className} viewBox="30 18 196 196" role="img" aria-label={title} focusable="false">
      <g fill="currentColor">
        <rect x="46" y="64" width="14" height="140" />
        <rect x="196" y="64" width="14" height="140" />
        <rect x="36" y="60" width="34" height="4" />
        <rect x="186" y="60" width="34" height="4" />
        <rect x="36" y="204" width="34" height="4" />
        <rect x="186" y="204" width="34" height="4" />
        <rect x="126.5" y="40" width="3" height="112" />
      </g>
      <path d="M60 64L128 198L196 64" fill="none" stroke="currentColor" strokeWidth="6" strokeMiterlimit="4" />
      <circle cx="128" cy="30" r="7" fill="#d9a441" />
    </svg>
  )
}

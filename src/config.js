// Everything the configurator can change. Plain data so the 3D scene,
// the SVG fallback and the UI all read from one source of truth.

export const BASE_PRICE = 1850

export const CASES = [
  { id: 'steel', name: 'Polished Steel', color: '#cfd4da', rough: 0.2, hand: '#e6e9ed', price: 0, fx: 'ice' },
  { id: 'rose', name: 'Rose Gold', color: '#d9a08a', rough: 0.2, hand: '#f0c2ad', price: 2400, fx: 'gold' },
  { id: 'black', name: 'Black DLC', color: '#383a41', rough: 0.3, hand: '#d9dde2', price: 600, fx: 'ice' },
]

export const DIALS = [
  { id: 'ink', name: 'Midnight Ink', base: '#101b30', ring: '#1a2a47', text: '#e8e3d5', mark: '#e8e3d5', pattern: 'sunburst', price: 0 },
  { id: 'ivory', light: true, name: 'Ivory Grain', base: '#e9e1cf', ring: '#d8cfba', text: '#2b2721', mark: '#2b2721', pattern: 'grain', price: 150 },
  { id: 'moss', name: 'Moss Guilloché', base: '#24382c', ring: '#2e4636', text: '#ece6d2', mark: '#ece6d2', pattern: 'guilloche', price: 300 },
  { id: 'ember', name: 'Ember Red', base: '#6d1e17', ring: '#842a20', text: '#f3e6d2', mark: '#f3e6d2', pattern: 'sunburst', price: 200 },
  { id: 'slate', name: 'Slate Mono', base: '#3b3f46', ring: '#4a4f58', text: '#f0f0ee', mark: '#f0f0ee', pattern: 'grain', price: 0 },
]

export const HANDS = [
  { id: 'baton', name: 'Baton', price: 0 },
  { id: 'dauphine', name: 'Dauphine', price: 120 },
  { id: 'sword', name: 'Sword', price: 120 },
]

export const STRAPS = [
  { id: 'saddle', name: 'Saddle Leather', kind: 'strap', color: '#8b5632', rough: 0.62, price: 0 },
  { id: 'oxblood', name: 'Oxblood Leather', kind: 'strap', color: '#4b1d1f', rough: 0.58, price: 0 },
  { id: 'rubber', name: 'Midnight Rubber', kind: 'strap', color: '#15171a', rough: 0.85, price: -100 },
  { id: 'bracelet', name: 'Link Bracelet', kind: 'bracelet', color: '#cfd4da', rough: 0.22, price: 450 },
]

export const DEFAULT_CONFIG = { case: 'steel', dial: 'ink', hands: 'baton', strap: 'saddle' }

const byId = (list) => (id) => list.find((x) => x.id === id) || list[0]
export const getCase = byId(CASES)
export const getDial = byId(DIALS)
export const getHands = byId(HANDS)
export const getStrap = byId(STRAPS)

export function priceOf(c) {
  return BASE_PRICE + getCase(c.case).price + getDial(c.dial).price + getHands(c.hands).price + getStrap(c.strap).price
}

// Shareable URL: #c=steel.ink.baton.saddle
export function encodeConfig(c) {
  return `c=${c.case}.${c.dial}.${c.hands}.${c.strap}`
}
export function decodeConfig(hash) {
  const m = /c=([a-z]+)\.([a-z]+)\.([a-z]+)\.([a-z]+)/.exec(hash || '')
  if (!m) return { ...DEFAULT_CONFIG }
  const [, c, d, h, s] = m
  return { case: getCase(c).id, dial: getDial(d).id, hands: getHands(h).id, strap: getStrap(s).id }
}

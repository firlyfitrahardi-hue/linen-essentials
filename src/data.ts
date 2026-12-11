import manifest from './garments.json'
import type { Keys } from './fit-engine'

/** Public files are served relative to the page, so the site works from any folder. */
export const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`

export const STORE = 'https://www.tokopedia.com/linen-essentials'
export const INSTAGRAM = 'https://www.instagram.com/linen.essentials/'
export const LINKTREE = 'https://linktr.ee/Linen.essentials'
export const PRICE_DATE = '12 December 2026'

type Kind = 'top' | 'bottom' | 'dress'
interface Anchor {
  y: number
  l: number
  r: number
}

export interface Piece {
  slug: string
  place: string
  name: string
  line: 'City' | 'Yoga'
  price: number
  was?: number
  colourName: string
  blurb: string
  href: string
  kind: Kind
  /** Median colour of the garment. */
  colour: string
  /** A ground in the garment's own hue, dark or light enough for the garment to read on it. */
  ground: string
  /** Text colour on the ground: whichever of ink or paper contrasts more. */
  on: string
  w: number
  h: number
  /** Shoulder line for tops and dresses, waistband for trousers. Fractions of the cut-out. */
  anchor: Anchor
  /** Points the fitting room pins to a body (scripts/garment-keys.mjs). */
  keys: Keys
  /** The cut-out the fitting room draws: without the strap behind the neck, where the piece has one. */
  fitSrc: string
}

const P = (slug: string) => `${STORE}/${slug}`

// Names, prices and links from the Tokopedia store on 12 December 2026.
// Descriptions are drawn from the brand's own product photos.
const catalogue: Omit<Piece, 'kind' | 'colour' | 'ground' | 'on' | 'w' | 'h' | 'anchor' | 'keys' | 'fitSrc'>[] = [
  {
    slug: 'london', place: 'London', name: 'Tailored Jacket', line: 'City', price: 769000, colourName: 'cocoa',
    blurb: 'A rounded Peter Pan collar, knotted frog buttons down the front and piped cuffs that flare a little.',
    href: P('linen-essentials-100-linen-tailored-jacket-london-collection-1738393223190578376-1738393259976393928'),
  },
  {
    slug: 'berlin', place: 'Berlin', name: 'Multiway Jacket', line: 'City', price: 769000, was: 800000, colourName: 'cerulean',
    blurb: 'A cropped, boxy jacket with a tall collar. Unisex, and worn more than one way.',
    href: P('linen-essentials-100-linen-multiway-jacket-jaket-wanita-pria-berlin-collection-1736230468460119240-1738242664730887368'),
  },
  {
    slug: 'tokyo', place: 'Tokyo', name: 'Wide Leg Pants', line: 'City', price: 629000, was: 720000, colourName: 'black',
    blurb: 'High waist, front pleats and a long, wide leg that moves when you walk.',
    href: P('linen-essentials-100-linen-wide-leg-pants-celana-wanita-wide-leg-pants-wanita-tokyo-collection-1734111230611129544-1738599702834676936'),
  },
  {
    slug: 'seoul', place: 'Seoul', name: 'Oversized Shirt', line: 'City', price: 599000, was: 665000, colourName: 'sky',
    blurb: 'Dropped shoulders, a chest pocket and plenty of room. Wear it buttoned or open over a top.',
    href: P('linen-essentials-100-linen-oversized-shirt-top-baju-wanita-kemeja-oversized-wanita-seoul-collection-1733884205879952584-1736567179497669832'),
  },
  {
    slug: 'beijing', place: 'Beijing', name: 'Sleeveless Top', line: 'City', price: 449000, was: 499000, colourName: 'orchid',
    blurb: 'A clean crew neck on a straight, boxy body. The piece you reach for when it is properly hot.',
    href: P('linen-essentials-100-linen-sleeveless-top-baju-wanita-sleeveless-wanita-beijing-collection-1733884383955158216-1738677384446313672'),
  },
  {
    slug: 'sydney', place: 'Sydney', name: 'Boxy Shirt', line: 'City', price: 549000, was: 569000, colourName: 'indigo',
    blurb: 'Wide sleeves that stop at the elbow, on a short, square body.',
    href: P('linen-essentials-100-linen-boxy-shirt-baju-wanita-sydney-collection-1735509239060268232-1735509291280401608'),
  },
  {
    slug: 'monaco', place: 'Monaco', name: 'Men Shirt', line: 'City', price: 599000, was: 665000, colourName: 'olive',
    blurb: "A long-sleeved men's shirt with a point collar and a fine tonal stripe.",
    href: P('linen-esentials-100-linen-shirt-baju-pria-shirt-pria-monaco-collection-1733884458095445192-1738394329316099272'),
  },
  {
    slug: 'venice', place: 'Venice', name: 'Dress', line: 'City', price: 649000, was: 699000, colourName: 'blue pinstripe',
    blurb: 'A sleeveless wrap dress with a shawl neckline, falling to mid-calf.',
    href: P('linen-essentials-100-linen-dress-dress-wanita-venice-collection-1735509319360414920-1735509336386274504'),
  },
  {
    slug: 'mysore', place: 'Mysore', name: 'Hybrid Yoga Pants', line: 'Yoga', price: 669000, was: 679000, colourName: 'berry',
    blurb: 'Relaxed and tapered, with a curved split at the ankle. For practice, and for the street after.',
    href: P('linen-essentials-100-linen-hybrid-yoga-pants-mysore-collection-1734419861133558984-1737152721692034248'),
  },
  {
    slug: 'ubud', place: 'Ubud', name: 'Hybrid Yoga Top', line: 'Yoga', price: 599000, was: 665000, colourName: 'plum',
    blurb: 'Long sleeves and a tie at the waist. From the mat to lunch without changing.',
    href: P('linen-essentials-100-linen-hybrid-yoga-top-long-sleeves-ubud-collection-1737258563652519112-1737258607665448136'),
  },
  {
    slug: 'maui', place: 'Maui', name: 'Yoga Top', line: 'Yoga', price: 532000, colourName: 'magenta',
    blurb: 'A halter tank with a built-in bra and a small keyhole at the neck.',
    href: P('linen-essentials-100-linen-tanktop-bra-atasan-olahraga-built-in-bra-maui-yoga-top-collection-1739055501934363848-1739055549697787080'),
  },
]

// ---- colour arithmetic (sRGB) -------------------------------------------------
type RGB = [number, number, number]
const INK: RGB = [26, 20, 20]
const PAPER: RGB = [251, 250, 247]
const rgb = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const hex = (c: RGB) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const lum = (c: RGB) => {
  const f = (v: number) => {
    v /= 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
}
const contrast = (a: RGB, b: RGB) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

/** Shift the garment colour toward black (or white for very dark pieces) until text on it passes AA. */
function groundFor(colour: string): { ground: string; on: string } {
  const c = rgb(colour)
  const dark = lum(c) < 0.05
  const toward: RGB = dark ? [236, 233, 228] : [12, 8, 8]
  let t = dark ? 0.55 : 0.4
  let g = mix(c, toward, t)
  while (Math.max(contrast(g, INK), contrast(g, PAPER)) < 5 && t < 0.85) {
    t += 0.03
    g = mix(c, toward, t)
  }
  return { ground: hex(g), on: contrast(g, INK) > contrast(g, PAPER) ? hex(INK) : hex(PAPER) }
}

type Entry = { type: string; w: number; h: number; colour: string; anchors: Record<string, { y: number; l?: number; r?: number }>; keys: Keys; fit?: boolean }
const m = manifest as unknown as Record<string, Entry>

export const pieces: Piece[] = catalogue.map((c) => {
  const e = m[c.slug]
  const a = e.anchors.shoulders ?? e.anchors.waist
  return {
    ...c,
    kind: e.type as Kind,
    colour: e.colour,
    ...groundFor(e.colour),
    w: e.w,
    h: e.h,
    anchor: { y: a.y, l: a.l ?? 0.2, r: a.r ?? 0.8 },
    keys: e.keys,
    fitSrc: `garments/${c.slug}${e.fit ? '-fit' : ''}.webp`,
  }
})

export const bySlug = (slug: string) => pieces.find((p) => p.slug === slug) ?? pieces[0]

export const rupiah = (n: number) => `Rp${n.toLocaleString('id-ID')}`

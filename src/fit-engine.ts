// Auto-fit: turns a pose (and, when available, the person's silhouette widths) into control points
// for a garment, then warps the garment through them with a thin-plate spline drawn as a triangle mesh.
// Sleeves follow the arms, trouser legs follow the stance, widths follow the body.

export type V = { x: number; y: number }
export type Pose = Record<number, { x: number; y: number; v: number }>
type KP = [number, number]
export interface Keys {
  sl?: KP
  sr?: KP
  hl?: KP
  hr?: KP
  cl?: KP
  cr?: KP
  wl?: KP
  wr?: KP
  ll?: KP
  lr?: KP
  lw?: number
  chest?: boolean
  /** top of the collar at the centre line */
  ct?: KP
  /** a halter's neck strap, outer edges at the top */
  nl?: KP
  nr?: KP
  /** a halter's sides at the bust and at the midriff */
  bl?: KP
  br?: KP
  ml?: KP
  mr?: KP
}
export interface Garment {
  kind: 'top' | 'bottom' | 'dress'
  keys: Keys
}
/** Body widths measured from the segmentation mask, in canvas pixels. */
export interface Widths {
  shoulder?: number
  hip?: number
}

const add = (a: V, b: V): V => ({ x: a.x + b.x, y: a.y + b.y })
const sub = (a: V, b: V): V => ({ x: a.x - b.x, y: a.y - b.y })
const mul = (a: V, k: number): V => ({ x: a.x * k, y: a.y * k })
const mid = (a: V, b: V): V => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const len = (a: V) => Math.hypot(a.x, a.y)
const dot = (a: V, b: V) => a.x * b.x + a.y * b.y
const norm = (a: V): V => {
  const l = len(a) || 1
  return { x: a.x / l, y: a.y / l }
}
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** The point at arc length `d` along a polyline, extending its last segment if needed. */
function along(pts: V[], d: number): V {
  for (let i = 0; i < pts.length - 1; i++) {
    const seg = sub(pts[i + 1], pts[i])
    const l = len(seg)
    if (d <= l || i === pts.length - 2) return add(pts[i], mul(norm(seg), d))
    d -= l
  }
  return pts[pts.length - 1]
}

/**
 * Control points mapping garment pixels (src) to canvas pixels (dst).
 * P(i) gives landmark i in canvas pixels (already mirrored for the camera); seen(ids) says whether
 * those landmarks are visible. Garment left (the wearer's right) pairs with landmarks 12/14/16/24/26/28.
 */
export function controlPoints(
  g: Garment,
  W: number,
  H: number,
  P: (i: number) => V,
  seen: (ids: number[]) => boolean,
  widths: Widths,
  fitMul: number,
): { src: V[]; dst: V[] } | null {
  const k = g.keys
  const G = (p: KP): V => ({ x: p[0] * W, y: p[1] * H })
  const src: V[] = []
  const dst: V[] = []
  const pin = (s: V, d: V) => {
    src.push(s)
    dst.push(d)
  }

  if (g.kind === 'bottom' && k.wl && k.wr && k.ll && k.lr) {
    const hA = P(24)
    const hB = P(23)
    const hspan = len(sub(hB, hA))
    if (hspan < 6) return null
    const across = norm(sub(hB, hA))
    const hipMid = mid(hA, hB)
    const legs = seen([27, 28])
    const ankleMid = legs ? mid(P(28), P(27)) : null
    const down = ankleMid ? norm(sub(ankleMid, hipMid)) : { x: -across.y, y: across.x }
    const hipW = clamp(widths.hip ?? hspan * 1.95, hspan * 1.5, hspan * 2.5)
    const widthT = hipW * 0.9 * fitMul
    const gA = G(k.wl)
    const gB = G(k.wr)
    const s = widthT / len(sub(gB, gA))
    const gC = mid(gA, gB)
    const c = sub(hipMid, mul(down, hspan * 0.45)) // waistband sits above the hip joints
    const T = (p: V) => add(c, add(mul(across, (p.x - gC.x) * s), mul(down, (p.y - gC.y) * s)))
    pin(gA, T(gA))
    pin(gB, T(gB))
    const lA = G(k.ll)
    const lB = G(k.lr)
    if (ankleMid) {
      const legLen = len(sub(ankleMid, c))
      pin(lA, add(P(28), mul(down, legLen * 0.04)))
      pin(lB, add(P(27), mul(down, legLen * 0.04)))
      if (seen([25, 26])) {
        // knees: part way down each leg of the garment
        const topA = { x: (gA.x + gC.x) / 2, y: gA.y }
        const topB = { x: (gB.x + gC.x) / 2, y: gB.y }
        const kneeA = add(topA, mul(sub(lA, topA), 0.52))
        const kneeB = add(topB, mul(sub(lB, topB), 0.52))
        pin(kneeA, P(26))
        pin(kneeB, P(25))
      }
    } else {
      pin(lA, T(lA))
      pin(lB, T(lB))
    }
    return { src, dst }
  }

  if (!k.sl || !k.sr || !k.hl || !k.hr) return null
  if (k.chest && k.nl && k.nr) return halter(k, G, P, seen, widths, fitMul)
  const sA = P(12)
  const sB = P(11)
  const span = len(sub(sB, sA))
  if (span < 6) return null
  const across = norm(sub(sB, sA))
  const shMid = mid(sA, sB)
  const down = seen([23, 24]) ? norm(sub(mid(P(24), P(23)), shMid)) : { x: -across.y, y: across.x }
  const shoulderW = clamp(widths.shoulder ?? span * 1.3, span * 1.12, span * 1.7)

  const gA = G(k.sl)
  const gB = G(k.sr)
  const gC = mid(gA, gB)
  // cloth sits a little outside the skin: a few percent of ease over the measured silhouette
  const widthT = (k.chest ? shoulderW * 0.74 : shoulderW * 1.08) * fitMul
  const s = widthT / len(sub(gB, gA))
  // shoulder seams sit on top of the shoulder, a little above the joints; a halter across the bust
  const c = k.chest ? add(shMid, mul(down, span * 0.48)) : sub(shMid, mul(down, span * 0.11))
  const T = (p: V) => add(c, add(mul(across, (p.x - gC.x) * s), mul(down, (p.y - gC.y) * s)))

  const pA = T(gA)
  const pB = T(gB)
  pin(gA, pA)
  pin(gB, pB)
  pin(G(k.hl), T(G(k.hl)))
  pin(G(k.hr), T(G(k.hr)))

  // sleeves follow the arms, keeping their own length
  const sleeve = (cuff: KP | undefined, shoulderG: V, shoulderT: V, elbow: number, wrist: number) => {
    if (!cuff) return
    const cg = G(cuff)
    if (!seen([elbow, wrist])) {
      pin(cg, T(cg))
      return
    }
    const L = len(sub(cg, shoulderG)) * s
    const arm = [shoulderT, P(elbow), P(wrist)]
    pin(cg, along(arm, L))
    const toElbow = len(sub(arm[1], arm[0]))
    if (L > toElbow * 1.15) {
      const f = toElbow / L
      pin(add(shoulderG, mul(sub(cg, shoulderG), f)), arm[1])
    }
  }
  sleeve(k.cl, gA, pA, 14, 16)
  sleeve(k.cr, gB, pB, 13, 15)
  return { src, dst }
}

/**
 * A halter sports bra: the strap circles the base of the neck, the underarm corners sit on the sides of
 * the torso at armpit height, and the hem stops at the lower ribs. Pinned separately so its length
 * follows the torso instead of its width.
 */
function halter(
  k: Keys,
  G: (p: KP) => V,
  P: (i: number) => V,
  seen: (ids: number[]) => boolean,
  widths: Widths,
  fitMul: number,
): { src: V[]; dst: V[] } | null {
  const sA = P(12)
  const sB = P(11)
  const span = len(sub(sB, sA))
  if (span < 6) return null
  const across = norm(sub(sB, sA))
  const shMid = mid(sA, sB)
  const hips = seen([23, 24])
  const hipMid = hips ? mid(P(24), P(23)) : null
  const down = hipMid ? norm(sub(hipMid, shMid)) : { x: -across.y, y: across.x }
  const torso = hipMid ? len(sub(hipMid, shMid)) : span * 1.25
  const shoulderW = clamp(widths.shoulder ?? span * 1.3, span * 1.12, span * 1.7)
  const at = (along: number, side: number) => add(shMid, add(mul(down, along), mul(across, side)))

  // the torso at the armpits is a little narrower than the shoulders' silhouette
  const armHalf = shoulderW * 0.34 * fitMul
  const gA = G(k.sl!)
  const gB = G(k.sr!)
  const hA = G(k.hl!)
  const hB = G(k.hr!)
  const hemHalf = armHalf * 0.92
  const nA = G(k.nl!)
  const nB = G(k.nr!)
  const strapHalf = clamp(span * 0.2, span * 0.15, armHalf * 0.6) * fitMul

  const src: V[] = [nA, nB, gA, gB, hA, hB]
  const dst: V[] = [
    at(-span * 0.16, -strapHalf),
    at(-span * 0.16, strapHalf),
    at(torso * 0.2, -armHalf),
    at(torso * 0.2, armHalf),
    at(torso * 0.66, -hemHalf),
    at(torso * 0.66, hemHalf),
  ]
  // The cut-out bulges at the bust like a mannequin; a body is nearly straight-sided from the armpit
  // down, so the bust and midriff sides are pinned onto the torso too, tapering to the hem.
  const side = (l: KP | undefined, r: KP | undefined, along: number, half: number) => {
    if (!l || !r) return
    src.push(G(l), G(r))
    dst.push(at(along, -half), at(along, half))
  }
  side(k.bl, k.br, torso * 0.32, armHalf * 1.03)
  side(k.ml, k.mr, torso * 0.5, (armHalf + hemHalf) / 2)
  return { src, dst }
}

// ---- thin-plate spline -------------------------------------------------------------

function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length
  const M = A.map((row, i) => [...row, b[i]])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    if (Math.abs(M[p][c]) < 1e-12) return null
    ;[M[c], M[p]] = [M[p], M[c]]
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const f = M[r][c] / M[c][c]
      for (let j = c; j <= n; j++) M[r][j] -= f * M[c][j]
    }
  }
  return M.map((row, i) => row[n] / row[i])
}

/** Builds a smooth map through the control points (src in garment pixels, dst in canvas pixels). */
export function thinPlate(src: V[], dst: V[], scale: number): ((p: V) => V) | null {
  const n = src.length
  const S = src.map((p) => ({ x: p.x / scale, y: p.y / scale }))
  const U = (r2: number) => (r2 < 1e-12 ? 0 : r2 * Math.log(r2))
  const size = n + 3
  const L: number[][] = Array.from({ length: size }, () => new Array(size).fill(0))
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const dx = S[i].x - S[j].x
      const dy = S[i].y - S[j].y
      L[i][j] = U(dx * dx + dy * dy) + (i === j ? 0.02 : 0) // a little smoothing
    }
    L[i][n] = L[n][i] = 1
    L[i][n + 1] = L[n + 1][i] = S[i].x
    L[i][n + 2] = L[n + 2][i] = S[i].y
  }
  const bx = [...dst.map((d) => d.x), 0, 0, 0]
  const by = [...dst.map((d) => d.y), 0, 0, 0]
  const wx = solve(L, bx)
  const wy = solve(L, by)
  if (!wx || !wy) return null
  return (p: V) => {
    const q = { x: p.x / scale, y: p.y / scale }
    let x = wx[n] + wx[n + 1] * q.x + wx[n + 2] * q.y
    let y = wy[n] + wy[n + 1] * q.x + wy[n + 2] * q.y
    for (let i = 0; i < n; i++) {
      const dx = q.x - S[i].x
      const dy = q.y - S[i].y
      const u = U(dx * dx + dy * dy)
      x += wx[i] * u
      y += wy[i] * u
    }
    return { x, y }
  }
}

// ---- mesh drawing ------------------------------------------------------------------

const COLS = 14
const ROWS = 18
const occupancy = new WeakMap<HTMLImageElement, Uint8Array>()

/** Which mesh cells contain any garment, so empty cells are skipped. */
function cellsOf(img: HTMLImageElement) {
  let occ = occupancy.get(img)
  if (occ) return occ
  const c = document.createElement('canvas')
  c.width = COLS * 4
  c.height = ROWS * 4
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.drawImage(img, 0, 0, c.width, c.height)
  const d = x.getImageData(0, 0, c.width, c.height).data
  occ = new Uint8Array(COLS * ROWS)
  for (let py = 0; py < c.height; py++) {
    for (let px = 0; px < c.width; px++) {
      if (d[(py * c.width + px) * 4 + 3] > 8) occ[Math.floor(py / 4) * COLS + Math.floor(px / 4)] = 1
    }
  }
  occupancy.set(img, occ)
  return occ
}

function tri(ctx: CanvasRenderingContext2D, img: HTMLImageElement, s: V[], d: V[]) {
  const [s0, s1, s2] = s
  const den = s0.x * (s1.y - s2.y) + s1.x * (s2.y - s0.y) + s2.x * (s0.y - s1.y)
  if (Math.abs(den) < 1e-6) return
  const solveRow = (k: 'x' | 'y') => [
    (d[0][k] * (s1.y - s2.y) + d[1][k] * (s2.y - s0.y) + d[2][k] * (s0.y - s1.y)) / den,
    (d[0][k] * (s2.x - s1.x) + d[1][k] * (s0.x - s2.x) + d[2][k] * (s1.x - s0.x)) / den,
    (d[0][k] * (s1.x * s2.y - s2.x * s1.y) + d[1][k] * (s2.x * s0.y - s0.x * s2.y) + d[2][k] * (s0.x * s1.y - s1.x * s0.y)) / den,
  ]
  const [a, c, e] = solveRow('x')
  const [b, dd, f] = solveRow('y')
  // grow the clip triangle by a pixel so neighbouring triangles overlap and no seams show
  const cx = (d[0].x + d[1].x + d[2].x) / 3
  const cy = (d[0].y + d[1].y + d[2].y) / 3
  ctx.save()
  ctx.beginPath()
  for (let i = 0; i < 3; i++) {
    const vx = d[i].x - cx
    const vy = d[i].y - cy
    const l = Math.hypot(vx, vy) || 1
    const px = d[i].x + (vx / l) * 1.2
    const py = d[i].y + (vy / l) * 1.2
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)
  }
  ctx.closePath()
  ctx.clip()
  ctx.setTransform(a, b, c, dd, e, f)
  ctx.drawImage(img, 0, 0)
  ctx.restore()
}

/** Draws the garment through the map onto ctx (whose transform should be the identity). */
export function drawWarped(ctx: CanvasRenderingContext2D, img: HTMLImageElement, map: (p: V) => V) {
  const W = img.naturalWidth
  const H = img.naturalHeight
  const occ = cellsOf(img)
  const grid: V[] = []
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) grid.push(map({ x: (i / COLS) * W, y: (j / ROWS) * H }))
  const at = (i: number, j: number) => ({ x: (i / COLS) * W, y: (j / ROWS) * H })
  for (let j = 0; j < ROWS; j++) {
    for (let i = 0; i < COLS; i++) {
      if (!occ[j * COLS + i]) continue
      const d00 = grid[j * (COLS + 1) + i]
      const d10 = grid[j * (COLS + 1) + i + 1]
      const d01 = grid[(j + 1) * (COLS + 1) + i]
      const d11 = grid[(j + 1) * (COLS + 1) + i + 1]
      tri(ctx, img, [at(i, j), at(i + 1, j), at(i + 1, j + 1)], [d00, d10, d11])
      tri(ctx, img, [at(i, j), at(i + 1, j + 1), at(i, j + 1)], [d00, d11, d01])
    }
  }
}

// ---- measuring the silhouette ---------------------------------------------------------

/**
 * Width of the person's silhouette on one row of the mask, as a fraction of the mask width,
 * taken from the run of person pixels that contains (xN, yN).
 */
export function rowWidth(mask: Float32Array, mw: number, mh: number, xN: number, yN: number): number | null {
  const y = Math.round(clamp(yN, 0, 1) * (mh - 1))
  const x0 = Math.round(clamp(xN, 0, 1) * (mw - 1))
  const on = (x: number) => mask[y * mw + x] > 0.5
  if (!on(x0)) return null
  let l = x0
  let r = x0
  while (l > 0 && on(l - 1)) l--
  while (r < mw - 1 && on(r + 1)) r++
  return (r - l + 1) / mw
}

// ---- layering ------------------------------------------------------------------------

/**
 * The part of the picture that stays in front of a top: the head, and the neck down to a collar line
 * that dips to the neck base at the centre front and rises toward the sides of the neck, so a collar
 * wraps around the neck instead of covering it. Returns null when the head is not in view.
 * collarTop is the garment's collar top in canvas pixels (already warped), or null.
 */
export function frontRegion(
  P: (i: number) => V,
  seen: (ids: number[]) => boolean,
  neckHalf: number | undefined,
  collarTop: V | null,
): Path2D | null {
  if (!seen([0, 11, 12])) return null
  const sA = P(12)
  const sB = P(11)
  const span = len(sub(sB, sA))
  const across = norm(sub(sB, sA))
  const shMid = mid(sA, sB)
  const N = P(0)
  let down: V = { x: -across.y, y: across.x }
  if (dot(sub(shMid, N), down) < 0) down = mul(down, -1)
  const drop = dot(sub(shMid, N), down) // nose to shoulder line
  if (drop < span * 0.2) return null
  // the neck base sits a little above the shoulder joints, under the chin
  const base = sub(shMid, mul(down, drop * 0.16))
  const nb = add(base, mul(across, dot(sub(N, base), across) * 0.6))
  const nh = clamp(neckHalf ?? span * 0.17, span * 0.12, span * 0.22)
  const chin = drop * 0.55
  const collar = collarTop ? dot(sub(nb, collarTop), down) : 0
  const side = clamp(collar * 0.75, drop * 0.04, chin * 0.8)
  const at = (t: number, up: number) => sub(add(nb, mul(across, t * nh)), mul(down, up))
  const far = 4000
  const L = at(-1.7, chin)
  const R = at(1.7, chin)
  const pts: V[] = [
    sub(add(L, mul(across, -far)), mul(down, far)),
    sub(add(R, mul(across, far)), mul(down, far)),
    add(R, mul(across, far)),
    R,
  ]
  for (let i = 17; i >= -17; i--) {
    const t = i / 10
    pts.push(at(t, side * Math.min(1, Math.abs(t) ** 1.15)))
  }
  pts.push(L, add(L, mul(across, -far)))
  const path = new Path2D()
  pts.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)))
  path.closePath()
  return path
}

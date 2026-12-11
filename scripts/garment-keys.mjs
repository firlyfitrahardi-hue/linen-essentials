// Finds the points the fitting room pins to a body, from the outline of each garment cut-out:
// shoulder corners, hem corners and sleeve cuffs for tops and dresses; waistband corners and leg
// hems for trousers. Coordinates are fractions of the cut-out's width and height.
import sharp from 'sharp'

export const SLEEVES = {
  london: 'long', berlin: 'long', seoul: 'long', monaco: 'long', ubud: 'long',
  sydney: 'elbow', beijing: 'none', venice: 'none', maui: 'halter',
}

export async function garmentKeys(file, kind, slug) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width: W, height: H } = info
  const on = (x, y) => data[(y * W + x) * 4 + 3] > 140
  const topY = new Array(W).fill(-1)
  const botY = new Array(W).fill(-1)
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) if (on(x, y)) { topY[x] = y; break }
    for (let y = H - 1; y >= 0; y--) if (on(x, y)) { botY[x] = y; break }
  }
  const runAt = (y, cx) => {
    let x = Math.round(cx)
    if (!on(x, y)) {
      // nearest opaque pixel on the row
      let d = 1
      while (d < W && !(x - d >= 0 && on(x - d, y)) && !(x + d < W && on(x + d, y))) d++
      x = x - d >= 0 && on(x - d, y) ? x - d : x + d
    }
    let l = x
    let r = x
    while (l > 0 && on(l - 1, y)) l--
    while (r < W - 1 && on(r + 1, y)) r++
    return { l, r }
  }
  const segments = (y) => {
    const out = []
    let start = -1
    for (let x = 0; x <= W; x++) {
      const v = x < W && on(x, y)
      if (v && start < 0) start = x
      if (!v && start >= 0) { out.push({ l: start, r: x - 1 }); start = -1 }
    }
    return out.filter((s) => s.r - s.l > W * 0.03)
  }
  const n = (x, y) => [+(x / W).toFixed(4), +(y / H).toFixed(4)]
  const cx = W / 2

  if (kind === 'bottom') {
    const wy = Math.round(H * 0.025)
    const w = runAt(wy, cx)
    // read the legs a little above the hem, where split or curved hems do not break them up
    const hy = Math.round(H * 0.88)
    let segs = segments(hy)
    if (segs.length < 2) {
      const s = segs[0] ?? { l: W * 0.1, r: W * 0.9 }
      segs = [{ l: s.l, r: cx - W * 0.02 }, { l: cx + W * 0.02, r: s.r }]
    }
    const [a, b] = [segs[0], segs[segs.length - 1]]
    return {
      wl: n(w.l, wy), wr: n(w.r, wy),
      ll: n((a.l + a.r) / 2, H - 1), lr: n((b.l + b.r) / 2, H - 1),
      lw: +(((a.r - a.l + b.r - b.l) / 4) / W).toFixed(4),
    }
  }

  // how high the collar stands: the topmost garment pixel near the centre line
  const collarTop = () => {
    let y = H
    for (let x = Math.round(cx - W * 0.06); x <= cx + W * 0.06; x++) if (topY[x] >= 0) y = Math.min(y, topY[x])
    return y
  }
  const sleeve = SLEEVES[slug] ?? 'none'
  if (sleeve === 'halter') {
    // a halter hangs from the neck: pin it across the bust instead of at the shoulders
    const by = Math.round(H * 0.4) // where the armhole curve meets the side seam
    const sg = segments(by)
    const b = { l: Math.min(...sg.map((v) => v.l)), r: Math.max(...sg.map((v) => v.r)) }
    const hy = H - 1
    const h = runAt(hy - Math.round(H * 0.03), cx)
    // the neck strap: its outer edges just under the top
    const ty = collarTop()
    const strap = runAt(ty + Math.round(H * 0.015), cx)
    return {
      chest: true,
      sl: n(b.l, by),
      sr: n(b.r, by),
      hl: n(h.l, hy),
      hr: n(h.r, hy),
      ct: n(cx, ty),
      nl: n(strap.l, ty),
      nr: n(strap.r, ty),
    }
  }
  // shoulder corner: walking out from the neck, the first place the top edge turns steeply down
  const k = Math.max(4, Math.round(W * 0.035))
  const corner = (dir) => {
    for (let x = Math.round(cx + dir * W * 0.17); x > k && x < W - k; x += dir) {
      const a = topY[x]
      const b = topY[x + dir * k]
      if (a < 0) continue
      if (b < 0 || (b - a) / k > 1.6) return x
    }
    return Math.round(cx + dir * W * 0.4)
  }
  let xl = corner(-1)
  let xr = corner(1)
  // keep it symmetric: the cut-outs are front views
  const half = (xr - xl) / 2
  xl = cx - half
  xr = cx + half
  const sy = Math.round((topY[Math.round(xl)] + topY[Math.round(xr)]) / 2)

  // hem: the bottom of the body between the shoulders
  const inner = []
  for (let x = Math.round(xl + half * 0.2); x <= xr - half * 0.2; x++) if (botY[x] > 0) inner.push(botY[x])
  inner.sort((p, q) => p - q)
  const hy = inner[Math.floor(inner.length / 2)] ?? H - 1
  const hr0 = runAt(Math.max(0, hy - Math.round(H * 0.02)), cx)
  const hl = Math.max(hr0.l, xl - half * 0.25)
  const hr = Math.min(hr0.r, xr + half * 0.25)

  const keys = { sl: n(xl, sy), sr: n(xr, sy), hl: n(hl, hy), hr: n(hr, hy), ct: n(cx, collarTop()) }

  if (sleeve === 'long' || sleeve === 'elbow') {
    const cuff = (dir) => {
      const cols = []
      for (let x = 0; x < W; x++) if ((dir < 0 ? x < xl : x > xr) && botY[x] > 0) cols.push(x)
      const maxY = Math.max(...cols.map((x) => botY[x]))
      const deep = cols.filter((x) => botY[x] >= maxY - H * 0.012)
      const x = deep.reduce((s, v) => s + v, 0) / deep.length
      return n(x, maxY)
    }
    keys.cl = cuff(-1)
    keys.cr = cuff(1)
  }
  return keys
}

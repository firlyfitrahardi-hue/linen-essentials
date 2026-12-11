// The jemuran: a verlet rope across the hero with garments pegged to it.
// Pointer movement and scroll speed act as wind. Garments are real buttons, so the line is
// keyboard and screen-reader usable; the rope itself is decoration drawn on a canvas.
import { asset, bySlug, rupiah, type Piece } from './data'

interface Pt {
  x: number
  y: number
  px: number
  py: number
  load: number
}

interface Hang {
  piece: Piece
  el: HTMLButtonElement
  img: HTMLImageElement
  pegs: [HTMLElement, HTMLElement]
  /** Peg positions as fractional rope indices. */
  uL: number
  uR: number
  w: number
  h: number
  pivotX: number
  pivotY: number
  a: number // swing, degrees
  av: number
  b: number // billow toward the viewer, degrees
  bv: number
  phase: number
}

const SEGMENTS = 56
const DESKTOP = ['seoul', 'beijing', 'berlin', 'maui', 'tokyo', 'venice']
const TABLET = ['seoul', 'beijing', 'berlin', 'maui', 'tokyo']
const MOBILE = ['berlin', 'tokyo', 'beijing']

export function mountLine(opts: {
  root: HTMLElement
  canvas: HTMLCanvasElement
  layer: HTMLElement
  onPick: (piece: Piece, img: HTMLImageElement) => void
}) {
  const { root, canvas, layer, onPick } = opts
  const ctx = canvas.getContext('2d')!
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')

  let W = 0
  let H = 0
  let pts: Pt[] = []
  let rest = 0
  let hangs: Hang[] = []
  let set: string[] = []
  let running = false
  let visible = true
  let raf = 0
  let last = 0
  let acc = 0
  let t = 0
  let gust = 0
  let lastScroll = scrollY
  const pointer = { x: -9999, y: -9999, vx: 0, vy: 0, inside: false }

  // ---- geometry ---------------------------------------------------------------
  function layout() {
    const r = root.getBoundingClientRect()
    W = r.width
    H = r.height
    const dpr = Math.min(devicePixelRatio || 1, 2)
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    canvas.style.width = `${W}px`
    canvas.style.height = `${H}px`
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const mobile = W < 640
    const wide = W >= 1000
    const want = mobile ? MOBILE : wide ? DESKTOP : TABLET
    if (want.join() !== set.join()) build(want)

    const lineY = Math.max(H * (mobile ? 0.15 : 0.17), 100)
    const x0 = -W * 0.03
    const x1 = W * 1.03
    const y0 = lineY - H * 0.012
    const y1 = lineY + H * 0.006
    pts = []
    for (let i = 0; i <= SEGMENTS; i++) {
      const f = i / SEGMENTS
      const x = x0 + (x1 - x0) * f
      const y = y0 + (y1 - y0) * f
      pts.push({ x, y, px: x, py: y, load: 0 })
    }
    rest = (Math.hypot(x1 - x0, y1 - y0) / SEGMENTS) * 1.006

    // The line spans the full width. Pieces above the headline stop short of it; on wide screens the
    // long pieces hang on the right, clear of the text, and can fall almost to the floor.
    const copy = root.querySelector<HTMLElement>('.hero-copy')
    const copyTop = copy ? copy.getBoundingClientRect().top - r.top : H * 0.6
    const copyRight = copy && wide ? copy.getBoundingClientRect().right - r.left : W
    const regionL = mobile ? -W * 0.04 : W * 0.03
    const regionR = mobile ? W * 1.04 : W * 0.97
    const sag = H * 0.1
    const gap = W * (mobile ? 0.03 : 0.012)
    const sizes = (base: number) => {
      let x = regionL
      return hangs.map((hg) => {
        const p = hg.piece
        const h0 = p.kind === 'top' ? base : base * 1.45
        // first pass position estimate decides which limit applies
        const clearOfCopy = x > copyRight + gap
        const floor = (clearOfCopy ? H * 0.93 : copyTop - 20) - lineY - sag
        const fit = Math.min(1, floor / (h0 * (1 - p.anchor.y)))
        const h = Math.max(40, h0 * fit)
        const w = h * (p.w / p.h)
        x += w + gap
        return { w, h }
      })
    }
    let topH = Math.min(mobile ? 250 : 440, (copyTop - lineY) * 1.1)
    for (let k = 0; k < 6; k++) {
      const total = sizes(topH).reduce((s, z) => s + z.w, 0) + gap * (hangs.length - 1)
      if (total <= regionR - regionL) break
      topH *= (regionR - regionL) / total
    }
    const dims = sizes(topH)
    const used = dims.reduce((s, z) => s + z.w, 0) + gap * (hangs.length - 1)

    const place = (hg: Hang, w: number, h: number, centre: number) => {
      hg.w = w
      hg.h = h
      hg.pivotX = w * ((hg.piece.anchor.l + hg.piece.anchor.r) / 2)
      hg.pivotY = h * hg.piece.anchor.y
      hg.el.style.width = `${w}px`
      hg.el.style.height = `${h}px`
      hg.el.style.transformOrigin = `${hg.pivotX}px ${hg.pivotY}px`
      hg.el.style.setProperty('--tw', `${Math.max(mobile ? 52 : 66, Math.min(112, w * 0.5))}px`)
      hg.img.style.transformOrigin = `50% ${hg.pivotY}px`
      const left = centre - hg.pivotX
      hg.uL = ((left + w * hg.piece.anchor.l - x0) / (x1 - x0)) * SEGMENTS
      hg.uR = ((left + w * hg.piece.anchor.r - x0) / (x1 - x0)) * SEGMENTS
    }

    let x = regionL + (regionR - regionL - used) / 2
    hangs.forEach((hg, i) => {
      const { w, h } = dims[i]
      place(hg, w, h, x + w * ((hg.piece.anchor.l + hg.piece.anchor.r) / 2))
      const pegH = Math.max(28, Math.min(52, topH * 0.14))
      for (const peg of hg.pegs) {
        peg.style.height = `${pegH}px`
        peg.style.width = `${pegH * 0.3}px`
      }
      // weight on the rope where it is pegged
      const weight = (w * h) / 90000
      for (const u of [hg.uL, hg.uR]) pts[Math.round(u)].load += 0.05 * weight
      x += w + gap
    })

    // settle into the rest shape before anyone sees it
    for (let i = 0; i < 300; i++) step(true)

    // Now the real sag is known: shorten any piece that would reach the headline.
    for (const hg of hangs) {
      const u = (hg.uL + hg.uR) / 2
      const p = at(u)
      const clear = wide && p.x - hg.pivotX > copyRight + gap
      const room = (clear ? H * 0.94 : copyTop - 18) - p.y
      const below = hg.h * (1 - hg.piece.anchor.y)
      if (below > room) {
        const k = Math.max(0.35, room / below)
        place(hg, hg.w * k, hg.h * k, p.x)
      }
    }
    render()
  }

  function build(slugs: string[]) {
    layer.replaceChildren()
    set = slugs
    hangs = slugs.map((slug, i) => {
      const piece = bySlug(slug)
      const el = document.createElement('button')
      el.type = 'button'
      el.className = 'hang'
      el.setAttribute('aria-label', `${piece.place} ${piece.name}, ${rupiah(piece.price)}. See details`)
      const img = document.createElement('img')
      img.src = asset(`garments/${slug}-line.webp`)
      img.alt = ''
      img.decoding = 'async'
      img.draggable = false
      const tag = document.createElement('span')
      tag.className = 'tag'
      tag.setAttribute('aria-hidden', 'true')
      tag.innerHTML = `<span class="tag-card"><span class="tag-face tag-front"><i style="background:${piece.colour}"></i>${piece.place}</span><span class="tag-face tag-back">${piece.name}<b>${rupiah(piece.price)}</b></span></span>`
      tag.style.left = `calc(${piece.anchor.r * 100}% - var(--tw) * 0.75)`
      tag.style.top = `calc(${piece.anchor.y * 100}% + 18px)`
      el.append(img, tag)
      el.addEventListener('click', () => onPick(piece, img))
      el.addEventListener('pointerenter', () => {
        const hg = hangs.find((x) => x.el === el)
        if (hg) hg.av += pointer.vx * 0.04
      })
      const pegs = [0, 1].map(() => {
        const peg = document.createElement('img')
        peg.src = asset('img/peg.webp')
        peg.alt = ''
        peg.className = 'peg'
        peg.setAttribute('aria-hidden', 'true')
        return peg
      }) as unknown as [HTMLElement, HTMLElement]
      layer.append(el, ...pegs)
      return { piece, el, img, pegs, uL: 0, uR: 0, w: 0, h: 0, pivotX: 0, pivotY: 0, a: 0, av: 0, b: 0, bv: 0, phase: i * 1.7 }
    })
  }

  // ---- physics ----------------------------------------------------------------
  const at = (u: number) => {
    const i = Math.max(0, Math.min(SEGMENTS - 1, Math.floor(u)))
    const f = u - i
    const p = pts[i]
    const q = pts[i + 1]
    return { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, vy: (p.y - p.py) * (1 - f) + (q.y - q.py) * f }
  }

  function step(settling = false) {
    const g = 0.32
    for (let i = 1; i < SEGMENTS; i++) {
      const p = pts[i]
      const vx = (p.x - p.px) * 0.982
      const vy = (p.y - p.py) * 0.982
      p.px = p.x
      p.py = p.y
      p.x += vx
      p.y += vy + g + p.load
    }
    if (!settling && pointer.inside) {
      for (let i = 1; i < SEGMENTS; i++) {
        const p = pts[i]
        const d = Math.hypot(p.x - pointer.x, p.y - pointer.y)
        if (d < 150) {
          const f = (1 - d / 150) ** 2
          p.px -= pointer.vx * 0.06 * f
          p.py -= pointer.vy * 0.12 * f
        }
      }
    }
    for (let k = 0; k < 24; k++) {
      for (let i = 0; i < SEGMENTS; i++) {
        const a = pts[i]
        const b = pts[i + 1]
        const dx = b.x - a.x
        const dy = b.y - a.y
        const d = Math.hypot(dx, dy) || 1
        const diff = (d - rest) / d
        const aFixed = i === 0
        const bFixed = i + 1 === SEGMENTS
        const sa = aFixed ? 0 : bFixed ? 1 : 0.5
        const sb = bFixed ? 0 : aFixed ? 1 : 0.5
        a.x += dx * diff * sa
        a.y += dy * diff * sa
        b.x -= dx * diff * sb
        b.y -= dy * diff * sb
      }
    }
    if (settling) return

    t += 1 / 60
    gust *= 0.94
    for (const hg of hangs) {
      const breeze = 0.55 * Math.sin(t * 0.55 + hg.phase) + 0.3 * Math.sin(t * 1.63 + hg.phase * 2.1)
      const wind = breeze + gust
      const rope = at((hg.uL + hg.uR) / 2).vy
      hg.av += -0.022 * hg.a - 0.07 * hg.av + wind * 0.05
      hg.a = Math.max(-14, Math.min(14, hg.a + hg.av))
      hg.bv += -0.03 * hg.b - 0.09 * hg.bv + Math.abs(wind) * 0.06 + rope * 0.05
      hg.b = Math.max(-10, Math.min(28, hg.b + hg.bv))
    }
    pointer.vx *= 0.8
    pointer.vy *= 0.8
  }

  // ---- drawing ----------------------------------------------------------------
  function render() {
    ctx.clearRect(0, 0, W, H)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    const path = () => {
      ctx.beginPath()
      ctx.moveTo(pts[0].x, pts[0].y)
      for (let i = 1; i < SEGMENTS; i++) {
        const mx = (pts[i].x + pts[i + 1].x) / 2
        const my = (pts[i].y + pts[i + 1].y) / 2
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my)
      }
      ctx.lineTo(pts[SEGMENTS].x, pts[SEGMENTS].y)
    }
    const width = W < 640 ? 2.2 : 3
    // shadow on the wall, then the cord, then its twist
    ctx.save()
    ctx.translate(0, 26)
    path()
    ctx.strokeStyle = 'rgba(40, 0, 4, 0.12)'
    ctx.lineWidth = width * 1.6
    ctx.stroke()
    ctx.restore()
    path()
    ctx.strokeStyle = '#efe9df'
    ctx.lineWidth = width
    ctx.stroke()
    path()
    ctx.setLineDash([2.5, 3.5])
    ctx.strokeStyle = 'rgba(120, 96, 80, 0.55)'
    ctx.lineWidth = width * 0.5
    ctx.stroke()
    ctx.setLineDash([])

    for (const hg of hangs) {
      const pL = at(hg.uL)
      const pR = at(hg.uR)
      const ang = (Math.atan2(pR.y - pL.y, pR.x - pL.x) * 180) / Math.PI
      const mx = (pL.x + pR.x) / 2
      const my = (pL.y + pR.y) / 2
      hg.el.style.transform = `translate3d(${mx - hg.pivotX}px, ${my - hg.pivotY}px, 0) rotate(${ang + hg.a * 0.22}deg)`
      hg.img.style.transform = `perspective(900px) rotateX(${-hg.b}deg) skewX(${hg.a * 0.35}deg)`
      for (const [k, u] of [hg.uL, hg.uR].entries()) {
        const p = at(u)
        const q = at(u + 0.6)
        const pa = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI
        const peg = hg.pegs[k]
        const ph = parseFloat(peg.style.height)
        peg.style.transform = `translate3d(${p.x - ph * 0.15}px, ${p.y - ph * 0.42}px, 0) rotate(${pa}deg)`
      }
    }
  }

  // ---- loop -------------------------------------------------------------------
  function frame(now: number) {
    raf = 0
    if (!running) return
    const dt = Math.min(0.1, (now - (last || now)) / 1000)
    last = now
    acc += dt
    const ds = scrollY - lastScroll
    lastScroll = scrollY
    gust += Math.max(-4, Math.min(4, ds * 0.05))
    while (acc >= 1 / 60) {
      step()
      acc -= 1 / 60
    }
    render()
    raf = requestAnimationFrame(frame)
  }

  function start() {
    if (reduce.matches || running || !visible || document.hidden) return
    running = true
    last = 0
    raf = requestAnimationFrame(frame)
  }
  function stop() {
    running = false
    if (raf) cancelAnimationFrame(raf)
    raf = 0
  }

  root.addEventListener('pointermove', (e) => {
    const r = root.getBoundingClientRect()
    const x = e.clientX - r.left
    const y = e.clientY - r.top
    if (pointer.inside) {
      pointer.vx = pointer.vx * 0.5 + (x - pointer.x) * 0.5
      pointer.vy = pointer.vy * 0.5 + (y - pointer.y) * 0.5
    }
    pointer.x = x
    pointer.y = y
    pointer.inside = true
  })
  root.addEventListener('pointerleave', () => {
    pointer.inside = false
  })

  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting
    visible ? start() : stop()
  }).observe(root)
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()))
  reduce.addEventListener('change', () => {
    stop()
    layout()
    start()
  })

  let resizeTimer = 0
  new ResizeObserver(() => {
    clearTimeout(resizeTimer)
    resizeTimer = window.setTimeout(layout, 80)
  }).observe(root)

  layout()
  start()
  root.classList.add('is-ready')
  // the headline is measured for the layout, so measure again once the web font has arrived
  document.fonts?.ready.then(layout)
}

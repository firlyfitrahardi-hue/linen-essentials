// The fitting room. MediaPipe Pose Landmarker finds the body's joints and silhouette in the camera
// feed or a photo; fit-engine pins each garment to that body and warps it into place.
// Everything runs in the browser: no frame or photo leaves the device.
import type { MPMask, NormalizedLandmark, PoseLandmarker, PoseLandmarkerResult } from '@mediapipe/tasks-vision'
import { asset, bySlug, pieces, rupiah, type Piece } from './data'
import { controlPoints, drawWarped, frontRegion, rowWidth, thinPlate, type V } from './fit-engine'

const MODEL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'
const CW = 900
const CH = 1200

// Pose and silhouette widths of the sample model photo, measured once with the same Pose Landmarker,
// so the fitting room shows a fitted garment before anything is downloaded.
const SAMPLE: { pose: Record<number, [number, number]>; widths: Measures } | null = {
  pose: {
    0: [0.5061, 0.1126], 11: [0.6138, 0.2262], 12: [0.3814, 0.2292], 13: [0.6284, 0.3715], 14: [0.3561, 0.374],
    15: [0.6745, 0.495], 16: [0.3088, 0.501], 23: [0.5625, 0.4801], 24: [0.4275, 0.4844], 25: [0.5779, 0.6886],
    26: [0.4083, 0.6914], 27: [0.6078, 0.8768], 28: [0.3758, 0.8796],
  },
  widths: { shoulder: 0.3036, hip: 0.2564, neck: 0.1409 },
}

type Source = 'sample' | 'photo' | 'camera'
type Pt = { x: number; y: number; v: number }
type Pose = Record<number, Pt>
/** Silhouette widths as fractions of the source width. */
type Measures = { shoulder?: number; hip?: number; neck?: number }
/** The person's silhouette: a mask image covering `rect` of the source, in source pixels. */
type Silhouette = { img: CanvasImageSource; rect: Rect }
type Rect = { x: number; y: number; w: number; h: number }
const USED = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

let landmarker: PoseLandmarker | null = null
let landmarkerMode: 'IMAGE' | 'VIDEO' = 'IMAGE'

async function getLandmarker(mode: 'IMAGE' | 'VIDEO') {
  if (!landmarker) {
    const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision')
    const fileset = await FilesetResolver.forVisionTasks(new URL(asset('mediapipe/wasm'), location.href).href)
    const make = (delegate: 'GPU' | 'CPU') =>
      PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL, delegate },
        runningMode: mode,
        numPoses: 1,
        outputSegmentationMasks: true,
      })
    try {
      landmarker = await make('GPU')
    } catch {
      landmarker = await make('CPU')
    }
    landmarkerMode = mode
  } else if (landmarkerMode !== mode) {
    await landmarker.setOptions({ runningMode: mode })
    landmarkerMode = mode
  }
  return landmarker
}

const toPose = (lms: NormalizedLandmark[] | undefined): Pose | null => {
  if (!lms) return null
  const pose: Pose = {}
  for (const i of USED) pose[i] = { x: lms[i].x, y: lms[i].y, v: lms[i].visibility ?? 1 }
  return pose
}

/** Shoulder, hip and neck widths of the silhouette, read from the segmentation mask. */
function measure(res: PoseLandmarkerResult, p: Pose): Measures {
  const m = res.segmentationMasks?.[0]
  if (!m) return {}
  const data = m.getAsFloat32Array()
  const shX = (p[11].x + p[12].x) / 2
  const shY = (p[11].y + p[12].y) / 2
  const hipY = (p[23].y + p[24].y) / 2
  const row = (x: number, y: number) => rowWidth(data, m.width, m.height, x, y) ?? undefined
  return {
    shoulder: row(shX, shY + (hipY - shY) * 0.04),
    hip: row((p[23].x + p[24].x) / 2, hipY),
    neck: p[0].v > 0.5 ? row(shX + (p[0].x - shX) * 0.4, shY + (p[0].y - shY) * 0.3) : undefined,
  }
}

/** Copies a segmentation mask into the alpha of a small canvas (at most 360px wide). */
function maskInto(m: MPMask, c: HTMLCanvasElement = document.createElement('canvas')) {
  const data = m.getAsFloat32Array()
  const step = Math.max(1, Math.ceil(m.width / 360))
  const w = Math.floor(m.width / step)
  const h = Math.floor(m.height / step)
  if (c.width !== w || c.height !== h) {
    c.width = w
    c.height = h
  }
  const x = c.getContext('2d')!
  const out = x.createImageData(w, h)
  for (let j = 0; j < h; j++) {
    const row = j * step * m.width
    for (let i = 0; i < w; i++) out.data[(j * w + i) * 4 + 3] = data[row + i * step] * 255
  }
  x.putImageData(out, 0, 0)
  return c
}

export function mountFitting(root: HTMLElement) {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-fit-canvas]')!
  const ctx = canvas.getContext('2d')!
  const status = root.querySelector<HTMLElement>('[data-fit-status]')!
  const badge = root.querySelector<HTMLElement>('[data-fit-badge]')!
  const picker = root.querySelector<HTMLElement>('[data-fit-pieces]')!
  const fitInput = root.querySelector<HTMLInputElement>('[data-fit-size]')!
  const fitOut = root.querySelector<HTMLOutputElement>('[data-fit-size-out]')!
  const fileInput = root.querySelector<HTMLInputElement>('[data-fit-file]')!
  const buy = root.querySelector<HTMLAnchorElement>('[data-fit-buy]')!
  const save = root.querySelector<HTMLButtonElement>('[data-fit-save]')!
  const nudgeButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-nudge]')]
  const nudgeReset = root.querySelector<HTMLButtonElement>('[data-nudge-reset]')!
  const sourceButtons = [...root.querySelectorAll<HTMLButtonElement>('button[data-source]')]
  const video = document.createElement('video')
  video.playsInline = true
  video.muted = true

  canvas.width = CW
  canvas.height = CH

  let piece: Piece = bySlug('london')
  let source: Source = 'sample'
  let still: HTMLImageElement | null = null
  let smooth: Pose | null = null
  let meas: Measures = {}
  let light = 1
  let frameCount = 0
  const layer = document.createElement('canvas')
  layer.width = CW
  layer.height = CH
  const lctx = layer.getContext('2d')!
  const front = document.createElement('canvas')
  front.width = CW
  front.height = CH
  const fctx = front.getContext('2d')!
  const camMask = document.createElement('canvas')
  let sil: Silhouette | null = null
  const probe = document.createElement('canvas')
  probe.width = probe.height = 16
  const pctx = probe.getContext('2d', { willReadFrequently: true })!
  let stream: MediaStream | null = null
  let raf = 0
  let lastVideoTime = -1
  let fitMul = 1
  // Manual position per piece, in shoulder widths, so it holds when the picture is reframed.
  const nudges = new Map<string, { x: number; y: number }>()
  const garments = new Map<string, HTMLImageElement>()

  const say = (msg: string, tone: 'info' | 'error' = 'info') => {
    status.textContent = msg
    status.dataset.tone = tone
    status.hidden = !msg
  }

  const loadImage = (src: string) =>
    new Promise<HTMLImageElement>((res, rej) => {
      const img = new Image()
      img.decoding = 'async'
      img.onload = () => res(img)
      img.onerror = rej
      img.src = src
    })

  async function garmentImage(p: Piece) {
    let img = garments.get(p.slug)
    if (!img) {
      img = await loadImage(asset(p.fitSrc))
      garments.set(p.slug, img)
    }
    return img
  }

  // ---- picker -----------------------------------------------------------------
  // one row per line, the same two lines as the shop grids
  const lines = [...new Set(pieces.map((p) => p.line))]
  picker.innerHTML = lines
    .map(
      (line) => `<div class="fit-line">
        <span class="fit-line-name">${line}</span>
        <div class="fit-line-items">${pieces
          .filter((p) => p.line === line)
          .map(
            (p) => `<label class="fit-piece">
          <input type="radio" name="fit-piece" value="${p.slug}" ${p.slug === piece.slug ? 'checked' : ''}>
          <img src="${asset(`garments/${p.slug}-thumb.webp`)}" alt="" loading="lazy">
          <span>${p.place}</span>
        </label>`,
          )
          .join('')}</div>
      </div>`,
    )
    .join('')
  picker.addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement
    select(input.value, false)
  })

  async function select(slug: string, syncRadio = true) {
    piece = bySlug(slug)
    if (syncRadio) {
      const r = picker.querySelector<HTMLInputElement>(`input[value="${slug}"]`)
      if (r) r.checked = true
    }
    syncReset()
    buy.href = piece.href
    buy.textContent = `Buy the ${piece.place} · ${rupiah(piece.price)}`
    root.style.setProperty('--fit-ground', piece.ground)
    root.style.setProperty('--fit-on', piece.on)
    await garmentImage(piece)
    if (source !== 'camera') draw()
    if (piece.kind !== 'top' && source === 'camera' && smooth && !visibleAll(smooth, [27, 28])) {
      say('Step back so your legs are in view, down to your ankles.')
    }
  }

  fitInput.addEventListener('input', () => {
    fitMul = Number(fitInput.value) / 100
    fitOut.value = `${fitInput.value}%`
    if (source !== 'camera') draw()
  })

  // ---- position --------------------------------------------------------------
  const STEP = 0.025
  const DIRS: Record<string, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
  const syncReset = () => {
    const nd = nudges.get(piece.slug)
    nudgeReset.disabled = !nd || (Math.abs(nd.x) < 1e-6 && Math.abs(nd.y) < 1e-6)
  }
  const nudge = (dir: string) => {
    const [dx, dy] = DIRS[dir]
    const nd = nudges.get(piece.slug) ?? { x: 0, y: 0 }
    nd.x = Math.max(-1, Math.min(1, nd.x + dx * STEP))
    nd.y = Math.max(-1, Math.min(1, nd.y + dy * STEP))
    nudges.set(piece.slug, nd)
    syncReset()
    if (source !== 'camera') draw()
  }
  for (const b of nudgeButtons) {
    // a click moves one step (mouse, touch, Enter, Space); holding the button keeps moving
    let repeat = 0
    let repeated = false
    const stop = () => {
      clearTimeout(repeat)
      clearInterval(repeat)
      repeat = 0
    }
    b.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return
      repeated = false
      stop()
      repeat = window.setTimeout(() => {
        repeated = true
        nudge(b.dataset.nudge!)
        repeat = window.setInterval(() => nudge(b.dataset.nudge!), 70)
      }, 380)
    })
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel'] as const) b.addEventListener(ev, stop)
    b.addEventListener('click', () => {
      if (repeated) {
        repeated = false
        return
      }
      nudge(b.dataset.nudge!)
    })
  }
  nudgeReset.addEventListener('click', () => {
    nudges.delete(piece.slug)
    syncReset()
    if (source !== 'camera') draw()
  })

  // ---- drawing ----------------------------------------------------------------
  const visibleAll = (p: Pose, ids: number[]) => ids.every((i) => p[i] && p[i].v > 0.5)

  /** The part of the source shown on the stage: zoomed onto the person for photos, cover for the camera. */
  function frameFor(sw: number, sh: number, p: Pose | null): Rect {
    const s = Math.max(CW / sw, CH / sh)
    const cover = { w: CW / s, h: CH / s, x: (sw - CW / s) / 2, y: (sh - CH / s) / 2 }
    if (!p || source === 'camera') return cover
    const X = (i: number) => p[i].x * sw
    const Y = (i: number) => p[i].y * sh
    const shY = (Y(11) + Y(12)) / 2
    const hipY = (Y(23) + Y(24)) / 2
    const torso = Math.max(hipY - shY, 1)
    const noseY = p[0].v > 0.3 ? Y(0) : shY - torso * 0.35
    const top = noseY - (shY - noseY) * 0.9
    const bottom = visibleAll(p, [27, 28]) ? Math.max(Y(27), Y(28)) + torso * 0.12 : hipY + torso * 1.1
    const cx = (X(11) + X(12) + X(23) + X(24)) / 4
    const h = Math.max((bottom - top) * 1.08, Math.min(sh, 360))
    if (h >= cover.h) return { ...cover, x: clamp(cx - cover.w / 2, 0, sw - cover.w) }
    const w = (h * CW) / CH
    return { w, h, x: clamp(cx - w / 2, 0, sw - w), y: clamp((top + bottom) / 2 - h / 2, 0, sh - h) }
  }

  /** How bright the picture is, so the garment can be lit to match (studio cut-outs read too bright in dim rooms). */
  function measureLight() {
    pctx.drawImage(canvas, 0, 0, 16, 16)
    const d = pctx.getImageData(0, 0, 16, 16).data
    let sum = 0
    for (let i = 0; i < d.length; i += 4) sum += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255
    light = clamp(0.55 + 0.6 * (sum / 256), 0.74, 1.04)
  }

  function draw() {
    const src: HTMLVideoElement | HTMLImageElement | null = source === 'camera' ? video : still
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.filter = 'none'
    ctx.fillStyle = '#d9d5cc'
    ctx.fillRect(0, 0, CW, CH)
    if (!src) return
    const sw = src instanceof HTMLVideoElement ? src.videoWidth : src.naturalWidth
    const sh = src instanceof HTMLVideoElement ? src.videoHeight : src.naturalHeight
    if (!sw || !sh) return
    const p = smooth
    const fr = frameFor(sw, sh, p)
    const k = CW / fr.w
    const mirror = source === 'camera'
    if (mirror) ctx.setTransform(-1, 0, 0, 1, CW, 0)
    ctx.drawImage(src, fr.x, fr.y, fr.w, fr.h, 0, 0, CW, CH)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    if (source !== 'camera' || frameCount % 15 === 0) measureLight()

    if (!p) return
    const img = garments.get(piece.slug)
    if (!img) return
    const P = (i: number): V => {
      const x = (p[i].x * sw - fr.x) * k
      return { x: mirror ? CW - x : x, y: (p[i].y * sh - fr.y) * k }
    }
    const widths = {
      shoulder: meas.shoulder ? meas.shoulder * sw * k : undefined,
      hip: meas.hip ? meas.hip * sw * k : undefined,
    }
    const cp = controlPoints(piece, img.naturalWidth, img.naturalHeight, P, (ids) => visibleAll(p, ids), widths, fitMul)
    if (!cp) return
    const nd = nudges.get(piece.slug)
    if (nd) {
      const sp = Math.hypot(P(11).x - P(12).x, P(11).y - P(12).y)
      for (const d of cp.dst) {
        d.x += nd.x * sp
        d.y += nd.y * sp
      }
    }
    const map = thinPlate(cp.src, cp.dst, Math.max(img.naturalWidth, img.naturalHeight))
    if (!map) return
    lctx.setTransform(1, 0, 0, 1, 0, 0)
    lctx.clearRect(0, 0, CW, CH)
    drawWarped(lctx, img, map)
    ctx.save()
    ctx.shadowColor = 'rgba(30, 10, 10, 0.28)'
    ctx.shadowBlur = 18
    ctx.shadowOffsetY = 6
    ctx.filter = light < 0.99 ? `brightness(${light.toFixed(3)})` : 'none'
    ctx.drawImage(layer, 0, 0)
    ctx.restore()

    // Layering: the head and neck go back on top, so the collar wraps the neck instead of covering it.
    if (piece.kind === 'bottom' || !sil) return
    const ct = piece.keys.ct
    const region = frontRegion(
      P,
      (ids) => visibleAll(p, ids),
      meas.neck ? (meas.neck * sw * k) / 2 : undefined,
      ct ? map({ x: ct[0] * img.naturalWidth, y: ct[1] * img.naturalHeight }) : null,
    )
    if (!region) return
    fctx.save()
    fctx.setTransform(1, 0, 0, 1, 0, 0)
    fctx.globalCompositeOperation = 'source-over'
    fctx.clearRect(0, 0, CW, CH)
    fctx.filter = 'blur(1.2px)'
    fctx.fill(region)
    fctx.filter = 'none'
    if (mirror) fctx.setTransform(-1, 0, 0, 1, CW, 0)
    fctx.globalCompositeOperation = 'destination-in'
    const r = sil.rect
    fctx.drawImage(sil.img, (r.x - fr.x) * k, (r.y - fr.y) * k, r.w * k, r.h * k)
    fctx.globalCompositeOperation = 'source-in'
    fctx.drawImage(src, fr.x, fr.y, fr.w, fr.h, 0, 0, CW, CH)
    fctx.restore()
    ctx.drawImage(front, 0, 0)
  }

  // ---- smoothing --------------------------------------------------------------
  function ingest(next: Pose | null, alpha: number, m?: Measures) {
    if (m) {
      for (const key of ['shoulder', 'hip', 'neck'] as const) {
        const v = m[key]
        if (v === undefined) continue
        const old = meas[key]
        meas[key] = old === undefined || alpha >= 1 ? v : old + (v - old) * 0.2
      }
    }
    if (!next) return
    if (!smooth || alpha >= 1) {
      smooth = structuredClone(next)
      return
    }
    for (const i of USED) {
      smooth[i].x += (next[i].x - smooth[i].x) * alpha
      smooth[i].y += (next[i].y - smooth[i].y) * alpha
      smooth[i].v = next[i].v
    }
  }

  // ---- sources ----------------------------------------------------------------
  function setSource(s: Source) {
    source = s
    for (const b of sourceButtons) b.setAttribute('aria-pressed', String(b.dataset.source === s))
    badge.hidden = s !== 'sample'
    root.dataset.mode = s
  }

  function stopCamera() {
    cancelAnimationFrame(raf)
    raf = 0
    stream?.getTracks().forEach((t) => t.stop())
    stream = null
    video.srcObject = null
  }

  // ---- finding the person in a photo -----------------------------------------------
  const cropCanvas = document.createElement('canvas')
  const cropCtx = cropCanvas.getContext('2d')!

  /** Runs the landmarker on a region of the image; landmarks and widths come back in whole-image fractions. */
  function detectIn(
    lm: PoseLandmarker,
    img: HTMLImageElement,
    r: Rect,
  ): { pose: Pose; widths: Measures; score: number; sil: Silhouette | null } | null {
    const sw = img.naturalWidth
    const sh = img.naturalHeight
    const scale = Math.min(1, 720 / Math.max(r.w, r.h))
    cropCanvas.width = Math.round(r.w * scale)
    cropCanvas.height = Math.round(r.h * scale)
    cropCtx.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, cropCanvas.width, cropCanvas.height)
    const res = lm.detect(cropCanvas)
    const local = toPose(res.landmarks[0])
    if (!local) {
      res.close()
      return null
    }
    const w = measure(res, local)
    const mk = res.segmentationMasks?.[0]
    const silImg = mk ? maskInto(mk) : null
    res.close()
    const pose: Pose = {}
    for (const i of USED) pose[i] = { x: (r.x + local[i].x * r.w) / sw, y: (r.y + local[i].y * r.h) / sh, v: local[i].v }
    const widths: Measures = {
      shoulder: w.shoulder !== undefined ? (w.shoulder * r.w) / sw : undefined,
      hip: w.hip !== undefined ? (w.hip * r.w) / sw : undefined,
      neck: w.neck !== undefined ? (w.neck * r.w) / sw : undefined,
    }
    const score = [11, 12, 23, 24].reduce((a, i) => a + local[i].v, 0) / 4
    return { pose, widths, score, sil: silImg ? { img: silImg, rect: r } : null }
  }

  /** An upright, front-facing torso: shoulders above hips, not tipped over, plausibly proportioned. */
  const plausible = (p: Pose, sw: number, sh: number) => {
    const shX = ((p[11].x + p[12].x) / 2) * sw
    const shY = ((p[11].y + p[12].y) / 2) * sh
    const hipX = ((p[23].x + p[24].x) / 2) * sw
    const hipY = ((p[23].y + p[24].y) / 2) * sh
    const torso = Math.hypot(hipX - shX, hipY - shY)
    const span = Math.hypot((p[11].x - p[12].x) * sw, (p[11].y - p[12].y) * sh)
    const upright = (hipY - shY) / (torso || 1)
    const headOk = p[0].v < 0.5 || p[0].y * sh < shY
    // facing the camera, the left shoulder (11) is on the right of the picture; from behind it flips
    const facing = p[11].x > p[12].x
    return facing && torso > 0 && upright > 0.85 && span / torso > 0.45 && span / torso < 1.25 && headOk
  }

  /** Height of the person as a fraction of the image height. */
  const personHeight = (p: Pose) => {
    const bottom = visibleAll(p, [27, 28]) ? Math.max(p[27].y, p[28].y) : (p[23].y + p[24].y) / 2 + 0.3
    return bottom - Math.min(p[0].y, p[11].y, p[12].y) + 0.08
  }

  /**
   * Whole image first. If nobody is found, or the person is small, search overlapping crops,
   * keep the best, then look again on a tight crop around them for precise joints and widths.
   */
  async function findPerson(img: HTMLImageElement) {
    const lm = await getLandmarker('IMAGE')
    const sw = img.naturalWidth
    const sh = img.naturalHeight
    const whole: Rect = { x: 0, y: 0, w: sw, h: sh }
    let best = detectIn(lm, img, whole)
    if (best && !plausible(best.pose, sw, sh)) best = null
    if (best && best.score > 0.6 && personHeight(best.pose) > 0.45) return best

    if (!best || best.score < 0.6) {
      say('Looking for you in the photo…')
      await new Promise((r) => setTimeout(r, 0))
      for (const f of [0.75, 0.5]) {
        const h = sh * f
        const w = Math.min(sw, (h * 3) / 4)
        for (let y = 0; y + h <= sh + 1; y += h / 2) {
          for (let x = 0; x + w <= sw + 1; x += w / 2) {
            const hit = detectIn(lm, img, { x, y, w, h })
            if (hit && plausible(hit.pose, sw, sh) && (!best || hit.score > best.score)) best = hit
          }
        }
        if (best && best.score > 0.75) break
      }
    }
    // a weak, partial pose (seated, cropped, turned away) fits worse than no fit at all
    if (!best || best.score < 0.65) return null

    // refine on a tight crop around the person
    const p = best.pose
    const xs = [11, 12, 23, 24, 27, 28].filter((i) => p[i].v > 0.3).map((i) => p[i].x * sw)
    const top = Math.min(p[0].y, p[11].y) * sh
    const bottom = (visibleAll(p, [27, 28]) ? Math.max(p[27].y, p[28].y) : Math.max(p[23].y, p[24].y) + 0.25) * sh
    const h = Math.min(sh, (bottom - top) * 1.45)
    const w = Math.min(sw, Math.max(h * 0.75, (Math.max(...xs) - Math.min(...xs)) * 1.6))
    const cx = xs.reduce((a, v) => a + v, 0) / xs.length
    const r: Rect = {
      x: clamp(cx - w / 2, 0, sw - w),
      y: clamp((top + bottom) / 2 - h / 2, 0, sh - h),
      w,
      h,
    }
    const refined = r.w < sw * 0.9 || r.h < sh * 0.9 ? detectIn(lm, img, r) : null
    return refined && plausible(refined.pose, sw, sh) && refined.score >= best.score * 0.9 ? refined : best
  }

  async function detectStill(img: HTMLImageElement) {
    say('Finding your shoulders and hips…')
    try {
      const hit = await findPerson(img)
      const next = hit?.pose ?? null
      meas = {}
      sil = hit?.sil ?? null
      ingest(next, 1, hit?.widths)
      if (!next || !visibleAll(next, [11, 12, 23, 24])) {
        smooth = null
        say("We couldn't find a person standing and facing the camera in that photo. Try one where your shoulders and hips are in view, standing straight.", 'error')
      } else if (piece.kind !== 'top' && !visibleAll(next, [27, 28])) {
        say('For trousers and dresses, a photo that shows you down to your ankles fits best.')
      } else say('')
    } catch (err) {
      console.error(err)
      smooth = null
      say("The fitting room couldn't load. Check your connection and try again.", 'error')
    }
    draw()
  }

  async function useSample() {
    stopCamera()
    setSource('sample')
    nudges.clear()
    syncReset()
    const [img, mask] = await Promise.all([
      loadImage(asset('img/sample-model.webp')),
      loadImage(asset('img/sample-mask.png')).catch(() => null),
    ])
    still = img
    sil = mask ? { img: mask, rect: { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight } } : null
    if (SAMPLE) {
      const p: Pose = {}
      for (const i of USED) p[i] = { x: SAMPLE.pose[i][0], y: SAMPLE.pose[i][1], v: 1 }
      meas = {}
      ingest(p, 1, SAMPLE.widths)
      say('')
      draw()
    } else {
      draw()
      await detectStill(still)
    }
  }

  async function usePhoto(file: File) {
    stopCamera()
    setSource('photo')
    const url = URL.createObjectURL(file)
    try {
      still = await loadImage(url)
    } catch {
      say("That file couldn't be opened as a picture. Try a JPG or PNG.", 'error')
      return
    }
    smooth = null
    meas = {}
    sil = null
    nudges.clear()
    syncReset()
    draw()
    await detectStill(still)
  }

  async function useCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      say("This browser can't open a camera here. Upload a photo instead.", 'error')
      return
    }
    stopCamera()
    setSource('camera')
    nudges.clear()
    syncReset()
    smooth = null
    meas = {}
    sil = null
    say('Opening your camera…')
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      })
    } catch (err) {
      const name = (err as DOMException).name
      say(
        name === 'NotAllowedError'
          ? 'Camera permission was declined. You can upload a photo or use the sample model instead.'
          : "No camera was found. You can upload a photo or use the sample model instead.",
        'error',
      )
      setSource(still ? (still.src.includes('sample-model') ? 'sample' : 'photo') : 'sample')
      draw()
      return
    }
    video.srcObject = stream
    await video.play()
    say('Loading the fitting room. The first time takes a few seconds…')
    let lm: PoseLandmarker
    try {
      lm = await getLandmarker('VIDEO')
    } catch {
      say("The fitting room couldn't load. Check your connection and try again.", 'error')
      return
    }
    say('Stand back until your shoulders and hips are in view.')
    let hinted = false
    const loop = () => {
      if (source !== 'camera' || !stream) return
      if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime
        const res = lm.detectForVideo(video, performance.now())
        const next = toPose(res.landmarks[0])
        frameCount++
        if (next && visibleAll(next, [11, 12, 23, 24])) {
          ingest(next, 0.45, frameCount % 6 === 0 ? measure(res, next) : undefined)
          const mk = res.segmentationMasks?.[0]
          if (mk && frameCount % 2 === 0) {
            maskInto(mk, camMask)
            sil = { img: camMask, rect: { x: 0, y: 0, w: video.videoWidth, h: video.videoHeight } }
          }
          if (!hinted) {
            say('')
            hinted = true
          }
        } else if (!next) {
          smooth = null
        }
        res.close()
      }
      draw()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
  }

  for (const b of sourceButtons) {
    b.addEventListener('click', () => {
      const s = b.dataset.source as Source
      if (s === 'camera') useCamera()
      else if (s === 'sample') useSample()
      else fileInput.click()
    })
  }
  fileInput.addEventListener('change', () => {
    const f = fileInput.files?.[0]
    if (f) usePhoto(f)
    fileInput.value = ''
  })

  save.addEventListener('click', () => {
    canvas.toBlob((blob) => {
      if (!blob) return
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `linen-essentials-${piece.slug}.png`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    }, 'image/png')
  })

  // Release the camera when the fitting room scrolls away or the tab is hidden.
  new IntersectionObserver(
    ([e]) => {
      if (!e.isIntersecting && source === 'camera') {
        stopCamera()
        say('Camera turned off while you were away. Tap "Use my camera" to start it again.')
      }
    },
    { threshold: 0 },
  ).observe(root)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && source === 'camera') {
      stopCamera()
      say('Camera turned off while you were away. Tap "Use my camera" to start it again.')
    }
  })

  // Development only: measure the sample photo to refresh SAMPLE above.
  if (import.meta.env.DEV) {
    ;(window as unknown as Record<string, unknown>).__measureSample = async () => {
      const img = await loadImage(asset('img/sample-model.webp'))
      const lm = await getLandmarker('IMAGE')
      const res = lm.detect(img)
      const p = toPose(res.landmarks[0])!
      const widths = measure(res, p)
      const mc = maskInto(res.segmentationMasks![0])
      res.close()
      // a hard-edged, quarter-size mask compresses to a few kilobytes
      const small = document.createElement('canvas')
      small.width = Math.round(img.naturalWidth / 4)
      small.height = Math.round(img.naturalHeight / 4)
      small.getContext('2d')!.drawImage(mc, 0, 0, small.width, small.height)
      const sx = small.getContext('2d')!
      const d = sx.getImageData(0, 0, small.width, small.height)
      for (let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] > 127 ? 255 : 0
      sx.putImageData(d, 0, 0)
      const pose = Object.fromEntries(USED.map((i) => [i, [+p[i].x.toFixed(4), +p[i].y.toFixed(4)]]))
      const r4 = (v?: number) => (v === undefined ? undefined : +v.toFixed(4))
      return JSON.stringify({
        pose,
        widths: { shoulder: r4(widths.shoulder), hip: r4(widths.hip), neck: r4(widths.neck) },
        mask: small.toDataURL('image/png'),
      })
    }
  }

  select(piece.slug)
  useSample()

  return {
    select: (slug: string) => select(slug),
  }
}

// The fitting room. MediaPipe Pose Landmarker finds shoulders, hips, knees and ankles in the
// camera feed or a photo, and the garment cut-out is mapped onto them with one affine transform.
// Everything runs in the browser: no frame or photo leaves the device.
import type { NormalizedLandmark, PoseLandmarker } from '@mediapipe/tasks-vision'
import { asset, bySlug, pieces, rupiah, type Piece } from './data'

const MODEL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'
const CW = 900
const CH = 1200

// Landmarks of the sample model photo, measured once with the same Pose Landmarker so the
// fitting room can show a fitted garment before anything is downloaded.
const SAMPLE_POSE: Record<number, [number, number]> | null = {
  11: [0.6138, 0.2262], 12: [0.3814, 0.2292], 23: [0.5625, 0.4801], 24: [0.4275, 0.4844],
  25: [0.5779, 0.6886], 26: [0.4083, 0.6914], 27: [0.6078, 0.8768], 28: [0.3758, 0.8796],
}

// Per-piece corrections where the measured shoulder line is not the real one (halter, wrap
// collar, wide sleeves). s scales the piece; dy moves it down, in shoulder widths.
const TUNE: Record<string, { s?: number; dy?: number }> = {
  london: { s: 0.94, dy: 0.06 },
  maui: { s: 0.62, dy: 0.56 },
  sydney: { s: 0.9, dy: 0.22 },
  venice: { s: 0.74, dy: 0.2 },
  berlin: { s: 0.96, dy: 0.24 },
  seoul: { s: 0.95, dy: 0.2 },
  ubud: { s: 0.95, dy: 0.04 },
  monaco: { dy: 0.14 },
  beijing: { s: 0.86, dy: 0.12 },
}

type Source = 'sample' | 'photo' | 'camera'
type Pt = { x: number; y: number; v: number }
type Pose = Record<number, Pt>
const USED = [11, 12, 23, 24, 25, 26, 27, 28]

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
  let stream: MediaStream | null = null
  let raf = 0
  let lastVideoTime = -1
  let fitMul = 1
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
      img = await loadImage(asset(`garments/${p.slug}.webp`))
      garments.set(p.slug, img)
    }
    return img
  }

  // ---- picker -----------------------------------------------------------------
  picker.innerHTML = pieces
    .map(
      (p) => `<label class="fit-piece" style="--c:${p.ground}">
        <input type="radio" name="fit-piece" value="${p.slug}" ${p.slug === piece.slug ? 'checked' : ''}>
        <img src="${asset(`garments/${p.slug}-thumb.webp`)}" alt="" loading="lazy">
        <span>${p.place}</span>
      </label>`,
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

  // ---- drawing ----------------------------------------------------------------
  const visibleAll = (p: Pose, ids: number[]) => ids.every((i) => p[i] && p[i].v > 0.5)

  function draw() {
    const src: HTMLVideoElement | HTMLImageElement | null = source === 'camera' ? video : still
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#d9d5cc'
    ctx.fillRect(0, 0, CW, CH)
    if (!src) return
    const sw = src instanceof HTMLVideoElement ? src.videoWidth : src.naturalWidth
    const sh = src instanceof HTMLVideoElement ? src.videoHeight : src.naturalHeight
    if (!sw || !sh) return
    const s = Math.max(CW / sw, CH / sh)
    const dx = (CW - sw * s) / 2
    const dy = (CH - sh * s) / 2
    const mirror = source === 'camera'
    if (mirror) ctx.setTransform(-1, 0, 0, 1, CW, 0)
    ctx.drawImage(src, dx, dy, sw * s, sh * s)
    ctx.setTransform(1, 0, 0, 1, 0, 0)

    const p = smooth
    if (!p) return
    const P = (i: number) => {
      const x = dx + p[i].x * sw * s
      return { x: mirror ? CW - x : x, y: dy + p[i].y * sh * s }
    }
    const img = garments.get(piece.slug)
    if (!img) return
    drawGarment(img, piece, P, p)
  }

  function drawGarment(img: HTMLImageElement, g: Piece, P: (i: number) => { x: number; y: number }, p: Pose) {
    const W = img.naturalWidth
    const H = img.naturalHeight
    const gL = { x: g.anchor.l * W, y: g.anchor.y * H }
    const gR = { x: g.anchor.r * W, y: g.anchor.y * H }
    const gw = gR.x - gL.x
    const bottom = g.kind === 'bottom'

    // Garment left (the wearer's right) goes to landmark 12 or 24. In the mirrored camera view
    // that lands on the other side, which flips the garment exactly as a mirror would.
    const tL = P(bottom ? 24 : 12)
    const tR = P(bottom ? 23 : 11)
    const span = Math.hypot(tR.x - tL.x, tR.y - tL.y)
    if (span < 8) return

    const base = bottom ? 1.75 : g.kind === 'dress' ? 1.3 : 1.32
    const tune = TUNE[g.slug] ?? {}
    const fit = base * fitMul * (tune.s ?? 1)
    const ex = { x: ((tR.x - tL.x) * fit) / gw, y: ((tR.y - tL.y) * fit) / gw }
    const sx = Math.hypot(ex.x, ex.y)

    // Down the body: shoulders toward hips, or hips toward ankles.
    const mid = { x: (tL.x + tR.x) / 2, y: (tL.y + tR.y) / 2 }
    const lowIds = bottom ? [27, 28] : [23, 24]
    let down: { x: number; y: number }
    let length = 0
    if (visibleAll(p, lowIds) || !bottom) {
      const a = P(lowIds[0])
      const b = P(lowIds[1])
      const low = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      length = Math.hypot(low.x - mid.x, low.y - mid.y)
      down = { x: (low.x - mid.x) / length, y: (low.y - mid.y) / length }
    } else {
      const nx = -(tR.y - tL.y) / span
      const ny = (tR.x - tL.x) / span
      down = ny >= 0 ? { x: nx, y: ny } : { x: -nx, y: -ny }
    }

    let sy = sx
    const lift = bottom ? span * 0.42 : span * 0.12 // waistband sits above the hip joints; seams above the shoulder joints
    if (bottom && length > 0) {
      const hem = (1 - g.anchor.y) * H
      sy = ((length + lift) * 1.04) / hem
    }
    const ey = { x: down.x * sy, y: down.y * sy }
    const shift = (tune.dy ?? 0) * span - lift
    const target = { x: mid.x + down.x * shift, y: mid.y + down.y * shift }
    const gc = { x: (gL.x + gR.x) / 2, y: gL.y }
    const e = target.x - ex.x * gc.x - ey.x * gc.y
    const f = target.y - ex.y * gc.x - ey.y * gc.y

    ctx.save()
    ctx.shadowColor = 'rgba(30, 10, 10, 0.28)'
    ctx.shadowBlur = 18
    ctx.shadowOffsetY = 6
    ctx.setTransform(ex.x, ex.y, ey.x, ey.y, e, f)
    ctx.drawImage(img, 0, 0, W, H)
    ctx.restore()
  }

  // ---- smoothing --------------------------------------------------------------
  function ingest(next: Pose | null, alpha: number) {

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

  async function detectStill(img: HTMLImageElement) {
    say('Finding your shoulders and hips…')
    try {
      const lm = await getLandmarker('IMAGE')
      const res = lm.detect(img)
      const next = toPose(res.landmarks[0])
      ingest(next, 1)
      if (!next || !visibleAll(next, [11, 12])) {
        smooth = null
        say("We couldn't find a person facing the camera in that photo. Try a full-length photo, standing straight.", 'error')
      } else if (piece.kind !== 'top' && !visibleAll(next, [27, 28])) {
        say('For trousers and dresses, a photo that shows you down to your ankles fits best.')
      } else say('')
    } catch {
      smooth = null
      say("The fitting room couldn't load. Check your connection and try again.", 'error')
    }
    draw()
  }

  async function useSample() {
    stopCamera()
    setSource('sample')
    still = await loadImage(asset('img/sample-model.webp'))
    if (SAMPLE_POSE) {
      const p: Pose = {}
      for (const i of USED) p[i] = { x: SAMPLE_POSE[i][0], y: SAMPLE_POSE[i][1], v: 1 }
      ingest(p, 1)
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
    smooth = null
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
        if (next && visibleAll(next, [11, 12, 23, 24])) {
          ingest(next, 0.45)
          if (!hinted) {
            say('')
            hinted = true
          }
        } else if (!next) {
          smooth = null
        }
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

  select(piece.slug)
  useSample()

  return {
    select: (slug: string) => select(slug),
  }
}

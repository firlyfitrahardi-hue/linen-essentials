// Turns the raw material in originals/ into the files the site ships, and measures each garment
// cut-out so the fitting room knows where its shoulders, waist and hem are.
//
//   npm run assets
//
// originals/generated/  garment cut-outs (transparent PNG), peg, linen macro, sample model
// originals/tokopedia/  the brand's product photos
// originals/ig/         the brand's Instagram photos and logo
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { garmentKeys, withoutInnerBack } from './garment-keys.mjs'

const OUT = 'public'
const dirs = ['garments', 'img', 'photos']
for (const d of dirs) mkdirSync(join(OUT, d), { recursive: true })

// type decides how the fitting room maps the garment onto a body
const garments = {
  beijing: 'top',
  berlin: 'top',
  london: 'top',
  maui: 'top',
  monaco: 'top',
  mysore: 'bottom',
  seoul: 'top',
  sydney: 'top',
  tokyo: 'bottom',
  ubud: 'top',
  venice: 'dress',
}

/** Per-row opaque extents of a trimmed cut-out. */
async function rows(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width: W, height: H } = info
  const out = []
  for (let y = 0; y < H; y++) {
    let minX = -1
    let maxX = -1
    for (let x = 0; x < W; x++) {
      if (data[(y * W + x) * 4 + 3] > 140) {
        if (minX < 0) minX = x
        maxX = x
      }
    }
    out.push({ minX, maxX, w: minX < 0 ? 0 : maxX - minX + 1 })
  }
  return { rows: out, W, H }
}

/** Dominant colour of the opaque pixels (median of each channel, skipping highlights and seams). */
async function swatch(file) {
  const { data } = await sharp(file).resize(120, 160, { fit: 'inside' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const r = []
  const g = []
  const b = []
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 250) continue
    r.push(data[i])
    g.push(data[i + 1])
    b.push(data[i + 2])
  }
  const med = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? 0
  const hex = (n) => n.toString(16).padStart(2, '0')
  return `#${hex(med(r))}${hex(med(g))}${hex(med(b))}`
}

const manifest = {}

for (const [slug, type] of Object.entries(garments)) {
  const src = join('originals/generated', `${slug}.png`)
  const trimmed = await sharp(src).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 10 }).png().toBuffer()
  const tmp = join(OUT, 'garments', `.${slug}.png`)
  await sharp(trimmed).resize({ height: 1100, withoutEnlargement: true }).png().toFile(tmp)

  const { rows: R, W, H } = await rows(tmp)
  const topBand = R.slice(0, Math.round(H * 0.3))
  const maxTop = Math.max(...topBand.map((r) => r.w))
  let anchors
  if (type === 'bottom') {
    // waist: the first rows; hem: the last rows
    const waistRow = Math.round(H * 0.03)
    const w = R[waistRow]
    anchors = { waist: { y: waistRow / H, l: w.minX / W, r: w.maxX / W }, hem: { y: 1 } }
  } else {
    // shoulders: where the neck-to-shoulder slope levels off near the top of the garment
    let sy = topBand.findIndex((r) => r.w >= maxTop * 0.86)
    if (sy < 0) sy = Math.round(H * 0.08)
    const s = R[sy]
    const inset = (s.maxX - s.minX) * 0.06
    anchors = { shoulders: { y: sy / H, l: (s.minX + inset) / W, r: (s.maxX - inset) / W }, hem: { y: 1 } }
  }

  await sharp(tmp).webp({ quality: 84, alphaQuality: 90 }).toFile(join(OUT, 'garments', `${slug}.webp`))
  await sharp(tmp).resize({ height: 560 }).webp({ quality: 80, alphaQuality: 90 }).toFile(join(OUT, 'garments', `${slug}-line.webp`))
  await sharp(tmp).resize({ height: 220 }).webp({ quality: 78, alphaQuality: 90 }).toFile(join(OUT, 'garments', `${slug}-thumb.webp`))
  // the fitting room uses a copy without the strap behind the neck, when there is one
  const fitCopy = join(OUT, 'garments', `${slug}-fit.webp`)
  const { existsSync, rmSync } = await import('node:fs')
  if (existsSync(fitCopy)) rmSync(fitCopy)
  const fit = type !== 'bottom' && (await withoutInnerBack(tmp, fitCopy))
  manifest[slug] = { type, w: W, h: H, colour: await swatch(tmp), anchors, keys: await garmentKeys(tmp, type, slug), ...(fit && { fit: true }) }
  const { unlinkSync } = await import('node:fs')
  unlinkSync(tmp)
  console.log(slug.padEnd(8), type.padEnd(6), `${W}x${H}`, manifest[slug].colour, JSON.stringify(anchors))
}

writeFileSync(join('src', 'garments.json'), JSON.stringify(manifest, null, 2) + '\n')

// Brand and supporting images
await sharp('originals/generated/peg.png').trim().resize({ height: 180 }).webp({ quality: 82, alphaQuality: 90 }).toFile(join(OUT, 'img', 'peg.webp'))
await sharp('originals/generated/linen-macro.png').resize({ width: 1400 }).webp({ quality: 76 }).toFile(join(OUT, 'img', 'linen-macro.webp'))
await sharp('originals/generated/sample-model.png').resize({ width: 1100 }).webp({ quality: 80 }).toFile(join(OUT, 'img', 'sample-model.webp'))

for (const slug of Object.keys(garments)) {
  await sharp(join('originals/tokopedia', `${slug}.webp`)).resize({ width: 900, withoutEnlargement: true }).webp({ quality: 78 }).toFile(join(OUT, 'photos', `${slug}.webp`))
}
const ig = { 'post-01': 'ig-piano', 'post-07': 'ig-london', 'post-09': 'ig-bench', 'post-11': 'ig-box-card', 'post-12': 'ig-box-holiday', 'post-06': 'ig-yoga', 'post-03': 'ig-stack', 'post-08': 'ig-door', 'post-10': 'ig-xmas' }
for (const [src, name] of Object.entries(ig)) {
  await sharp(join('originals/ig', `${src}.jpg`)).webp({ quality: 80 }).toFile(join(OUT, 'photos', `${name}.webp`))
}

// MediaPipe runtime, served from the site instead of a CDN
const wasm = 'node_modules/@mediapipe/tasks-vision/wasm'
if (existsSync(wasm)) {
  mkdirSync(join(OUT, 'mediapipe'), { recursive: true })
  // only the classic build: FilesetResolver.forVisionTasks loads vision_wasm_internal.*
  mkdirSync(join(OUT, 'mediapipe', 'wasm'), { recursive: true })
  for (const ext of ['js', 'wasm']) cpSync(join(wasm, `vision_wasm_internal.${ext}`), join(OUT, 'mediapipe', 'wasm', `vision_wasm_internal.${ext}`))
  console.log('copied MediaPipe wasm')
}
console.log('done')

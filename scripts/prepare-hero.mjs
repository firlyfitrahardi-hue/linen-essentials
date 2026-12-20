// Encodes the Lompat Karet hero film for the web and pulls its studio red toward the page's box red.
// Usage: node scripts/prepare-hero.mjs <source.mp4>
// The grade is a selective colour correction on red pixels only (less cyan, more magenta, a little
// darker), so the blue dress and skin stay as generated: a per-channel gain turned both magenta.
// The settings were picked by eye against #a3141e on the clip from 20 Dec 2026; check a new clip the
// same way. Writes 1920 and 960 wide H.264 files without sound, each with a first-frame poster.
// Needs ffmpeg on the PATH.
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const src = process.argv[2]
if (!src) throw new Error('Pass the source clip.')
const OUT = 'public/video'
const GRADE = 'selectivecolor=correction_method=relative:reds=-0.4 0.45 0.2 0.15'
mkdirSync(OUT, { recursive: true })
const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' })

for (const [name, width] of [['hero-karet', 1920], ['hero-karet-sm', 960]]) {
  const vf = `${GRADE},scale=${width}:-2:flags=lanczos`
  ff('-i', src, '-vf', vf, '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', width > 1000 ? '24' : '25',
    '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-movflags', '+faststart', join(OUT, `${name}.mp4`))
  ff('-i', src, '-vf', vf, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '80', join(OUT, `${name}.webp`))
  console.log(name)
}

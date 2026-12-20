// Encodes the editorial clips in the care section for the web: 720×960 H.264 without sound,
// fast start, plus a poster (the first frame). Needs ffmpeg on the PATH. Run: npm run video
// Sources: originals/video/, the brand's product photos animated on Higgsfield (12 Dec 2026).
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const SRC = 'originals/video'
const OUT = 'public/video'
const clips = {
  venice: 'hf_20261212_012721_2ab9adca-fd1f-4770-a6ae-dfda7d325d99.mp4',
  seoul: 'hf_20261212_012721_57dd0c9a-4f55-4736-9844-5617307cdf8a.mp4',
  berlin: 'hf_20261212_012721_75ce4014-2d59-4664-9c9c-42bcc661563d.mp4',
  london: 'hf_20261212_012722_a2f8894d-7700-4eba-ba62-cb1282ac2d1c.mp4',
}

mkdirSync(OUT, { recursive: true })
const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' })

for (const [slug, file] of Object.entries(clips)) {
  const src = join(SRC, file)
  ff('-i', src, '-vf', 'scale=720:960:flags=lanczos', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '26',
    '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-movflags', '+faststart', join(OUT, `${slug}.mp4`))
  ff('-i', src, '-vf', 'scale=720:960:flags=lanczos', '-frames:v', '1', '-c:v', 'libwebp', '-quality', '78',
    join(OUT, `${slug}.webp`))
  console.log(slug)
}

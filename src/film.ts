// The short film in the care section: four clips of the collection played in turn, crossfading
// between two video elements. Nothing loads until the section is near; it pauses offscreen and in
// hidden tabs, has a pause button, and with reduced motion it shows a still until asked to play.
import { asset } from './data'

export const CLIPS = ['venice', 'seoul', 'berlin', 'london']

interface FilmOptions {
  /** The clips this frame plays, in order. */
  clips?: string[]
  /** The play/pause button. Several frames may share one; each toggles with it. */
  button?: HTMLButtonElement
}

export function mountFilm(root: HTMLElement, options: FilmOptions = {}) {
  const clips = options.clips ?? CLIPS
  const [a, b] = [...root.querySelectorAll<HTMLVideoElement>('video')]
  const button = options.button ?? root.querySelector<HTMLButtonElement>('[data-film-toggle]')!
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const src = (n: number) => asset(`video/${clips[n % clips.length]}.mp4`)

  let front = a
  let back = b
  let index = 0
  let wanted = !reduce // the viewer's choice: playing or paused
  let visible = false
  let loaded = false

  a.poster = asset(`video/${clips[0]}.webp`)

  const load = () => {
    if (loaded) return
    loaded = true
    a.src = src(0)
    if (clips.length > 1) b.src = src(1)
    b.preload = 'auto'
  }

  const sync = () => {
    const run = wanted && visible && !document.hidden
    if (run) {
      load()
      front.play().catch(() => {})
    } else front.pause()
    button.setAttribute('aria-pressed', String(!wanted))
    button.setAttribute('aria-label', wanted ? 'Pause the film' : 'Play the film')
    button.dataset.state = wanted ? 'playing' : 'paused'
  }

  const advance = () => {
    if (clips.length === 1) {
      front.currentTime = 0
      front.play().catch(() => {})
      return
    }
    index++
    back.currentTime = 0
    back.classList.add('is-front')
    front.classList.remove('is-front')
    ;[front, back] = [back, front]
    if (wanted && visible) front.play().catch(() => {})
    // once the fade is over, the hidden element fetches the clip after this one
    setTimeout(() => {
      back.src = src(index + 1)
      back.load()
    }, 900)
  }
  a.addEventListener('ended', () => front === a && advance())
  b.addEventListener('ended', () => front === b && advance())

  button.addEventListener('click', () => {
    wanted = !wanted
    sync()
  })
  new IntersectionObserver(
    ([e]) => {
      visible = e.isIntersecting
      sync()
    },
    { rootMargin: '200px 0px' },
  ).observe(root)
  document.addEventListener('visibilitychange', sync)
  sync()
}

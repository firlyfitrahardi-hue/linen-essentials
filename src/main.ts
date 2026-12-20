import '@fontsource-variable/archivo/wdth.css'
import '@fontsource-variable/newsreader'
import './style.css'
import './editorial.css'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { PRICE_DATE, asset, bySlug, pieces, rupiah, type Piece } from './data'
import { mountFilm } from './film'
import { mountFitting } from './fitting'
import { mountLine } from './line'

gsap.registerPlugin(ScrollTrigger)
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel)!

for (const el of document.querySelectorAll('[data-price-note]')) {
  el.textContent = `Prices as listed on Tokopedia on ${PRICE_DATE}. Promotions change them; the listing is always right.`
}

// ---- find us: four looping clips; load when near, play only in view, one pause button for all
{
  const wall = $<HTMLElement>('[data-find-films]')
  const videos = [...wall.querySelectorAll<HTMLVideoElement>('video')]
  const button = wall.querySelector<HTMLButtonElement>('[data-film-toggle]')!
  let wanted = !matchMedia('(prefers-reduced-motion: reduce)').matches
  let visible = false
  let loaded = false
  for (const v of videos) v.poster = asset(`video/${v.dataset.clip}.webp`)
  const running = () => wanted && visible && !document.hidden
  // a play() called before any data arrives can be dropped: try again once the clip can play
  for (const v of videos) v.addEventListener('canplay', () => running() && v.paused && v.play().catch(() => {}))
  const sync = () => {
    if (running()) {
      if (!loaded) {
        loaded = true
        for (const v of videos) v.src = asset(`video/${v.dataset.clip}.mp4`)
      }
      for (const v of videos) v.play().catch(() => {})
    } else for (const v of videos) v.pause()
    button.setAttribute('aria-pressed', String(!wanted))
    button.setAttribute('aria-label', wanted ? 'Pause the films' : 'Play the films')
    button.dataset.state = wanted ? 'playing' : 'paused'
  }
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting
    sync()
  }, { rootMargin: '200px 0px' }).observe(wall)
  document.addEventListener('visibilitychange', sync)
  button.addEventListener('click', () => {
    wanted = !wanted
    sync()
  })
}

// ---- the film at the top: one looping clip, the smaller file on narrow screens
mountFilm($<HTMLElement>('[data-hero-film]'), {
  clips: [matchMedia('(min-width: 860px)').matches ? 'hero-karet' : 'hero-karet-sm'],
  button: $<HTMLButtonElement>('.lb-hero [data-film-toggle]'),
})

// ---- fitting room ---------------------------------------------------------------
const fitting = mountFitting($('#fitting'))

// ---- piece dialog ---------------------------------------------------------------
const dialog = $<HTMLDialogElement>('[data-piece]')
const cut = $<HTMLImageElement>('[data-piece-cut]')
const photo = $<HTMLImageElement>('[data-piece-photo]')
let current: Piece = pieces[0]

function fillPiece(p: Piece) {
  current = p
  dialog.style.setProperty('--ground', p.ground)
  dialog.style.setProperty('--on', p.on)
  cut.src = asset(`garments/${p.slug}.webp`)
  cut.alt = `${p.place} ${p.name} in ${p.colourName}`
  photo.src = asset(`photos/${p.slug}.webp`)
  photo.alt = `The ${p.place} ${p.name} worn by the brand's model.`
  $('[data-piece-place]').textContent = p.place
  $('[data-piece-name]').textContent = `${p.name} · ${p.line === 'Yoga' ? 'Yoga line' : 'City line'}`
  $('[data-piece-price]').innerHTML = p.was
    ? `${rupiah(p.price)} <s aria-label="was ${rupiah(p.was)}">${rupiah(p.was)}</s>`
    : rupiah(p.price)
  $('[data-piece-blurb]').textContent = `${p.blurb} Shown in ${p.colourName}; the listing has every colour and size.`
  $<HTMLAnchorElement>('[data-piece-buy]').href = p.href
}

function openPiece(p: Piece, from?: HTMLImageElement) {
  const vt = (document as Document & { startViewTransition?: (cb: () => void) => unknown }).startViewTransition
  if (from && vt && !reduce.matches) {
    from.style.viewTransitionName = 'garment'
    vt.call(document, () => {
      from.style.viewTransitionName = ''
      fillPiece(p)
      cut.style.viewTransitionName = 'garment'
      dialog.showModal()
    })
  } else {
    fillPiece(p)
    dialog.showModal()
  }
}

dialog.addEventListener('close', () => {
  cut.style.viewTransitionName = ''
})
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) dialog.close()
})
$('[data-piece-close]').addEventListener('click', () => dialog.close())
$('[data-piece-try]').addEventListener('click', () => {
  dialog.close()
  fitting.select(current.slug)
  $('#fitting').scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth' })
})

// ---- the line ---------------------------------------------------------------------
mountLine({
  root: $('.hero'),
  canvas: $<HTMLCanvasElement>('.hero-rope'),
  layer: $('.hero-line'),
  onPick: (p, img) => openPiece(p, img),
})

// ---- shop grids: the cut-out on a plain ground, the piece worn on hover or a swipe -----
for (const list of document.querySelectorAll<HTMLElement>('[data-grid]')) {
  list.innerHTML = pieces
    .filter((p) => p.line === list.dataset.grid)
    .map(
      (p) => `<li class="card" id="card-${p.slug}" data-slug="${p.slug}">
        <div class="card-media">
          <div class="card-track">
            <img class="card-cut" src="${asset(`garments/${p.slug}.webp`)}" alt="${p.place} ${p.name} in ${p.colourName}" loading="lazy" />
            <img src="${asset(`photos/${p.slug}.webp`)}" alt="The ${p.place} worn by the brand's model" loading="lazy" />
          </div>
        </div>
        <span class="card-dots" aria-hidden="true"><i class="is-on"></i><i></i></span>
        <span class="card-meta">
          <button type="button" class="card-name">${p.place} ${p.name}</button>
          <span class="card-price">${p.was ? `<s><span class="sr-only">was </span>${rupiah(p.was)}</s> ` : ''}${rupiah(p.price)}</span>
        </span>
      </li>`,
    )
    .join('')
  list.addEventListener('click', (e) => {
    const card = (e.target as Element).closest<HTMLElement>('.card')
    if (card) openPiece(bySlug(card.dataset.slug!), card.querySelector<HTMLImageElement>('.card-cut') ?? undefined)
  })
}
// On touch screens the two pictures are swiped; the dots follow.
for (const card of document.querySelectorAll<HTMLElement>('.card')) {
  const track = card.querySelector<HTMLElement>('.card-track')!
  const dots = [...card.querySelectorAll('.card-dots i')]
  track.addEventListener(
    'scroll',
    () => {
      const n = Math.round(track.scrollLeft / (track.clientWidth + 2))
      dots.forEach((d, i) => d.classList.toggle('is-on', i === n))
    },
    { passive: true },
  )
}

// ---- header: paper text over the film, the red line and the stories; ink over the rest ---------
// Stories are sticky, so several sections can sit under the header at once; the last one in the
// page is the one drawn on top.
{
  const header = $('.site-header')
  const sections = [...document.querySelectorAll<HTMLElement>('main > section')]
  let queued = false
  const update = () => {
    queued = false
    const y = header.offsetHeight / 2
    let top: HTMLElement | undefined
    for (const s of sections) {
      const r = s.getBoundingClientRect()
      if (r.top <= y && r.bottom > y) top = s
    }
    header.dataset.over = top?.hasAttribute('data-dark') ? 'red' : 'flax'
  }
  addEventListener(
    'scroll',
    () => {
      if (!queued) requestAnimationFrame(update)
      queued = true
    },
    { passive: true },
  )
  addEventListener('resize', update)
  update()
}

// ---- scroll motion: the weave comes into focus ---------------------------------------
if (!reduce.matches) {
  gsap.fromTo(
    '[data-weave]',
    { scale: 1.35 },
    { scale: 1, ease: 'none', scrollTrigger: { trigger: '#linen', start: 'top bottom', end: 'bottom top', scrub: true } },
  )
}

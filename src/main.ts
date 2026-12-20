import '@fontsource-variable/archivo/wdth.css'
import './style.css'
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

// ---- care film ----------------------------------------------------------------
mountFilm($('[data-film]'))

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

// ---- collection index: each row drenches the section in its garment's colour ------
const collection = $('#collection')
const photoA = $<HTMLImageElement>('[data-photo-a]')
const photoB = $<HTMLImageElement>('[data-photo-b]')
let front = photoA
let shown = ''

function showPhoto(slug: string) {
  if (slug === shown) return
  shown = slug
  const back = front === photoA ? photoB : photoA
  back.src = asset(`photos/${slug}.webp`)
  back.decode().catch(() => undefined).then(() => {
    if (shown !== slug) return
    back.classList.add('is-on')
    front.classList.remove('is-on')
    front = back
  })
}

for (const list of document.querySelectorAll<HTMLElement>('[data-index]')) {
  const line = list.dataset.index
  list.innerHTML = pieces
    .filter((p) => p.line === line)
    .map(
      (p) => `<li><button type="button" class="row" data-slug="${p.slug}">
        <img class="row-thumb" src="${asset(`garments/${p.slug}-thumb.webp`)}" alt="" loading="lazy">
        <span class="row-place">${p.place}</span>
        <span class="row-name">${p.name}</span>
        <span class="row-price">${rupiah(p.price)}</span>
      </button></li>`,
    )
    .join('')
}

const drench = (p: Piece | null) => {
  if (p) {
    collection.style.setProperty('--ground', p.ground)
    collection.style.setProperty('--on', p.on)
    collection.classList.add('is-drenched')
    showPhoto(p.slug)
  } else {
    collection.classList.remove('is-drenched')
  }
}
const lists = $('.collection-lists')
lists.addEventListener('pointerover', (e) => {
  const row = (e.target as Element).closest<HTMLElement>('.row')
  if (row && matchMedia('(hover: hover)').matches) drench(bySlug(row.dataset.slug!))
})
lists.addEventListener('pointerleave', () => drench(null))
lists.addEventListener('focusin', (e) => {
  const row = (e.target as Element).closest<HTMLElement>('.row')
  if (row) drench(bySlug(row.dataset.slug!))
})
lists.addEventListener('focusout', (e) => {
  if (!lists.contains(e.relatedTarget as Node)) drench(null)
})
lists.addEventListener('click', (e) => {
  const row = (e.target as Element).closest<HTMLElement>('.row')
  if (row) openPiece(bySlug(row.dataset.slug!), row.querySelector('img') ?? undefined)
})
showPhoto('london')

// ---- header: paper text over the red hero, ink on the flax below --------------------
const header = $('.site-header')
new IntersectionObserver(
  ([e]) => {
    header.dataset.over = e.isIntersecting ? 'red' : 'flax'
  },
  { rootMargin: '-64px 0px 0px 0px', threshold: 0 },
).observe($('.hero'))

// ---- scroll motion: the weave comes into focus ---------------------------------------
if (!reduce.matches) {
  gsap.fromTo(
    '[data-weave]',
    { scale: 1.35 },
    { scale: 1, ease: 'none', scrollTrigger: { trigger: '#linen', start: 'top bottom', end: 'bottom top', scrub: true } },
  )
}

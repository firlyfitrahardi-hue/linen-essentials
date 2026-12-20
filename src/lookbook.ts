// The lookbook page: an editorial shop in the manner of a fashion house's front page. Full-screen
// stories stack over one another as you scroll, between grids of the pieces.
import '@fontsource-variable/archivo/wdth.css'
import '@fontsource-variable/newsreader'
import './lookbook.css'
import { PRICE_DATE, asset, pieces, rupiah } from './data'
import { mountFilm } from './film'

for (const el of document.querySelectorAll('[data-price-note]')) {
  el.textContent = `Prices as listed on Tokopedia on ${PRICE_DATE}. Promotions change them; the listing is always right.`
}

// ---- hero film: two frames side by side on wide screens, one frame with all four clips on narrow ones
const frames = [...document.querySelectorAll<HTMLElement>('[data-hero-film]')]
const toggle = document.querySelector<HTMLButtonElement>('.lb-hero [data-film-toggle]')!
if (matchMedia('(min-width: 860px)').matches) {
  mountFilm(frames[0], { clips: ['london', 'berlin'], button: toggle })
  mountFilm(frames[1], { clips: ['venice', 'seoul'], button: toggle })
} else {
  mountFilm(frames[0], { clips: ['london', 'venice', 'berlin', 'seoul'], button: toggle })
}

// ---- product grids: the cut-out on a plain ground first, the piece worn second ------------
for (const list of document.querySelectorAll<HTMLElement>('[data-grid]')) {
  list.innerHTML = pieces
    .filter((p) => p.line === list.dataset.grid)
    .map(
      (p) => `<li class="card" id="card-${p.slug}">
        <a class="card-link" href="${p.href}" rel="noopener" target="_blank">
          <div class="card-media">
            <div class="card-track">
              <img class="card-cut" src="${asset(`garments/${p.slug}.webp`)}" alt="${p.place} ${p.name} in ${p.colourName}" loading="lazy" />
              <img src="${asset(`photos/${p.slug}.webp`)}" alt="The ${p.place} worn by the brand's model" loading="lazy" />
            </div>
          </div>
          <span class="card-dots" aria-hidden="true"><i class="is-on"></i><i></i></span>
          <span class="card-meta">
            <span class="card-name">${p.place} ${p.name}</span>
            <span class="card-price">${p.was ? `<s><span class="sr">was </span>${rupiah(p.was)}</s> ` : ''}${rupiah(p.price)}</span>
          </span>
        </a>
      </li>`,
    )
    .join('')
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

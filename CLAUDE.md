# Working on this repo

A one-page site for the linen label Linen. essentials, live on GitHub Pages at
https://firlyfitrahardi-hue.github.io/linen-essentials/. Read `DESIGN.md` (design system, image provenance, known
limits) and `PRODUCT.md` (brand facts) before changing anything visible.

## Talking to the owner

- Reply in Indonesian. Site copy, code, comments, commit messages and image/video prompts stay in English.
- The owner often works from a phone: keep replies short and say plainly what changed and where to look.
- Ask before replacing factual copy (dates, prices, places, claims) or adding new claims.

## Publishing

- Every push to `main` rebuilds and republishes the live site (`.github/workflows/pages.yml`, about a minute).
  Work on a branch and open a pull request unless the owner says to push to `main`.
- Run `npm run build` before pushing; it type-checks and must pass.
- Commit as the GitHub noreply address, never a personal email:
  `git config user.email "319554276+firlyfitrahardi-hue@users.noreply.github.com"` and `git config user.name Firly`.
- End commit messages with `Co-Authored-By: Claude <noreply@anthropic.com>` (use the running model's name).

## Assets

- `originals/` (source photos, raw clips, prompts) is gitignored and exists only on the owner's computer. So
  `npm run assets`, `npm run video` and `npm run hero` cannot run here; edit the files in `public/` directly or leave
  that work for the desktop.
- Any new AI-generated or AI-edited image or video gets a row in the provenance table in `DESIGN.md`, and the footer
  provenance line in `index.html` must still cover it.
- Pictures must carry no baked-in text where captions or the header sit over them.
- Video: H.264, no sound, fast start, with a `.webp` poster of the first frame; nothing autoplays before it is near.

## Checks

- Look at the result at 1440 px and 375 px wide; nothing may overflow sideways or sit under the fixed header.
- The fitting room must still work with the sample model: switch piece, nudge, Fit slider, Buy link and price.

## Open items

- Find us still shows the Semasa pop-up of 11–13 December 2026, which has passed. Ask the owner what replaces it.

# Design: Linen. essentials

Direction contract and world derivation: `.impeccable/surfaces/home.md`. Facts and audience: `PRODUCT.md`.
Process note: built with the Impeccable skill on its documented fallback route. The skill's engine binary
was blocked in this session, so the concept seed, comp gates and automated detection did not run. The
finish review below was done inline by reading the code and checking the running page.

## The idea

The collection hangs on a **jemuran** (a household clothesline) across the brand's box red. The line is
a verlet rope; each garment is a real button pegged to it, moved by the pointer and by scroll speed the
way a balcony line moves in the wind. Taking one down opens the piece, drenched in its own colour. "Try it
on" carries it into the fitting room. The page refuses the category default of oatmeal, thin serif and
sand.

## Tokens

| Token | Value | Use |
| --- | --- | --- |
| `--red` | `#a3141e` | Box red: hero, red box, footer |
| `--red-deep` | `#7c0d15` | Error status in the fitting room |
| `--flax` | `#e6e3dc` | Undyed flax page ground |
| `--flax-2` | `#d9d5cc` | Collection ground, stage backdrop |
| `--ink` | `#1a1414` | Text; the linen section ground |
| `--ink-2` | `#4a4040` | Secondary text on flax |
| `--paper` | `#fbfaf7` | Text on red and ink; hang tags |
| piece `ground` / `on` | computed | Each garment's colour moved toward black (or toward white for black and cocoa pieces) until the text contrast is at least 5:1 (`groundFor` in `src/data.ts`) |

**Type.** One family, Archivo variable (width axis 62–125). Wide (125%) tracked capitals name things:
the wordmark, section titles, place names. Normal width is for reading. Display tops out at 5.5rem,
tracking floor −0.03em, body measure 34–52ch.

**Motion.** Ease `cubic-bezier(0.16, 1, 0.3, 1)`. The single authored moment is the line: everything
that moves swings from a fixed point. Supporting motion: hang tags turn over, collection rows open their
tracking, the linen weave comes into focus on scroll (GSAP ScrollTrigger), and a view transition carries
the garment from the line into its panel. **Reduced motion:** the rope settles once and stays still, no
scroll scrub, transitions become instant, and the colour changes stay.

## Components

- **Line** (`src/line.ts`): a 56-segment verlet rope on a canvas; garments and pegs are DOM. Six pieces
  at ≥1000px, five on tablet, three larger ones bleeding off the edges on phones. Sizing is measured
  against the headline after the rope settles, so no garment reaches the text. Physics pauses offscreen
  and in hidden tabs.
- **Collection index**: City and Yoga lists. Hovering or focusing a row drenches the section in that
  piece's ground and shows the brand's product photo. On touch, each row shows its cut-out and opens the
  panel.
- **Piece panel**: a native `<dialog>` drenched in the piece colour, with name, price (and the struck
  price when discounted), description, Try it on, Buy on Tokopedia, and the brand's photo.
- **Fitting room** (`src/fitting.ts`):
  - MediaPipe Pose Landmarker (lite model) on camera, photo or the sample model.
  - The garment is mapped with one affine transform. Tops and dresses use shoulders 11/12 toward hips
    23/24. Trousers use hips 23/24, with their length set by the ankles 27/28.
  - The camera view is mirrored, and the garment mirrors with it.
  - Per-piece `TUNE` values correct cuts where the automatic shoulder line is wrong: halter, wrap collar,
    wide sleeves.
  - The sample model's landmarks are baked in, so the first view costs nothing.
  - The runtime (about 4 MB compressed) loads only when someone uses their camera or a photo. Nothing is
    uploaded.
  - The camera stops when the section scrolls away or the tab is hidden.

## Image provenance

| File(s) | Source |
| --- | --- |
| `public/photos/{slug}.webp` (11) | Brand product photos, Tokopedia listings, 12 Dec 2026 |
| `public/photos/ig-*.webp` | Brand Instagram posts (@linen.essentials) |
| `public/favicon.png`, `apple-touch-icon.png` | Brand Instagram profile image |
| `public/garments/*.webp` | **AI-generated** (Higgsfield `gpt_image_2_5`, medium, transparent): ghost-mannequin cut-outs, each generated from that piece's Tokopedia photo as reference |
| `public/img/peg.webp` | **AI-generated** (same model): wooden clothes peg |
| `public/img/linen-macro.webp` | **AI-generated** (same model): undyed linen weave close-up |
| `public/img/sample-model.webp` | **AI-generated** (same model): synthetic sample person for the fitting room, labelled on the page |
| `public/og.jpg` | Composed in `sharp` from the cut-outs above |

The footer states the same on the page. Originals are in `originals/` (not committed);
`npm run assets` rebuilds every shipped raster from them.

## Finish review (inline, degraded)

Checked at 1440×900, 1024×768 and 375×812 in the running dev server and the production build.

| Check | Result |
| --- | --- |
| Craft-floor bans: eyebrows, numbered sections, gradient text, glass, side stripes, hard shadows, emoji icons, card grids, banned faces | None present |
| Primary action in working form | Fitting room works with the sample model, a photo upload and the camera's error path. Every buy action is a real Tokopedia link |
| Contrast | Paper on box red is about 7:1. Piece grounds are computed to at least 5:1. Hang tags use ink on paper |
| Keyboard | Garments, rows and pieces are buttons or radios. The dialog closes with Esc. Focus rings are visible |
| States | Loading, detection failure, camera declined or missing, bad file, camera paused on leave |
| Production | Build is 20 MB, of which 15 MB is the MediaPipe wasm, fetched only on use. Relative base, so it runs from any folder |

**Known limits**
1. The try-on is a 2D overlay: no cloth deformation, and arms do not pass in front of the garment. It
   is a guide to colour and cut, and the page says so.
2. The live camera loop could not be exercised here (the preview browser blocks cameras). The photo path
   was verified end to end with a brand photo, and the declined-camera path was verified. Test the camera
   on a phone over HTTPS before showing the brand.
3. Instagram images are 480–640px, so they are soft on high-density screens at large sizes. Ask the brand
   for originals.
4. The Semasa pop-up (11–13 December) goes out of date after the 13th, so update or remove it then.
5. `og:image` is relative. Make it absolute once the site has its final URL.
6. Reduced-motion behaviour was checked by reading the code, not by emulation.

**Verdict:** ready to show as a proposal. Before launch, the brand should confirm the inferred facts in
`PRODUCT.md`, prices and colourways, and should ideally replace the generated cut-outs with photographs of
the real pieces on a line.

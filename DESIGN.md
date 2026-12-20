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
- **Page order**: film, the line, City grid, two stories (the green door; cuci, kering, pakai), Yoga
  grid, a story (on the mat), fitting room, 100% linen, a story (wrapped in red), find us. The editorial
  parts come from a fashion house front page: white ground, a serif (Newsreader) for their captions and
  names, small uppercase titles. Styles in `src/editorial.css`.
- **Stories**: full-screen and `position: sticky`, so each is covered by the next section as it scrolls
  up. Every other section in `main` is drawn over them (relative, with a ground). The header is
  transparent with paper text over the film, the line and the stories (`data-dark`), flax over the rest;
  it reads whichever section is on top under it.
- **Film** (`src/film.ts`): the first story, one full-bleed 16:9 clip in the box red: *Lompat karet*, the
  Venice dress jumping a rubber-band rope held by two friends, in four shots (from above, side on, from
  the far side through their hands, the landing with a tilt up to her face). It
  loops, with a pause button; the 960-wide file plays below 860px. Nothing loads until it is near (about 3 MB
  wide, 0.8 MB narrow); it pauses offscreen and in hidden tabs; with reduced motion it shows the first
  frame until someone presses play. `npm run hero <clip>` grades and encodes a new take (see below).
- **Shop grids**: the cut-out on a plain ground, fading to the worn photo on hover or swiped to on touch.
  A card opens the piece panel.
- **Placeholders**: the story pictures come from Instagram and Tokopedia (480–1080 px, some with text
  burned in), and the city clips carry product text. They want replacing with studio shots on one ground and
  clean editorial pictures.
- **Piece panel**: a native `<dialog>` drenched in the piece colour, with name, price (and the struck
  price when discounted), description, Try it on, Buy on Tokopedia, and the brand's photo.
- **Fitting room** (`src/fitting.ts`, `src/fit-engine.ts`): auto-fit, no per-piece hand tuning.
  - **Layout**: the picture leads and stays in view (sticky, as tall as the screen allows) while the controls pass beside it in the order they are used: piece, who, adjust, buy. The piece picker has one row per line (City, Yoga), same-size cells; below 860px each line wraps into full rows. Fit and Position share one label column; Position is a single row of four arrows. Spacing is 0.75rem inside a group, 2.25rem between groups, with a hairline before the adjust and buy groups.
  - **Garment keypoints** come from each cut-out's alpha at build time (`scripts/garment-keys.mjs`, into
    `garments.json`): shoulder seams (where the top edge turns into the sleeve), hem corners, cuffs, the
    waistband and the leg hems. The Maui halter sports bra has its own pins: the neck strap circles the base of the neck, the armhole bottoms sit at the armpits on the sides of the torso, the bust and midriff sides are pinned straight down the torso (the cut-out bulges like a mannequin; a body does not), and the hem stops at the lower ribs. The strap behind the neck is erased from the fitting-room copy (`maui-fit.webp`): the asset step finds a neck opening closed all round and removes the fabric above it.
  - **Body measurement**: MediaPipe Pose Landmarker (lite) gives 13 joints plus a segmentation mask. The
    silhouette's real width is read off the mask on the shoulder and hip rows, so a broad or narrow
    person gets a matching garment width (clamped to sane multiples of the joint span).
  - **Warp**: the garment keypoints are pinned to body targets (seams to shoulders, cuffs along the
    arm at the sleeve's own length, elbows, waistband above the hip joints, leg hems to the ankles,
    knees). A thin-plate spline through those pins is drawn as a 14×18 triangle mesh, so sleeves follow
    the arms and trouser legs follow the stance.
  - **Photos**: the whole image is searched first. If nobody is found or the person is small, the image
    is searched in overlapping crops, and the best hit is re-detected on a tight crop for precise joints.
    Poses that are not an upright, front-facing torso (seated, tipped, upside down) are rejected with a
    message instead of fitted badly. The stage auto-frames to the person (head to ankles, 3:4).
  - **Layering**: three layers, photo → garment → the person's head and neck. The front layer is the
    person's own pixels (segmentation mask) inside a region above a collar line. That line dips to the
    neck base at centre front and rises toward the sides of the neck by the garment's own collar height
    (the `ct` keypoint). So a collar wraps around the neck instead of covering it, and the face is never
    covered. The edge is feathered 2.5px. For the sample model, the mask is baked as
    `public/img/sample-mask.png` (from `window.__measureSample()` in dev).
  - **Light**: garment brightness follows the picture's luminance, so studio cut-outs don't glow in dim
    rooms.
  - **Manual position**: up/down/left/right buttons (hold to keep moving) and Reset, next to the Fit
    slider. The offset is kept per piece in shoulder widths, so it survives reframing, and is cleared
    when the picture changes.
  - The camera view is mirrored, and the garment mirrors with it.
  - The sample model's joints and silhouette widths are baked in, so the first view costs nothing.
  - The runtime (about 4 MB compressed) loads only when someone uses their camera or a photo. Nothing is
    uploaded.
  - The camera stops when the section scrolls away or the tab is hidden.

## Image provenance

| File(s) | Source |
| --- | --- |
| `public/photos/{slug}.webp` (11) | Brand product photos, Tokopedia listings, 12 Dec 2026 |
| `public/photos/ig-*.webp` | Brand Instagram posts (@linen.essentials) | Only the holiday box pair is still on the page.
| `public/photos/story-*.webp` | **AI-generated** (Google Flow, Nano Banana, 21 Dec 2026) from the sample model and the garment cut-outs, for the three stories after the City and Yoga grids. Replaced Instagram posts whose baked-in text was cropped and ran under the captions. No text in frame by prompt. Full-size originals in `originals/stories/`. The niche photo carries `object-position: 72%` so her face stays in on phones |
| `public/video/*.mp4`, `*.webp` | **AI-animated**: the brand's Tokopedia photos of Venice, Seoul, Berlin and London, animated on Higgsfield (12 Dec 2026). Encoded by `npm run video` (ffmpeg) to 720×960 H.264 without sound, with the first frame as poster. Shown in Find us as a 2×2 wall (Venice, London, Seoul, Berlin), whole at 3:4 because the clips carry their own labels; they load when near, play only in view, share one pause button, and stay still under reduced motion until asked |
| `public/video/hero-karet*` | **AI-generated** (Higgsfield, 20 Dec 2026): reference stills (character sheet from the brand model photo and the Venice dress, red studio, rubber-band rope) by Seedream 5.5 and Nano Banana 3, the film by MAGI-2 from those stills, cut from three takes: the first shot from `prompt-s1.txt`, the side shot from `prompt-v2.txt`, the last two from `prompt-v3.txt` (`cut-v4.mp4`). Prompts and stills in `originals/hero/`. Graded by `npm run hero`: a selective correction on red pixels only, picked by eye against `#a3141e` |
| `public/favicon.png`, `apple-touch-icon.png` | Brand Instagram profile image |
| `public/garments/*.webp` | **AI-generated** (Higgsfield `gpt_image_2_5`, medium, transparent): ghost-mannequin cut-outs, each generated from that piece's Tokopedia photo as reference |
| `public/img/peg.webp` | **AI-generated** (same model): wooden clothes peg |
| `public/img/linen-macro.webp` | **AI-generated** (same model): undyed linen weave close-up |
| `public/img/sample-mask.png` | Segmentation mask of the sample model, measured with MediaPipe in the browser |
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
1. The try-on is a warped 2D overlay. It follows arms, legs and body width, but there is no cloth
   physics, depth only for the head and neck (arms crossing the body stay behind the garment) and no occlusion of the person's
   own clothes: a flared sleeve underneath can show past a shorter one on top. It is a guide to colour,
   cut and proportion, and the page says so. Photo detection takes about 0.5–1 s, or about 2 s when
   it has to search crops. Back views are rejected only when the pose model labels the shoulders as
   seen from behind, which it does not always do.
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

# Visual concepts

Status: decided 2026-12-13. Salar chose A. Logbook, with Night chart's colors as the dark mode. The Logbook palettes and fonts are live in `app/src/constants/theme.ts` (`Colors`, `BrandFonts`).

Canvas with all mockups: https://claude.ai/artifact/3ZdaTxcDSomiL28zZLxRNq (private to Salar). Palettes as code: `app/src/constants/design-concepts.ts`, with WCAG contrast tests in `app/src/lib/__tests__/design-concepts.test.ts`.

## Inputs

- Salar's direction (2026-12-13): earth tones and neutrals, a very minimal UI so the art is the highlight, and a minimalist line-drawing version of the mood board's imagery. Themes: treasure hunters, pirates, archaeology, excavators, historians, maps, Uncharted, Indiana Jones, museums, art history, Greek and Persian statues, fossils, Co-Star.
- His Pinterest board ("Fuit" section, 155 pins). It runs through Co-Star screens, sepia maps and compass roses, ships, explorer journals, Renaissance collage, minimal line-drawn world maps on beige, Greek statues, Persepolis reliefs, museum galleries, digs, and fossils.
- `brand-direction.md` and the anti-slop list in `.claude/skills/fuit-standards/references/design-taste.md`.
- Tab structure from the "Plan the tabs and home screen" thread: Home, Explore, Capture, Profile (Social as a fifth tab in v1.1), native iOS tab bar.

## The three directions

Every direction mocks the same four screens with the same art: Home (daily brief), Explore (map), Capture (stamp and field note), Profile.

| | A. Logbook (recommended) | B. Night chart | C. Strata |
| --- | --- | --- | --- |
| Idea | A naturalist's field journal | A celestial atlas at night | An excavation in layers |
| Ground | Paper `#F3EEE5` | Night `#14120F` | Sand `#E6DCCB` |
| Text | Ink `#241F1B`, pencil `#5E554C` | Bone `#ECE5D7`, dust `#A39A8B` | Umber `#33281F`, clay `#66574A` |
| Accent | Oxide `#9A3B22` | Brass `#C8A15A` | Lapis blue `#2C4775` |
| Type | EB Garamond titles, Hanken Grotesk UI | Libre Caslon Text, Work Sans | Alegreya, Alegreya Sans |
| Line art | Compass rose, ammonite, Ionic column, ship, trowel | Armillary sphere, captures as stars, compass | Achaemenid rosette, trowel, column, strata |
| Layout | Left aligned | Centered, Co-Star-like | Left aligned, contour lines on the map |

All fonts are free on Google Fonts (OFL), so there is no licensing cost.

## Recommendation

A. Logbook for the app, with B's colors as its iOS dark mode (accent lifted to `#D27A5C`, which the tests confirm passes 4.5:1).

1. The near-white paper shifts the art's color least. C's mid-tone sand warms every image.
2. Dark ink on paper reads best in sunlight on the street. Fully dark UI suffers in glare.
3. It keeps Co-Star's restraint without its black, centered look. B is the closest to Co-Star, which brand-direction says not to copy.
4. C's blue accent blends into blue paintings (Starry Night, Hokusai), so selected states get lost.

## Rules that came out of review

Design lead and chief curator reviewed the mockups. These now apply to whichever direction wins.

1. Detail views show the whole work at its real aspect ratio, with a credit line (holder, credit, image license). Only grid thumbnails crop.
2. Say "reported on view", never "on view" as fact. A work only appears near you when its status is `on_view` or `outdoor`.
3. Points reflect how hard a work is to see. A much-captured work like The Starry Night scores low.
4. The capture screen states the venue's photo rule ("No flash").
5. Streaks show weeks, not days, to match the weekly streak decision.
6. The field note is a three-way choice, up to three feeling words from the fixed list of 12 shown as quiet text suggestions (stored as structured values, see `docs/specs/app-structure.md`), and an optional line of text. No grid of pills.
7. The taste profile never implies dwell time or tracking ("you stay a long time" is out).
8. The stamp is a compass rose or armillary sphere in every direction. Never a Persian royal emblem, a trowel, or anything that reads as claiming excavated heritage.
9. Users are explorers who witness, not people who find and take. No "dig up", "unearth", "loot", "claim" or "treasure" copy, and no chests or X-marks-the-spot.
10. Line art color is decorative only (about 3.2:1). It never carries text or a state on its own.
11. No rankings or "most captured" lists. Community numbers are counts only.

## Mockup caveats

- The Starry Night image in the mockups is a cropped scan. Its real ratio is about 1.25:1.
- Mockup images are public-domain 2D works. Production imagery comes from museum open-access sources with `image_license` recorded.
- Names in [brackets] and all counts are placeholders.
- The daily brief quote is from Van Gogh's letter to his sister Willemien, September 1888 (letter 678, vangoghletters.org). Check the exact wording against the source before it ships.

## Dark mode

Light and dark both ship at launch, following the system setting (decided 2026-12-13, reversible).

# YearReflector design system ("Payway" look)

Source of truth for the UI. Derived from five reference screenshots of a payments landing page, stored in
`design/reference/payway-1.webp` … `payway-5.webp` (1: overview collage, 2: hero, 3: "What we offer" + "What powers every transaction",
4: "How it works" + integrations, 5: closing CTA + footer).

Every value below lives in **one file**: `client/src/design/tokens.css`. Components live in `client/src/design/components.css`
and the React wrappers in `client/src/components/ui.jsx`. Pages never contain colours, radii or shadows of their own.

## 1. Feel

Soft, light, tactile. A pale grey canvas, off-white "paper" surfaces that float with faint shadows (almost neumorphic),
oversized heavy condensed headlines, and exactly one hot accent: orange. Dark charcoal is used as a deliberate contrast
(buttons, one highlighted card, the closing banner). Blue and green appear only as small "state" colours (routing engine, toggles, success).
Lots of white space; content is centred in sections with a big title, a one-line subtitle and a row of rounded cards.

## 2. Colour

| Token | Value | Where (from the screenshots) |
|---|---|---|
| `--canvas` | `#d9d9d9` | the grey backdrop behind the page "sheet" |
| `--bg` | `#f2f2f2` | page sheet, nav bar, section background |
| `--bg-deep` | `#ebebeb` | lower sections ("What powers…", integrations) |
| `--surface` | `#ffffff` | cards, feature tiles, inputs |
| `--surface-2` | `#f7f7f7` | inner panels, tags, inline highlight chips |
| `--line` | `#e3e3e3` | hairline borders |
| `--ink` | `#1c1c1e` | headlines, primary text, dark buttons |
| `--ink-2` | `#3a3a3c` | body text |
| `--muted` | `#5f5f63` | sub-copy (4.9:1 on `--bg`, meets WCAG AA) |
| `--charcoal` | `#2a2a2c` | dark card ("Secure by design"), dark pill nav, closing CTA |
| `--charcoal-2` | `#3d3d40` | active segment inside a dark pill |
| `--orange` | `#ff6a13` | the accent: logo, highlighted headline word, corner triangle, glows. Decorative / large text only |
| `--orange-strong` | `#c2410c` | orange that carries small text or white text (links, filled orange buttons): 5.2:1 |
| `--blue` | `#2f6bff` | "Smart Routing Engine" pill, links inside diagrams, chart primary |
| `--green` | `#1fae1f` | toggles on, success tick, "Yes" pills |
| `--red` | `#d1242f` | "No" pills, errors |

Rules: orange is never used for body text on light backgrounds. Text on orange fills is white only with `--orange-strong`.
Success is always green **and** a word or tick, never colour alone.

## 3. Typography

- **Display** (headlines, big numbers, brand): heavy condensed grotesque, tight tracking (`-0.02em`), line-height `0.95`.
  Stack: `"Anton", Impact, "Haettenschweiler", "Arial Narrow Bold", sans-serif`. Sizes: hero `clamp(48px, 7vw, 104px)`, section title `clamp(32px, 4vw, 56px)`, page title `40px`.
  The last word of a hero headline is set in `--orange` ("effortless").
- **Body**: Inter / system UI, `15px/1.55`, colour `--ink-2`; sub-copy `--muted`. Section subtitles are centred, max width ~520px,
  with one phrase wrapped in a **highlight chip** (`--surface-2`, 6px radius, 2px 6px padding: "designed to simplify global payments").
- Card titles: 16px / 600, sentence case. Small caps-style captions ("OPERATION SUCCESSFUL") 11px, `0.06em` tracking, `--muted`.

## 4. Shape, depth, spacing

- Radii: controls `12px`, pills `999px`, cards `22px`, large section panels `32px`, outer sheet `28px`.
- Surfaces are "paper": `background: var(--surface)`, 1px `--line` ring, plus soft layered shadow
  `0 1px 0 #fff inset, 0 10px 30px rgba(0,0,0,.06)`. Hover lifts 3px and deepens the shadow.
- Dark surfaces use an inner bevel: `inset 0 1px 0 rgba(255,255,255,.08), inset 0 -2px 6px rgba(0,0,0,.5)` and a 2px lighter bezel ring.
- Spacing scale 4 / 8 / 12 / 16 / 24 / 40 / 64. Sections are separated by 64px and centred.
- Page sits as a rounded sheet on the grey canvas on wide screens (`max-width: 1280px`).

## 5. Components

| Component | Spec |
|---|---|
| **Primary button** ("Get started") | Dark pill (`--ink` → `--charcoal` vertical gradient), white 600 text, 2px lighter bezel ring, **orange triangular corner flag** at the right end (clip-path). Height 44px, radius 999px. |
| **Accent button** ("Log in") | `--orange-strong` fill, white text, radius 12px, subtle top highlight. Used once per screen, for the entry action. |
| **Ghost button** | White pill, 1px `--line`, `--ink` text; hover: shadow lift. |
| **Danger button** | White pill, `--red` text and border. |
| **Nav (top)** | Logo mark (orange triangle) + wordmark in display font; links in 14px with small orange chevrons for menus; accent button on the right. |
| **Segmented control** | Dark pill track (`--charcoal`), inactive segments muted white text, active segment a raised lighter pill (`--charcoal-2`) with white text ("Smart payment routing" / "Automated fraud detection"…). |
| **Feature card** | White card, centred 16px title, 13px muted description, a small illustration tile below. One card in a row may be **dark** (`--charcoal`, white text, faint dot-matrix texture) to draw the eye. |
| **List tile** ("Fast validation") | White rounded tile, 40px icon square on the left (grey, or **orange** when emphasised), title + one-line description. The emphasised tile is slightly rotated (-3°) and lifted. |
| **Stat / metric** | Display-font number, caption below, optional delta pill. |
| **Pill / tag** | `--surface-2`, 999px radius; status pills "Yes" (green outline + green text) and "No" (red outline + red text), "Retry" (peach fill). |
| **Toggle** | Green capsule with white knob when on. |
| **Inline highlight** | `--surface-2` chip behind an emphasised phrase inside a sentence. |
| **Section** | Centred display title, muted sub-copy with highlight chip, content row. Dark variant ("Go live…") has circuit-line orange traces on charcoal and a centred display headline whose second line is orange. |
| **Footer** | Brand + one-line promise on the left, three link columns on the right, hairline, legal row, then a giant embossed wordmark (very light grey, clipped at the bottom edge). |
| **Table / list rows** | White card, hairline row dividers, `--surface-2` header, 48px rows. |

## 6. Motion

Entrance: fade-up with stagger (GSAP, already wired in `client/src/motion.js`). Hover lifts cards 3px. Press squishes buttons.
Everything is disabled for `prefers-reduced-motion`.

## 7. Accessibility (non-negotiable)

Contrast ≥ 4.5:1 for text (use `--orange-strong`, never `--orange`, for text), visible `:focus-visible` ring in `--blue`,
no colour-only states, real headings (display font is a style, not a tag choice).

### Dropdown (`Select` in `ui.jsx`)
Never use a native `<select>`: its menu cannot be styled. `Select` takes `<option>` children and an `onChange(e)` reading `e.target.value`, so it is a drop-in. Closed: a 44px rounded control with one chevron, vertically centred, 12px from the right edge. Open: a borderless panel (`--r-card` radius, `--shadow-lift`), rows with rounded corners, the selected row in semibold with a ✓, and the hovered or keyboard-active row filled `--orange-strong` with white text (5.2:1 contrast). Keyboard: ↑ ↓ Home End move, Enter or Space picks, Esc closes, Tab leaves. ARIA: combobox button + listbox/option with `aria-activedescendant`.

### Ask box (v3)
Built only from existing parts: `.composer` pill input, `Button`, `Card` (one per result type), `Chip`, `Tabs`. New classes live in `components.css` under "Ask box": `.ask-*`, `.plan-steps`, `.field`, `.filter-chip`, `.sr-only`. Rules: results announce through a polite live region; every card names its count, unit and range; the draft-plan banner says nothing is saved; filters arriving from a link show a removable chip.

## 8. Mapping to YearReflector

| Payway element | Used for |
|---|---|
| Hero headline with orange last word | Login page ("Your year, *reflected*"), Home hero |
| Dark "Get started" pill | Primary buttons everywhere |
| "What we offer" three cards (middle dark) | Home "today" cards; the highlighted one is dark |
| Segmented dark pill | Memories and Reminders sections |
| List tiles with icon square | Reminders, suggestions |
| "Go live" dark banner | Home call to action: Generate a reflection |
| Giant embossed footer wordmark | Bottom of every page |
| Status pills Yes/No, toggles | Settings consent states, health chips |

## 9. Implementation map

```
client/src/design/tokens.css       every colour, font, radius, shadow, spacing (the only place values are defined)
client/src/design/components.css   every component class, built only from tokens
client/src/components/ui.jsx       Button, Pill, Section, Tabs, Tile, Highlight, Wordmark, Card, StatCard… (React wrappers)
client/src/components/Chart.jsx    chart colours read from the same tokens
client/src/style.css               just imports the two design files
```

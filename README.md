# YearReflector (MERN)

Turns your year (journal, calendar, photos, Spotify, search history, screen time) into an honest reflection: every sentence is footnoted to a real entry or event, or it is removed.

**Stack:** MongoDB · Express 5 · React 19 (Vite) · Node 20+. No embeddings: Mongo text index + date slicing is enough for ~1–3k entries.

## Chosen Vertical, Approach & Assumptions

- **Vertical:** Personal Life & Reflection Assistant (local-first annual reflection, planning, and memory recall).
- **Approach & logic:** Deterministic local computation runs first (stats, natural-language date parsing, retrieval, comparisons, redaction, and citation/plan validation). An LLM is invoked only when generating narrative reflections, answering open-ended questions, or drafting plans—and every output passes through a strict honesty gate before reaching the user.
- **Assumptions:** Single-user local deployment (`127.0.0.1`), imported personal exports in supported formats (`.ics`, `.md`/`.txt`, Day One, Spotify, Google Takeout), explicit user consent before any outbound cloud AI/vision calls, and Node 20+ runtime.

## Run it

```bash
npm install
npm start          # builds the UI, serves everything on http://localhost:8787
```

Development (hot reload UI on :5173, API on :8787): `npm run dev`

No MongoDB installed? Nothing to do: a local one is started and persisted in `data/db` (first run downloads ~90 MB). To use your own, set `MONGODB_URI` in `server/.env`.

## Try it in 60 seconds

1. **Import → Load demo year** (a generated 2026 with a "year of health" intent, growing late-evening meetings, no August calendar data, no entries after Nov 7).
2. **Settings → Provider → Demo** (offline, no AI, no key) or add an Anthropic/OpenAI key, or point at Ollama.
3. **Reflections → Generate**, then click any footnote to see the source.

Use **Settings → Delete all data** to clear the demo before importing your own.

## What makes it honest

| Mechanism | Where |
|---|---|
| Citations validated: a sentence ships only if every `[E12]`/`[V7]`/`[S]` was in the evidence shown to the model; one regenerate, then strip | `server/src/ai/validate.js`, `reflect.js` |
| Numbers first: stats block is computed locally and prepended, not written by the AI | `server/src/stats/compute.js` |
| Contradictions: intent statements are extracted and compared with calendar patterns, both sides cited | prompt contract in `reflect.js` |
| Blind spots: empty months, "no entries after Nov 7", guessed dates, always appended | `compute.js` |
| Redaction before send: emails, phones, URLs, plus names you list. Preview in Settings | `server/src/ai/redact.js` |

Honest limit: person names are only scrubbed if you list them (no offline name detection).

## Features (v2)

| Area | What it does | Where it runs |
|---|---|---|
| Memories | "On this day" feed, photo gallery (EXIF dates), birthdays detected from your calendar, people | Local |
| Face tagging | Optional, per-folder consent, thumbnails only, each photo sent at most once; manual tagging always works | Gemini (opt-in) |
| Reminders | Add with ⌘K ("remind me to…"), local suggestions, in-app + browser notifications, optional Apple Reminders mirror | Local |
| Music | Spotify extended history: hours, top artists/tracks, skips, hour heatmap, year-over-year | Local |
| Focus | macOS frontmost-app sampler (15 s), categories, deep-work share, coverage warnings | Local |
| Searches | Google Takeout search activity: topics, repeated questions, late-night share; optional redacted narrative | Local; narrative uses your engine |
| Reflections / chat | v1 honesty pipeline, now also using music, screen-time and search stats | Your chosen engine |

### What leaves your machine

Nothing, until you press Generate/Ask/Recognize. Photo thumbnails (<=512 px, no EXIF/GPS/filenames) go to Gemini only for folders you approved. Search narratives send topic counts only, after redaction, unless you turn on "include exact searches". Settings has a live table of this.

### Honest limits

Photos without EXIF use the file date (dotted outline). Gemini cannot truly identify people: faces arrive as unnamed groups you name once. Names are only redacted if you list them. Takeout/Spotify files are parsed in memory (size limit 200 MB). HEIC is unsupported. The sampler only runs while the server runs and needs macOS Automation permission.

## Ask box (v3)

Home opens with one box. Type what you want in plain words:

| You type | What happens | Needs an AI key? |
|---|---|---|
| `grab me last year march photos`, `songs I heard in march 2025` | **Retrieve**: parsed locally (`server/src/ask/`), answered from your database as typed cards, each with a count, the range it used and an **Open →** deep link that opens the page with that filter applied | No. Zero requests leave the machine |
| `compare march this year vs last year` | **Compare**: two windows side by side with deltas | No |
| `when did I feel most stressed last year` | **Answer**: retrieval first, then one model call. Every sentence must cite what it was shown or it is removed (same gate as Chat) | Yes |
| `plan a better March`, `help me stop staying up late` | **Plan**: a validated draft (max 12 steps, dated inside the window, each with a reason). **Nothing is saved until you press a button**: Add all to reminders, Export .ics, Save plan | Yes (the Demo engine gives a canned plan) |

Also: `/` focuses the box, `⌘K` has an "Ask: …" entry, Reminders has a **Plans** tab and **Export .ics** (open reminders as a calendar file, with a 10-minute alarm), recent questions stay in this browser only.

Reusable pieces: `ask/timeRange.js` (dates), `ask/sources.js` (keyword tables), `ask/parse.js` (`parseAsk`), `ask/cards.js` (one retriever per source), `plans/validate.js` (the plan honesty gate), `calendar/ics.js` (RFC 5545 writer, text escaped and folded so user text cannot inject calendar lines). Client: `client/src/ask/`.

## Inputs

Drop anything into **Import**; each file is recognised automatically: `.ics` · `.md`/`.txt` · Day One JSON · Spotify `StreamingHistory*.json/csv` and `Streaming_History_Audio_*.json` · Takeout `SearchHistory.json` · `.zip` of these. Photos are connected as folders. Re-importing is idempotent.

## API

Import: `POST /api/import/preview|import|demo`, `DELETE /api/data?confirm=yes`. Core: `/api/entries`, `/api/timeline?q&source`, `/api/stats`, `/api/reflections` (job), `/api/chat`, `/api/settings`, `/api/export`. v2: `/api/memories/feed?date`, `/api/photos[/folders|/watch|/recognize]`, `/api/people`, `/api/birthdays`, `/api/reminders[/due|/suggestions|/:id/mirror-apple]`, `/api/music/stats`, `/api/searches/stats|narrative`, `/api/usage/stats|health|categories`.

## Tests

```bash
npm test     # server + client tests (throwaway MongoDB, fake LLM, mocked Gemini fetch, injected sampler; no network, no cost)
```

## Layout

```
server/src/  db, models, settings, app, routes/ (one file per area), ingest/, stats/, memories/, reminders/, usage/, ai/
client/src/  App (shell), nav, pages/, components/ (ui, Chart, Md, Lightbox, PhotoGrid, ImportFlow, FolderPanel, CommandPalette), hooks
fixtures/    generate.js -> sample year, Spotify, Takeout, photos   ·   data/ (gitignored): database + thumbnails
```

Not built: embeddings, ActivityWatch, location map, podcasts/YouTube, streaming parsers, HEIC.

## Security

See [SECURITY.md](SECURITY.md) for how to report a vulnerability and the security model (loopback-only, Host/Origin guards, CSP, rate limits, consent for outbound data).

## Design

The UI follows `design/DESIGN.md` (derived from the reference screenshots in `design/reference/`). Every colour, font, radius and shadow is defined once in `client/src/design/tokens.css`; components are styled in `client/src/design/components.css` and exposed as React wrappers in `client/src/components/ui.jsx` (`Button`, `Tabs`, `Tile`, `Section`, `DarkBanner`, `Highlight`, `YesNo`, `Wordmark`, `Card`, `StatCard`, ...). Change the look by editing the tokens.

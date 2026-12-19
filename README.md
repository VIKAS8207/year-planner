# YearReflector (MERN)

Turns your year (journal, calendar, photos, Spotify, search history, screen time) into an honest reflection: every sentence is footnoted to a real entry or event, or it is removed.

**Stack:** MongoDB · Express 5 · React 18 (Vite) · Node 20+. No embeddings: Mongo text index + date slicing is enough for ~1–3k entries.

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

## Inputs

Drop anything into **Import**; each file is recognised automatically: `.ics` · `.md`/`.txt` · Day One JSON · Spotify `StreamingHistory*.json/csv` and `Streaming_History_Audio_*.json` · Takeout `SearchHistory.json` · `.zip` of these. Photos are connected as folders. Re-importing is idempotent.

## API

Import: `POST /api/import/preview|import|demo`, `DELETE /api/data?confirm=yes`. Core: `/api/entries`, `/api/timeline?q&source`, `/api/stats`, `/api/reflections` (job), `/api/chat`, `/api/settings`, `/api/export`. v2: `/api/memories/feed?date`, `/api/photos[/folders|/watch|/recognize]`, `/api/people`, `/api/birthdays`, `/api/reminders[/due|/suggestions|/:id/mirror-apple]`, `/api/music/stats`, `/api/searches/stats|narrative`, `/api/usage/stats|health|categories`.

## Tests

```bash
npm test     # 47 tests; throwaway MongoDB, fake LLM, mocked Gemini fetch, injected sampler (no network, no cost)
```

## Layout

```
server/src/  db, models, settings, app, routes/ (one file per area), ingest/, stats/, memories/, reminders/, usage/, ai/
client/src/  App (shell), nav, pages/, components/ (ui, Chart, Md, Lightbox, PhotoGrid, ImportFlow, FolderPanel, CommandPalette), hooks
fixtures/    generate.js -> sample year, Spotify, Takeout, photos   ·   data/ (gitignored): database + thumbnails
```

Not built: embeddings, ActivityWatch, location map, podcasts/YouTube, streaming parsers, HEIC.

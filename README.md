# YearReflector (MERN)

Turns your year (journal notes + calendar exports + entries you write) into an honest reflection: every sentence is footnoted to a real entry or event, or it is removed.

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

## Inputs

`.ics` (recurring events expanded) · `.md`/`.txt` (Obsidian frontmatter, `YYYY-MM-DD` in filename, or `## 2026-03-04` sections) · Day One JSON · `.zip` of any of these. Re-importing is idempotent. Notes without a date fall back to file modified time and are flagged.

## API

`POST /api/import/preview` · `POST /api/import` · `POST /api/entries` · `GET /api/entries?from&to&q&tag` · `GET /api/timeline` · `GET /api/stats?year=` · `POST /api/reflections {kind: month|quarter|year|theme, period, theme?, force?}` → job · `GET /api/jobs/:id` · `GET /api/reflections[/:id]` · `POST /api/chat` · `GET|PUT /api/settings` · `POST /api/redact/preview` · `GET /api/export`

## Tests

```bash
npm test     # 19 tests; integration tests use a throwaway MongoDB and a fake LLM (no API cost)
```

## Layout

```
server/src/  db, models, settings, ingest/ (ics, markdown, dayone), stats/, ai/ (providers, redact, retrieve, reflect, validate, chat, jobs), routes/
client/src/  pages/ (Dashboard, Import, Timeline, Reflections, Chat, Settings), components
fixtures/    generate.js -> sample year   ·   data/ (gitignored): local database
```

Roadmap (not built): embeddings retrieval, team mode, PDF export, scheduled reflections.

import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import * as D from './dummyData.js';
import { Entry, CalEvent, Listening, SearchQuery, UsageSession, PhotoFolder, Photo, Person, FaceTag, Birthday, Reminder, Reflection, ChatMsg, ImportLog, Plan, reserveRefs } from '../models.js';
import { addManualEntry } from '../ingest/index.js';
import { scanFolder } from '../ingest/photos.js';
import { findOrCreatePerson } from '../memories/faces.js';

const slug = (s) => s.toLowerCase().replace(/\W+/g, '-');
const exifDate = (d) => `${d.getFullYear()}:${String(d.getMonth() + 1).padStart(2, '0')}:${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:00`;

// Re-running is safe: every write is keyed (hash, key, unique label...) so nothing is duplicated.
async function seedEntries() {
  const refs = [];
  for (const e of D.entries) refs.push((await addManualEntry(e)).ref);
  return refs;
}

async function seedEvents() {
  for (const e of D.events) {
    const key = `dummy#${e.summary}#${e.start.toISOString()}`;
    if (await CalEvent.exists({ key })) continue;
    const [ref] = await reserveRefs('V', 1);
    await CalEvent.create({ ...e, ref, key, uid: key });
  }
}

// Rows are inserted only when their natural key is new; the key fields come from the filter on insert.
const upsertAll = (Model, rows, keyOf) => Model.bulkWrite(rows.map((r) => {
  const filter = keyOf(r);
  const doc = Object.fromEntries(Object.entries(r).filter(([k]) => !(k in filter)));
  return { updateOne: { filter, update: { $setOnInsert: doc }, upsert: true } };
}));

// Writes JPEGs (EXIF dated, except the "guessed" one) under dataDir/dummy-photos/<folder>, then lets the real scanner import them.
async function seedPhotos(ctx) {
  const root = path.join(ctx.dataDir, 'dummy-photos');
  const byFile = new Map();
  for (const name of D.photoFolders) {
    const dir = path.join(root, slug(name));
    await fs.mkdir(dir, { recursive: true });
    for (const p of D.photos.filter((x) => x.folder === name)) {
      const target = path.join(dir, p.file);
      if (existsSync(target)) continue;
      const [r, g, b] = p.color;
      const image = sharp({ create: { width: 640, height: 480, channels: 3, background: { r, g, b } } }).jpeg();
      await (p.guessed ? image : image.withExif({ IFD2: { DateTimeOriginal: exifDate(p.takenAt) } })).toFile(target);
      if (p.guessed) await fs.utimes(target, p.takenAt, p.takenAt);
    }
    const real = await fs.realpath(dir);
    await PhotoFolder.updateOne({ path: real }, { $setOnInsert: { path: real } }, { upsert: true });
    await scanFolder(real, ctx);
    for (const photo of await Photo.find({ folder: real })) byFile.set(path.basename(photo.path), photo);
  }
  return byFile;
}

async function seedPeople(photosByFile) {
  const people = new Map();
  for (const name of D.people) people.set(name, await findOrCreatePerson(name));
  for (const label of D.unnamedGroups) {
    people.set(label, await Person.findOneAndUpdate({ normalized: `dummy:${label}` }, { $setOnInsert: { name: label, normalized: `dummy:${label}`, provisional: true } }, { upsert: true, returnDocument: 'after' }));
  }
  for (const t of D.faceTags) {
    const photo = photosByFile.get(t.photo);
    const person = people.get(t.person);
    if (!photo || !person || (await FaceTag.exists({ photo: photo._id, person: person._id }))) continue;
    await FaceTag.create({ photo: photo._id, person: person._id, source: t.source, confirmed: t.confirmed, box: [0.2, 0.2, 0.3, 0.3] });
    await Photo.updateOne({ _id: photo._id }, { taggedAt: new Date() });
  }
}

const refText = (text, refs) => text.replace(/\{E(\d+)\}/g, (_, n) => refs[Number(n) - 1] ?? `E${n}`);

async function seedReflectionsAndChat(refs) {
  for (const r of D.reflections) {
    const { kind, label, theme } = r;
    if (await Reflection.exists({ kind, label, theme })) continue;
    await Reflection.create({ ...r, contentMd: refText(r.contentMd, refs), stats: {}, periodStart: new Date(new Date().getFullYear(), 0, 1), periodEnd: new Date() });
  }
  if (!(await ChatMsg.exists({ content: D.chatMessages[0].content }))) {
    const start = Date.now() - D.chatMessages.length * 60_000;
    await ChatMsg.insertMany(D.chatMessages.map((m, i) => ({ ...m, content: refText(m.content, refs), citations: (m.citations || []).map((c) => refText(c, refs)), createdAt: new Date(start + i * 60_000) })));
  }
}

// Fills every collection. Returns how many rows each now holds, which the UI shows after loading.
export async function seedDummyData(ctx) {
  const refs = await seedEntries();
  await seedEvents();
  await upsertAll(Listening, D.listens, (r) => ({ key: `${r.ts.toISOString()}|${r.trackId}` }));
  await upsertAll(SearchQuery, D.searches, (r) => ({ key: `${r.ts.toISOString()}|${r.q}` }));
  if (!(await UsageSession.exists({ app: D.usageSessions[0].app, start: D.usageSessions[0].start }))) await UsageSession.insertMany(D.usageSessions);
  await upsertAll(Birthday, D.birthdays, (r) => ({ personName: r.personName, monthDay: r.monthDay }));
  await upsertAll(Reminder, D.reminders, (r) => ({ text: r.text }));
  await upsertAll(ImportLog, D.importLogs, (r) => ({ name: r.name, kind: r.kind }));
  await upsertAll(Plan, D.plans, (r) => ({ title: r.title }));
  await seedPeople(await seedPhotos(ctx));
  await seedReflectionsAndChat(refs);

  const models = { entries: Entry, events: CalEvent, listens: Listening, searches: SearchQuery, usageSessions: UsageSession, photoFolders: PhotoFolder, photos: Photo, people: Person, faceTags: FaceTag, birthdays: Birthday, reminders: Reminder, reflections: Reflection, chatMessages: ChatMsg, importLogs: ImportLog, plans: Plan };
  return Object.fromEntries(await Promise.all(Object.entries(models).map(async ([k, m]) => [k, await m.countDocuments()])));
}

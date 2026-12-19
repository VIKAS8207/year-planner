import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const { ObjectId, Mixed } = Schema.Types;

// Short, stable, human-citable ids: E12 (journal entry), V7 (calendar event).
const Counter = model('Counter', new Schema({ _id: String, n: { type: Number, default: 0 } }));
export async function reserveRefs(prefix, count) {
  if (!count) return [];
  const c = await Counter.findOneAndUpdate({ _id: prefix }, { $inc: { n: count } }, { upsert: true, returnDocument: 'after' });
  return Array.from({ length: count }, (_, i) => `${prefix}${c.n - count + i + 1}`);
}

// ---- v1: journal, calendar, reflections, chat ---------------------------
const entrySchema = new Schema({
  ref: { type: String, unique: true },
  hash: { type: String, unique: true },
  sourceType: String, // manual | markdown | text | dayone
  sourcePath: String,
  timestamp: { type: Date, index: true },
  title: String,
  body: String,
  tags: [String],
  meta: Mixed,
});
entrySchema.index({ title: 'text', body: 'text' }); // replaces SQLite FTS5
export const Entry = model('Entry', entrySchema);

const calEventSchema = new Schema({
  ref: { type: String, unique: true },
  key: { type: String, unique: true }, // uid#start, dedupes re-imports
  uid: String,
  calendarName: String,
  summary: String,
  description: String,
  location: String,
  start: { type: Date, index: true },
  end: Date,
  allDay: Boolean,
  attendees: [String],
});
calEventSchema.index({ start: 1, summary: 1 });
export const CalEvent = model('CalEvent', calEventSchema);

const reflectionSchema = new Schema({
  kind: String, // month | quarter | year | theme
  label: String, // 2026 | 2026-03 | 2026-Q2
  theme: { type: String, default: '' },
  periodStart: Date,
  periodEnd: Date,
  contentMd: String,
  stats: Mixed,
  provider: String,
  model: String,
  warnings: [String],
  stripped: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
});
reflectionSchema.index({ kind: 1, label: 1, theme: 1 }, { unique: true });
export const Reflection = model('Reflection', reflectionSchema);

export const ChatMsg = model('ChatMsg', new Schema({
  role: String,
  content: String,
  citations: [String],
  stripped: Number,
  createdAt: { type: Date, default: Date.now },
}));

export const ImportLog = model('ImportLog', new Schema({
  kind: String,
  name: String,
  entryCount: Number,
  eventCount: Number,
  listenCount: Number,
  searchCount: Number,
  skipped: Number,
  importedAt: { type: Date, default: Date.now },
}));

export const Setting = model('Setting', new Schema({ _id: String, value: Mixed }));

// ---- v2: music, searches, screen time -----------------------------------
export const Listening = model('Listening', new Schema({
  key: { type: String, unique: true }, // ts|trackId, dedupes re-imports
  ts: { type: Date, index: true }, // when the play ended
  track: String,
  artist: String,
  album: String,
  msPlayed: Number,
  trackId: String,
}));

export const SearchQuery = model('SearchQuery', new Schema({
  key: { type: String, unique: true },
  q: String,
  ts: { type: Date, index: true },
}));

const usageSessionSchema = new Schema({
  app: { type: String, index: true },
  title: String,
  start: { type: Date, index: true },
  end: Date,
});
usageSessionSchema.index({ app: 1, start: 1 });
export const UsageSession = model('UsageSession', usageSessionSchema);

// ---- v2: photos, people, birthdays, reminders ---------------------------
export const PhotoFolder = model('PhotoFolder', new Schema({
  path: { type: String, unique: true },
  geminiConsent: { type: Boolean, default: false },
  consentAt: Date,
  sentCount: { type: Number, default: 0 }, // thumbnails sent to Gemini, ever
  lastScan: Date,
}));

const photoSchema = new Schema({
  path: { type: String, unique: true },
  hash: { type: String, unique: true },
  folder: { type: String, index: true },
  takenAt: { type: Date, index: true },
  takenAtSource: { type: String, enum: ['exif', 'mtime'] },
  width: Number,
  height: Number,
  taggedAt: Date, // set once Gemini (or the user) has tagged it: never re-sent
});
photoSchema.index({ folder: 1, taggedAt: 1 });
export const Photo = model('Photo', photoSchema);

export const Person = model('Person', new Schema({
  name: String,
  normalized: { type: String, unique: true }, // lowercase name, or the cluster key while provisional
  provisional: { type: Boolean, default: false }, // an unnamed face cluster
}));

const faceTagSchema = new Schema({
  photo: { type: ObjectId, ref: 'Photo', index: true },
  person: { type: ObjectId, ref: 'Person', index: true },
  source: { type: String, enum: ['gemini', 'manual'] },
  confirmed: { type: Boolean, default: false },
  box: [Number], // normalised [x, y, w, h]
});
faceTagSchema.index({ photo: 1, person: 1 });
export const FaceTag = model('FaceTag', faceTagSchema);

const birthdaySchema = new Schema({
  personName: String,
  monthDay: String, // MM-DD
  source: { type: String, enum: ['calendar', 'manual'] },
});
birthdaySchema.index({ personName: 1, monthDay: 1 }, { unique: true });
export const Birthday = model('Birthday', birthdaySchema);

const reminderSchema = new Schema({
  text: String,
  dueAt: { type: Date, index: true },
  done: { type: Boolean, default: false },
  doneAt: Date,
  source: { type: String, enum: ['manual', 'suggestion'], default: 'manual' },
  link: { type: { type: String }, id: String },
  notify: { type: Boolean, default: true },
  notified: { type: Boolean, default: false },
  mirroredToApple: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});
reminderSchema.index({ done: 1, dueAt: 1 });
reminderSchema.index({ done: 1, notify: 1, notified: 1, dueAt: 1 });
export const Reminder = model('Reminder', reminderSchema);

// ---- v3: plans (drafted by the Ask box, saved only when the user says so) ---------------------------
const planStepSchema = new Schema({
  text: String,
  why: String,
  dueAt: Date,
  done: { type: Boolean, default: false },
  source: { type: String, enum: ['ai', 'manual'], default: 'ai' },
}, { _id: true });

export const Plan = model('Plan', new Schema({
  title: String,
  goal: String,
  rangeStart: Date,
  rangeEnd: Date,
  status: { type: String, enum: ['draft', 'active', 'done'], default: 'active' },
  steps: [planStepSchema],
  provider: String,
  model: String,
}, { timestamps: true }));

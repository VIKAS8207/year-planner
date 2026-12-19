import mongoose from 'mongoose';
const { Schema, model } = mongoose;

// Short, stable, human-citable ids: E12 (journal entry), V7 (calendar event).
const Counter = model('Counter', new Schema({ _id: String, n: { type: Number, default: 0 } }));
export async function reserveRefs(prefix, count) {
  if (!count) return [];
  const c = await Counter.findOneAndUpdate({ _id: prefix }, { $inc: { n: count } }, { upsert: true, returnDocument: 'after' });
  return Array.from({ length: count }, (_, i) => `${prefix}${c.n - count + i + 1}`);
}

const entrySchema = new Schema({
  ref: { type: String, unique: true },
  hash: { type: String, unique: true },
  sourceType: String, // manual | markdown | text | dayone
  sourcePath: String,
  timestamp: { type: Date, index: true },
  title: String,
  body: String,
  tags: [String],
  meta: Schema.Types.Mixed,
});
entrySchema.index({ title: 'text', body: 'text' }); // replaces SQLite FTS5
export const Entry = model('Entry', entrySchema);

export const CalEvent = model('CalEvent', new Schema({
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
}));

const reflectionSchema = new Schema({
  kind: String, // month | quarter | year | theme
  label: String, // 2026 | 2026-03 | 2026-Q2
  theme: { type: String, default: '' },
  periodStart: Date,
  periodEnd: Date,
  contentMd: String,
  stats: Schema.Types.Mixed,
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
  skipped: Number,
  importedAt: { type: Date, default: Date.now },
}));

export const Setting = model('Setting', new Schema({ _id: String, value: Schema.Types.Mixed }));

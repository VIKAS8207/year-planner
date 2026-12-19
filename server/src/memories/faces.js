import { FaceTag, Person, Photo } from '../models.js';

const bad = (message, status = 400) => Object.assign(new Error(message), { status });
export const normalizeName = (name) => name.trim().toLowerCase().replace(/\s+/g, ' ');
const isUnknown = (label) => /^unknown/i.test(label);

export async function findOrCreatePerson(name) {
  const normalized = normalizeName(name);
  if (!normalized) throw bad('Name is empty');
  return Person.findOneAndUpdate({ normalized }, { $setOnInsert: { name: name.trim(), normalized, provisional: false } }, { upsert: true, returnDocument: 'after' });
}

// An unnamed cluster ("these faces are the same person"); naming it later applies to all of its photos.
async function clusterPerson(cluster, label) {
  return Person.findOneAndUpdate({ normalized: cluster }, { $setOnInsert: { name: label, normalized: cluster, provisional: true } }, { upsert: true, returnDocument: 'after' });
}

// Store Gemini's faces for one photo. Tags start unconfirmed: the user is the source of truth.
export async function recordFaces(photo, faces, clusterPrefix) {
  if (faces.length) {
    const personCache = new Map();
    const docs = [];
    for (const { label, box } of faces) {
      const unknown = isUnknown(label);
      const cacheKey = unknown ? `cluster:${clusterPrefix}:${label.toLowerCase()}` : `name:${normalizeName(label)}`;
      let person = personCache.get(cacheKey);
      if (!person) {
        person = unknown ? await clusterPerson(`${clusterPrefix}:${label.toLowerCase()}`, label) : await findOrCreatePerson(label);
        personCache.set(cacheKey, person);
      }
      docs.push({ photo: photo._id, person: person._id, source: 'gemini', confirmed: false, box });
    }
    await FaceTag.insertMany(docs);
  }
  await Photo.updateOne({ _id: photo._id }, { taggedAt: new Date() });
}

// Manual path, always available: name a person on a photo (optionally with a box).
export async function tagManually(photoId, name, box = []) {
  if (!(await Photo.exists({ _id: photoId }))) throw bad('Photo not found', 404);
  const person = await findOrCreatePerson(name);
  const tag = await FaceTag.create({ photo: photoId, person: person._id, source: 'manual', confirmed: true, box });
  await Photo.updateOne({ _id: photoId }, { taggedAt: new Date() });
  return tag;
}

// Naming a cluster renames it; if that name already exists, the clusters merge.
export async function renamePerson(id, name) {
  const person = await Person.findById(id);
  if (!person) throw bad('Person not found', 404);
  const normalized = normalizeName(name);
  if (!normalized) throw bad('Name is empty');
  const existing = await Person.findOne({ normalized, _id: { $ne: person._id } });
  if (existing) {
    await FaceTag.updateMany({ person: person._id }, { person: existing._id, confirmed: true });
    await person.deleteOne();
    return existing;
  }
  Object.assign(person, { name: name.trim(), normalized, provisional: false });
  await person.save();
  await FaceTag.updateMany({ person: person._id }, { confirmed: true });
  return person;
}

export async function deletePerson(id) {
  await FaceTag.deleteMany({ person: id });
  await Person.deleteOne({ _id: id });
}

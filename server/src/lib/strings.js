// Shared string sanitisation and identifier validation helpers.
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/g;
const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

export const cleanText = (value, max = Infinity) => String(value ?? '').replace(CONTROL_CHARS, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
export const normalizeKey = (value) => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
export const isObjectId = (id) => OBJECT_ID_RE.test(String(id ?? ''));
export const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;

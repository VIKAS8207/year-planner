export const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const containsRe = (s) => new RegExp(escapeRegex(s), 'i');

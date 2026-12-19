// Deterministic monotonic IDs for UI keys and toast items (avoids Math.random()).
let seq = 0;
export const nextId = (prefix = 'id') => `${prefix}-${++seq}`;

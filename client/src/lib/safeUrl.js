// Allow internal cite: links and safe web/relative URLs only; block javascript:/data: injection.
export function safeUrlTransform(url) {
  const value = String(url ?? '').trim();
  if (!value) return '';
  if (value.startsWith('cite:') || value.startsWith('#') || value.startsWith('/') || value.startsWith('./') || value.startsWith('../')) return value;
  try {
    const parsed = new URL(value);
    return ['http:', 'https:', 'mailto:'].includes(parsed.protocol) ? value : '';
  } catch {
    return '';
  }
}

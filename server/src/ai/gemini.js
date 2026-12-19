// Gemini vision client for face tagging. Only ever receives downscaled, metadata-free thumbnails.
export const BATCH_SIZE = 20;

const PROMPT = `You detect faces in photos. For each image (identified by its "Image id"), return every clearly visible face.
Reply with strict JSON only: {"images":[{"id":"<image id>","faces":[{"box":[x,y,w,h],"label":"<label>"}]}]}
- box: normalised 0..1, top-left origin, width and height.
- label: a first name ONLY if the name is written in the image (caption, name tag). Otherwise "unknown#N", reusing the same N for the same person across images in this request.
Do not guess identities. Skip faces that are tiny or hidden.`;

const clamp01 = (n) => Math.min(1, Math.max(0, Number(n)));

// Validate the model's JSON: drop unknown ids, malformed boxes and over-long labels.
export function parseFaces(text, validIds) {
  const parsed = JSON.parse(text);
  const out = new Map();
  for (const img of parsed.images || []) {
    if (!validIds.has(String(img.id))) continue;
    const faces = (img.faces || [])
      .filter((f) => Array.isArray(f.box) && f.box.length === 4 && f.box.every((n) => Number.isFinite(Number(n))))
      .map((f) => ({ box: f.box.map(clamp01), label: typeof f.label === 'string' && f.label.trim() && f.label.length <= 40 ? f.label.trim() : 'unknown#1' }));
    out.set(String(img.id), faces);
  }
  return out;
}

const REQUEST_TIMEOUT_MS = 60_000;

// images: [{ id, data: Buffer (JPEG) }], at most BATCH_SIZE. Returns Map(id -> faces[]).
export async function detectFaces({ apiKey, model, images, fetchImpl = fetch }) {
  if (!apiKey) throw Object.assign(new Error('No Gemini API key. Add one in Settings (or set GEMINI_API_KEY).'), { status: 400 });
  if (images.length > BATCH_SIZE) throw new Error(`At most ${BATCH_SIZE} images per Gemini call`);
  const parts = [{ text: PROMPT }, ...images.flatMap((img) => [{ text: `Image id: ${img.id}` }, { inlineData: { mimeType: 'image/jpeg', data: img.data.toString('base64') } }])];
  const res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(`Gemini returned ${res.status}: ${body.error?.message || 'request failed'}`), { status: 502 });
  const text = body.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('');
  if (!text) throw Object.assign(new Error('Gemini returned no content'), { status: 502 });
  return parseFaces(text, new Set(images.map((i) => i.id)));
}

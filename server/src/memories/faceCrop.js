import sharp from 'sharp';

export const FACE_SIZE = 192; // px, square avatar
const PADDING = 0.45; // extra context around the detected face, as a fraction of its size

// A tagged face box is normalised [x, y, w, h]. Returns a padded, in-bounds square in pixels, or null when there is no usable box.
export function cropRegion(box, width, height, padding = PADDING) {
  if (!Array.isArray(box) || box.length !== 4 || !box.every(Number.isFinite) || !width || !height) return null;
  const [x, y, w, h] = box;
  if (w <= 0 || h <= 0) return null;
  const side = Math.min(Math.max(w * width, h * height) * (1 + padding * 2), width, height);
  const cx = (x + w / 2) * width, cy = (y + h / 2) * height;
  const left = Math.min(Math.max(cx - side / 2, 0), width - side);
  const top = Math.min(Math.max(cy - side / 2, 0), height - side);
  return { left: Math.round(left), top: Math.round(top), width: Math.round(side), height: Math.round(side) };
}

// Square JPEG of one face cut from a thumbnail file; without a box, a centred square of the whole picture.
export async function faceAvatar(thumbFile, box) {
  const image = sharp(thumbFile);
  const { width, height } = await image.metadata();
  const region = cropRegion(box, width, height);
  return (region ? image.extract(region) : image).resize(FACE_SIZE, FACE_SIZE, { fit: 'cover' }).jpeg({ quality: 82 }).toBuffer();
}

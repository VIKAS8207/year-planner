import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { cropRegion, faceAvatar, FACE_SIZE } from '../src/memories/faceCrop.js';

test('cropRegion returns a padded square centred on the face', () => {
  const r = cropRegion([0.4, 0.4, 0.2, 0.2], 1000, 1000, 0.5);
  assert.deepEqual(r, { left: 300, top: 300, width: 400, height: 400 });
});

test('cropRegion stays inside the picture, even for a face at the edge', () => {
  const r = cropRegion([0, 0, 0.3, 0.3], 800, 600);
  assert.ok(r.left >= 0 && r.top >= 0 && r.left + r.width <= 800 && r.top + r.height <= 600);
  assert.equal(r.width, r.height);
});

test('cropRegion refuses unusable boxes', () => {
  for (const bad of [undefined, [], [0, 0, 0, 0.5], [0.1, 0.1, NaN, 0.2], [1, 2, 3]]) assert.equal(cropRegion(bad, 100, 100), null);
});

test('faceAvatar makes a fixed-size square JPEG, with or without a box', async () => {
  const src = await sharp({ create: { width: 640, height: 480, channels: 3, background: '#c33' } }).jpeg().toBuffer();
  for (const box of [[0.3, 0.3, 0.2, 0.3], undefined]) {
    const meta = await sharp(await faceAvatar(src, box)).metadata();
    assert.deepEqual([meta.format, meta.width, meta.height], ['jpeg', FACE_SIZE, FACE_SIZE]);
  }
});

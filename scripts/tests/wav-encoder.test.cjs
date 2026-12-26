const assert = require('node:assert/strict');
const test = require('node:test');
const loadTypeScriptModule = require('./load-typescript-module.cjs');
const { WAV_HEADER_BYTES, encodePcm24Wav } = loadTypeScriptModule('../../src/app/services/wav-encoder.ts');

test('encodes a mono 24-bit little-endian PCM WAV header and samples', () => {
  const wav = encodePcm24Wav([new Float32Array([-1, 0, 1])], 44_100);
  const view = new DataView(wav);
  const bytes = new Uint8Array(wav);
  const readText = (offset, length) => String.fromCharCode(...bytes.slice(offset, offset + length));

  assert.equal(wav.byteLength, WAV_HEADER_BYTES + 9);
  assert.equal(readText(0, 4), 'RIFF');
  assert.equal(view.getUint32(4, true), 45);
  assert.equal(readText(8, 4), 'WAVE');
  assert.equal(readText(12, 4), 'fmt ');
  assert.equal(view.getUint16(20, true), 1);
  assert.equal(view.getUint16(22, true), 1);
  assert.equal(view.getUint32(24, true), 44_100);
  assert.equal(view.getUint32(28, true), 132_300);
  assert.equal(view.getUint16(32, true), 3);
  assert.equal(view.getUint16(34, true), 24);
  assert.equal(readText(36, 4), 'data');
  assert.equal(view.getUint32(40, true), 9);
  assert.deepEqual(Array.from(bytes.slice(WAV_HEADER_BYTES)), [0, 0, 128, 0, 0, 0, 255, 255, 127]);
});

test('clamps out-of-range and non-finite samples', () => {
  const wav = encodePcm24Wav([new Float32Array([-1.5, 0.5, 1.5, Number.NaN])], 48_000);
  const bytes = new Uint8Array(wav).slice(WAV_HEADER_BYTES);

  assert.deepEqual(Array.from(bytes), [
    0, 0, 128,
    0, 0, 64,
    255, 255, 127,
    0, 0, 0,
  ]);
});

test('encodes an empty recording without hanging or writing sample data', () => {
  const wav = encodePcm24Wav([], 48_000);
  const view = new DataView(wav);

  assert.equal(wav.byteLength, WAV_HEADER_BYTES);
  assert.equal(view.getUint32(4, true), 36);
  assert.equal(view.getUint32(40, true), 0);
});

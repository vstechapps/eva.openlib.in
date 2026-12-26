export const WAV_HEADER_BYTES = 44;

export function encodePcm24Wav(chunks: readonly Float32Array[], sampleRate: number): ArrayBuffer {
  if (!Number.isInteger(sampleRate) || sampleRate <= 0) {
    throw new Error('A valid sample rate is required to encode audio.');
  }

  const sampleCount = chunks.reduce((count, chunk) => count + chunk.length, 0);
  const dataBytes = sampleCount * 3;
  const buffer = new ArrayBuffer(WAV_HEADER_BYTES + dataBytes);
  const view = new DataView(buffer);
  const writeText = (offset: number, text: string): void => {
    for (let index = 0; index < text.length; index += 1) {
      view.setUint8(offset + index, text.charCodeAt(index));
    }
  };

  writeText(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 3, true);
  view.setUint16(32, 3, true);
  view.setUint16(34, 24, true);
  writeText(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = WAV_HEADER_BYTES;
  for (const chunk of chunks) {
    for (const sample of chunk) {
      const bounded = Number.isFinite(sample) ? Math.max(-1, Math.min(1, sample)) : 0;
      const pcm = bounded < 0 ? Math.round(bounded * 0x800000) : Math.round(bounded * 0x7fffff);
      view.setUint8(offset, pcm & 0xff);
      view.setUint8(offset + 1, (pcm >> 8) & 0xff);
      view.setUint8(offset + 2, (pcm >> 16) & 0xff);
      offset += 3;
    }
  }

  return buffer;
}

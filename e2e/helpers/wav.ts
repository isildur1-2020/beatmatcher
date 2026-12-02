/**
 * Generates a small mono 16-bit WAV "drum loop": a kick-like click on every beat.
 * Used so the E2E tests do not depend on the internet or on copyrighted audio.
 */
export function clickLoopWav(bpm: number, beats = 8, sampleRate = 22_050): Buffer {
  const seconds = (beats * 60) / bpm;
  const length = Math.round(seconds * sampleRate);
  const samples = new Int16Array(length);
  const clickLength = Math.round(0.05 * sampleRate);
  for (let beat = 0; beat < beats; beat++) {
    const start = Math.round(((beat * 60) / bpm) * sampleRate);
    for (let i = 0; i < clickLength && start + i < length; i++) {
      const t = i / sampleRate;
      const envelope = Math.exp(-t / 0.012);
      samples[start + i] = Math.round(Math.sin(2 * Math.PI * 70 * t) * envelope * 28_000);
    }
  }

  const header = Buffer.alloc(44);
  const dataSize = samples.length * 2;
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28); // byte rate
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, Buffer.from(samples.buffer)]);
}

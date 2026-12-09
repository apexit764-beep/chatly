/**
 * Demo only: builds a WAV that stands in for a call recording (on staging the file comes from the
 * provider). Two alternating "voices" — short tone bursts with pauses — at 8 kHz mono, so even a
 * long call stays a small file.
 */
export function demoRecordingWav(seconds: number, seed = 1): Blob {
  const rate = 8000;
  const n = Math.max(1, Math.round(seconds * rate));
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string): void => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  str(0, 'RIFF');
  v.setUint32(4, 36 + n * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, n * 2, true);

  let r = seed * 9301 + 49297;
  const rnd = (): number => {
    r = (r * 9301 + 49297) % 233280;
    return r / 233280;
  };
  let i = 0;
  let speaker = 0;
  while (i < n) {
    const talk = Math.round((1.2 + rnd() * 2.5) * rate);
    const base = speaker ? 190 : 120;
    for (let k = 0; k < talk && i < n; k++, i++) {
      const t = i / rate;
      const syllable = 0.5 + 0.5 * Math.sin(2 * Math.PI * 4 * t);
      const f = base * (1 + 0.15 * Math.sin(2 * Math.PI * 0.7 * t));
      const s = (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(4 * Math.PI * f * t)) * syllable * 0.25;
      v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true);
    }
    const pause = Math.round((0.3 + rnd() * 0.6) * rate);
    i += pause;
    speaker = 1 - speaker;
  }
  return new Blob([buf], { type: 'audio/wav' });
}

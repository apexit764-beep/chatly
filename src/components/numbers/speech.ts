/**
 * How the demo speaks a voice menu or the assistant: always in «بلال» (Bilal A, ElevenLabs).
 * Every line the demo can say is recorded in public/voices/bilal/<djb2(text)>.mp3, whole or sentence
 * by sentence. Text a client writes themselves has no recording in the demo, so it is shown but not
 * spoken (live calls synthesise it in the same voice). No other voice is ever used.
 */

/** Recorded lines (djb2 of the exact text). */
const RECORDED = new Set(["239e8b34", "9b77b01f", "10271c8b", "99b88e2", "502aeb", "98f9d9cc", "39a414d6", "2feb535e", "2e2a9889", "3d2c0e8c", "50d44dd7", "24575881", "da8bb3bd", "4d24ba70", "1ead603d", "f1312e73", "703c4c95", "ee0bc6b1", "a6e14a47", "424cda0c", "ec2daed4", "5bbf49b8", "c8b5ab32", "b031621d", "b0a2ad9b", "945d0e5f", "a45b1541", "32cd98d6", "4eab7796", "351ff14d", "ead5497c", "a4049174", "66600748", "1fca03a0", "41afc9e6", "3f7f53a2", "b7dc1085", "1ead16eb", "503e343f", "a3596f24", "88b5ff26", "82e81e98", "39aa4a37", "a0e44594", "1f62a6f", "e06aa0ce", "3f0f8ca7", "7b7dc506", "c41964a2", "79d31a08", "5a5a3f6a", "c53dc380"]);

export function textKey(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(16);
}

/** The recorded clips that say `text`: the whole line if recorded, else each recorded sentence. */
function clips(text: string): string[] {
  const whole = textKey(text.trim());
  if (RECORDED.has(whole)) return [whole];
  const parts = (text.match(/[^.؟!?]+[.؟!?]*/g) ?? []).map((s) => s.trim()).filter(Boolean);
  return parts.map(textKey).filter((k) => RECORDED.has(k));
}

let queue: { key: string; onEnd?: () => void }[] = [];
let current: HTMLAudioElement | null = null;
let busy = false;

function next(): void {
  const item = queue.shift();
  if (!item) { busy = false; return; }
  busy = true;
  const a = new Audio(`/voices/bilal/${item.key}.mp3`);
  current = a;
  const done = (): void => { if (current !== a) return; current = null; item.onEnd?.(); next(); };
  a.onended = done;
  a.onerror = done;
  a.play().catch(done);
}

/** Says `text` in Bilal's voice after anything already queued; `onEnd` runs when it is done. */
export function speak(text: string, _voice?: string, onEnd?: () => void): void {
  const keys = clips(text);
  if (!keys.length) { onEnd?.(); return; }
  keys.forEach((key, i) => queue.push({ key, onEnd: i === keys.length - 1 ? onEnd : undefined }));
  if (!busy) next();
}

/** Stops speaking and drops what's queued. */
export function stopSpeaking(): void {
  queue = [];
  busy = false;
  if (current) { current.onended = null; current.onerror = null; current.pause(); current = null; }
}

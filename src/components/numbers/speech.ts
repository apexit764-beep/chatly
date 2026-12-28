/**
 * How the demo speaks a voice menu or the assistant. «بلال» (Bilal A) lines that were recorded with
 * ElevenLabs play from /voices/bilal/<hash>.mp3; any other text (or voice) falls back to the browser.
 * Live calls play the menu's own TTS audio from the voice provider.
 */
import { VOICE_AI } from '@/store/useNumbersStore';

/** Lines recorded in Bilal's voice (djb2 of the exact text). */
const RECORDED = new Set(["9b77b01f", "10271c8b", "99b88e2", "502aeb", "98f9d9cc", "39a414d6", "2feb535e", "2e2a9889", "3d2c0e8c", "50d44dd7", "24575881", "da8bb3bd"]);

export function textKey(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(16);
}

let queue: { text: string; voice: string; onEnd?: () => void }[] = [];
let current: HTMLAudioElement | null = null;
let busy = false;

function browserSay(text: string, voice: string, done: () => void): void {
  const synth = window.speechSynthesis;
  if (!synth) return done();
  const v = VOICE_AI.voices.find((x) => x.id === voice);
  const u = new SpeechSynthesisUtterance(text);
  u.lang = v?.dialect === 'egyptian' ? 'ar-EG' : 'ar-SA';
  const ar = synth.getVoices().find((x) => x.lang.startsWith('ar'));
  if (ar) u.voice = ar;
  u.pitch = v?.gender === 'male' ? 0.75 : 1.15;
  u.onend = done;
  u.onerror = done;
  synth.speak(u);
}

function next(): void {
  const item = queue.shift();
  if (!item) { busy = false; return; }
  busy = true;
  const done = (): void => { current = null; item.onEnd?.(); next(); };
  const key = textKey(item.text.trim());
  if (item.voice === 'v_bilal' && RECORDED.has(key)) {
    const a = new Audio(`/voices/bilal/${key}.mp3`);
    current = a;
    a.onended = done;
    a.onerror = () => { current = null; browserSay(item.text, item.voice, () => { item.onEnd?.(); next(); }); };
    a.play().catch(() => a.onerror?.(new Event('error')));
    return;
  }
  browserSay(item.text, item.voice, done);
}

/** Says `text` after anything already queued. */
export function speak(text: string, voice: string, onEnd?: () => void): void {
  if (!text.trim()) return;
  queue.push({ text, voice, onEnd });
  if (!busy) next();
}

/** Stops speaking and drops what's queued. */
export function stopSpeaking(): void {
  queue = [];
  busy = false;
  if (current) { current.onended = null; current.onerror = null; current.pause(); current = null; }
  try { window.speechSynthesis?.cancel(); } catch { /* none */ }
}

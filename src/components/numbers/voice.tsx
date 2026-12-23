import { useEffect, useState } from 'react';
import { Check, Pause, Play } from 'lucide-react';
import { DIALECT_LABEL, VOICE_AI, voicesFor, type VoiceAvailability, type VoiceDialect } from '@/store/useNumbersStore';
import { useUIStore } from '@/store/useUIStore';
import { cn } from '@/utils/cn';

/** The admin may switch the voice assistant off; the demo reads `?ai=plan|off|suspended`. */
export function voiceAvailability(): VoiceAvailability {
  const q = new URLSearchParams(window.location.search).get('ai');
  return q === 'plan' || q === 'off' || q === 'suspended' ? q : VOICE_AI.availability;
}

export const VOICE_BLOCKED: Record<Exclude<VoiceAvailability, 'available'>, { title: string; text: string }> = {
  plan: { title: 'المساعد الصوتي غير متاح في باقتك', text: 'رقّ باقتك لتفعيل المساعد الصوتي بالذكاء الاصطناعي على أرقامك.' },
  off: { title: 'المساعد الصوتي غير متاح حاليًا', text: 'الخدمة متوقفة مؤقتًا، والمكالمات على أرقامك ترن عند الموظف الاحتياطي لكل رقم.' },
  suspended: { title: 'أوقفته الإدارة', text: 'أوقفت إدارة Qhub المساعد الصوتي لحسابك، والمكالمات ترن عند الموظف الاحتياطي لكل رقم. تواصل مع الدعم لإعادة تفعيله.' },
};

/** Plays the voice's sample greeting. The demo speaks it with the browser; the real sample is the admin's recorded one. */
export function useVoiceSample(): { playing: string | null; play: (voiceId: string, text: string) => void } {
  const [playing, setPlaying] = useState<string | null>(null);
  const showToast = useUIStore((s) => s.showToast);
  useEffect(() => () => { try { window.speechSynthesis?.cancel(); } catch { /* none */ } }, []);
  const play = (voiceId: string, text: string): void => {
    const synth = window.speechSynthesis;
    if (playing === voiceId) { synth?.cancel(); setPlaying(null); return; }
    const v = VOICE_AI.voices.find((x) => x.id === voiceId);
    if (!synth || !v) { showToast('العيّنة غير متاحة في هذا المتصفح', 'error'); return; }
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = v.dialect === 'egyptian' ? 'ar-EG' : 'ar-SA';
    const ar = synth.getVoices().find((x) => x.lang.startsWith('ar'));
    if (ar) u.voice = ar;
    u.pitch = v.gender === 'female' ? 1.25 : 0.75;
    u.onend = () => setPlaying(null);
    u.onerror = () => setPlaying(null);
    setPlaying(voiceId);
    synth.speak(u);
  };
  return { playing, play };
}

/** Dialect chips + the admin-approved voices for it, each with a ▶ sample. Shared by the voice assistant and IVR menus. */
export function VoicePicker({
  dialect,
  voice,
  sampleText,
  disabled,
  onChange,
}: {
  dialect: VoiceDialect;
  voice: string;
  sampleText: string;
  disabled?: boolean;
  onChange: (v: { dialect: VoiceDialect; voice: string }) => void;
}): JSX.Element {
  const sample = useVoiceSample();
  return (
    <div className="space-y-3">
      <div>
        <p className="text-small font-medium mb-1.5">اللهجة</p>
        <div className="flex flex-wrap gap-1.5">
          {VOICE_AI.dialects.map((d) => (
            <button
              key={d}
              type="button"
              disabled={disabled}
              onClick={() => onChange({ dialect: d, voice: voicesFor(d).some((v) => v.id === voice) ? voice : (voicesFor(d).find((v) => v.isDefault) ?? voicesFor(d)[0])?.id ?? '' })}
              className={cn('rounded-full border px-3 py-1 text-small font-medium', dialect === d ? 'border-primary bg-primary/10 text-primary' : 'border-border-light dark:border-border-dark hover:border-primary/40')}
            >
              {DIALECT_LABEL[d]}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="text-small font-medium mb-1.5">الصوت</p>
        <div className="grid grid-cols-2 gap-2">
          {voicesFor(dialect).map((v) => {
            const on = voice === v.id;
            return (
              <div
                key={v.id}
                role="radio"
                aria-checked={on}
                tabIndex={0}
                onClick={() => !disabled && onChange({ dialect, voice: v.id })}
                onKeyDown={(e) => { if (!disabled && (e.key === 'Enter' || e.key === ' ')) onChange({ dialect, voice: v.id }); }}
                className={cn('flex items-center gap-2.5 rounded-xl border p-2.5', !disabled && 'cursor-pointer', on ? 'border-primary bg-primary/5 ring-1 ring-primary/30' : 'border-border-light dark:border-border-dark hover:border-primary/40')}
              >
                <button
                  type="button"
                  aria-label={sample.playing === v.id ? 'إيقاف العيّنة' : `استمع إلى ${v.name}`}
                  onClick={(e) => { e.stopPropagation(); sample.play(v.id, sampleText || 'أهلًا بك، يسعدنا اتصالك.'); }}
                  className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-violet-500/10 text-violet-600 hover:bg-violet-500/20"
                >
                  {sample.playing === v.id ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
                <span className="min-w-0">
                  <span className="block text-small font-semibold">{v.name}</span>
                  <span className="block text-[11.5px] text-muted-light dark:text-muted-dark">
                    {v.gender === 'female' ? 'صوت نسائي' : 'صوت رجالي'}{v.isDefault ? ' · افتراضي' : ''}
                  </span>
                </span>
                {on && <Check className="ms-auto h-4 w-4 flex-none text-primary" />}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

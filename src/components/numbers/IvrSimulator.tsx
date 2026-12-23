import { useEffect, useRef, useState } from 'react';
import { Mic, Moon, Phone, PhoneOff, Square, Volume2, VolumeX } from 'lucide-react';
import { useDataStore } from '@/store/useDataStore';
import { useNumbersStore, VOICE_AI } from '@/store/useNumbersStore';
import { spokenMenu, type IvrMenu, type IvrOption, type IvrTarget } from '@/utils/ivr';
import { useTargetName } from '@/components/numbers/ivrShared';
import { cn } from '@/utils/cn';

type Line = { who: 'menu' | 'caller' | 'system'; text: string };
type Phase = 'idle' | 'menu' | 'recording' | 'ended';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

/**
 * «جرّب القائمة» — a phone that plays the menu and reacts to the keypad, so the client hears the
 * caller's path before going live. Demo: the browser speaks; live calls use the menu's TTS audio.
 */
export function IvrSimulator({ menu, compact = false }: { menu: IvrMenu; compact?: boolean }): JSX.Element {
  const name = useTargetName(menu.submenus);
  const departments = useDataStore((s) => s.departments);
  const voiceGreeting = useNumbersStore((s) => s.voiceAgent.greeting);
  const [phase, setPhase] = useState<Phase>('idle');
  const [lines, setLines] = useState<Line[]>([]);
  const [sub, setSub] = useState<string | null>(null);
  const [misses, setMisses] = useState(0);
  const [afterHours, setAfterHours] = useState(false);
  const [sound, setSound] = useState(true);
  const list = useRef<HTMLDivElement | null>(null);

  useEffect(() => () => { try { window.speechSynthesis?.cancel(); } catch { /* none */ } }, []);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }); }, [lines]);
  // Editing the menu restarts the test, so it never plays an old version.
  useEffect(() => { hangUp(true); }, [menu]); // eslint-disable-line react-hooks/exhaustive-deps

  const speak = (text: string): void => {
    if (!sound) return;
    const synth = window.speechSynthesis;
    if (!synth) return;
    const v = VOICE_AI.voices.find((x) => x.id === menu.voice);
    const u = new SpeechSynthesisUtterance(text);
    u.lang = v?.dialect === 'egyptian' ? 'ar-EG' : 'ar-SA';
    const ar = synth.getVoices().find((x) => x.lang.startsWith('ar'));
    if (ar) u.voice = ar;
    u.pitch = v?.gender === 'female' ? 1.25 : 0.75;
    synth.speak(u);
  };
  const say = (text: string): void => {
    setLines((l) => [...l, { who: 'menu', text }]);
    speak(text);
  };
  const note = (text: string): void => setLines((l) => [...l, { who: 'system', text }]);
  const current = (): { prompt: string; options: IvrOption[] } => {
    const s = menu.submenus.find((x) => x.id === sub);
    return s ? { prompt: s.prompt, options: s.options } : { prompt: menu.greeting, options: menu.options };
  };

  const go = (t: IvrTarget): void => {
    switch (t.kind) {
      case 'submenu': {
        const s = menu.submenus.find((x) => x.id === t.id);
        if (!s) return note('القائمة الفرعية غير موجودة');
        setSub(s.id);
        setMisses(0);
        say(spokenMenu(s.prompt, s.options));
        return;
      }
      case 'repeat': {
        const c = current();
        say(spokenMenu(c.prompt, c.options));
        return;
      }
      case 'voicemail':
        say(menu.voicemail.greeting);
        note(`🔴 يسجّل المتصل رسالته — حتى ${Math.round(menu.voicemail.maxSec / 60)} د`);
        setPhase('recording');
        return;
      case 'message':
        say(t.text ?? '');
        end('انتهت المكالمة بعد الرسالة');
        return;
      case 'ai_voice':
        note('يرد المساعد الصوتي (AI) على المتصل');
        say(voiceGreeting);
        end('المحادثة مع المساعد الصوتي — جرّبها كاملة من تاب «المساعد الصوتي»');
        return;
      case 'ai_agent':
        note(`يرد ${name(t)} صوتيًا، بتعليماته ومعرفته`);
        end('ترد بصوت القائمة، وتُحسب دقيقة المساعد الصوتي');
        return;
      case 'external':
        end(`تتحوّل المكالمة إلى ${t.phone} — تُحسب دقائق التحويل كمكالمة صادرة`);
        return;
      default:
        end(`ترن المكالمة عند ${name(t)}`);
    }
  };
  const end = (why: string): void => {
    note(why);
    setPhase('ended');
  };

  const start = (): void => {
    try { window.speechSynthesis?.cancel(); } catch { /* none */ }
    setLines([]);
    setSub(null);
    setMisses(0);
    setPhase('menu');
    if (menu.hours !== 'always' && afterHours) {
      setTimeout(() => {
        if (menu.afterHoursText.trim()) say(menu.afterHoursText);
        go(menu.afterHours);
      }, 0);
      return;
    }
    setTimeout(() => say(spokenMenu(menu.greeting, menu.options)), 0);
  };
  const hangUp = (silent = false): void => {
    try { window.speechSynthesis?.cancel(); } catch { /* none */ }
    if (silent) {
      setPhase('idle');
      setLines([]);
      return;
    }
    if (phase === 'recording') {
      const dep = departments.find((d) => d.id === menu.voicemail.departmentId)?.name ?? '—';
      note(`تم حفظ الرسالة — تصل إلى قسم ${dep}${menu.voicemail.transcribe ? ' مع نصها مكتوبًا' : ''}`);
    }
    setPhase('ended');
  };
  const miss = (why: string): void => {
    const n = misses + 1;
    setMisses(n);
    if (n > menu.repeats) {
      note(`${why} — بعد ${menu.repeats} ${menu.repeats === 1 ? 'إعادة' : 'إعادات'} تتحوّل المكالمة`);
      go(menu.fallback);
      return;
    }
    const c = current();
    say(`${why}. ${spokenMenu('', c.options)}`);
  };
  const press = (key: string): void => {
    if (phase !== 'menu') return;
    try { window.speechSynthesis?.cancel(); } catch { /* none */ }
    setLines((l) => [...l, { who: 'caller', text: `ضغط ${key}` }]);
    const opt = current().options.find((o) => o.digit === key);
    if (!opt) return miss('اختيار غير صحيح');
    setMisses(0);
    go(opt.target);
  };

  return (
    <div className={cn('mx-auto w-full rounded-[2rem] border-[6px] border-slate-800 bg-slate-900 text-white shadow-xl overflow-hidden', compact ? 'max-w-[300px]' : 'max-w-[320px]')}>
      <div className="px-4 pt-4 pb-3 text-center">
        <p className="text-[11px] opacity-60">{phase === 'idle' ? 'جرّب القائمة' : phase === 'ended' ? 'انتهت المكالمة' : phase === 'recording' ? 'جارٍ تسجيل الرسالة' : 'مكالمة جارية'}</p>
        <p className="text-body font-bold mt-0.5 truncate">{menu.name || 'قائمة بدون اسم'}</p>
        <div className="mt-2 flex items-center justify-center gap-2">
          {menu.hours !== 'always' && (
            <button
              type="button"
              onClick={() => setAfterHours((v) => !v)}
              disabled={phase === 'menu' || phase === 'recording'}
              className={cn('h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 ring-1', afterHours ? 'bg-amber-400/20 text-amber-200 ring-amber-300/40' : 'bg-white/10 ring-white/15 text-white/80')}
              style={{ color: afterHours ? undefined : '#fff' }}
            >
              <Moon className="h-3 w-3" /> {afterHours ? 'خارج مواعيد العمل' : 'داخل مواعيد العمل'}
            </button>
          )}
          <button
            type="button"
            onClick={() => { setSound((v) => !v); try { window.speechSynthesis?.cancel(); } catch { /* none */ } }}
            aria-label={sound ? 'كتم الصوت' : 'تشغيل الصوت'}
            className="h-7 w-7 rounded-full bg-white/10 ring-1 ring-white/15 inline-flex items-center justify-center"
            style={{ color: '#fff' }}
          >
            {sound ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
      <div ref={list} className={cn('mx-3 rounded-2xl bg-white/5 p-2.5 space-y-1.5 overflow-y-auto text-[12.5px] leading-relaxed', compact ? 'h-40' : 'h-48')}>
        {lines.length === 0 && <p className="text-center text-white/50 pt-14">اضغط «اتصال» لتسمع القائمة كما يسمعها المتصل.</p>}
        {lines.map((l, i) => (
          <p
            key={i}
            className={cn(
              'rounded-xl px-2.5 py-1.5 w-fit max-w-[92%]',
              l.who === 'menu' && 'bg-white/10',
              l.who === 'caller' && 'ms-auto bg-primary/80 font-semibold',
              l.who === 'system' && 'mx-auto bg-transparent text-amber-200 text-[11.5px] text-center',
            )}
          >
            {l.text}
          </p>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2 px-6 pt-3">
        {KEYS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            disabled={phase !== 'menu'}
            className="h-11 rounded-full bg-white/10 hover:bg-white/20 text-lg font-bold disabled:opacity-40 tabular-nums"
            style={{ color: '#fff' }}
          >
            {k}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-center gap-3 px-4 py-4">
        {phase === 'menu' && (
          <button type="button" onClick={() => miss('لم نستلم اختيارك')} className="h-9 px-3 rounded-full bg-white/10 text-[11.5px] font-semibold" style={{ color: '#fff' }}>
            لا تضغط شيئًا ({menu.waitSec} ث)
          </button>
        )}
        {phase === 'recording' && (
          <span className="inline-flex items-center gap-1 text-[11.5px] text-red-300"><Mic className="h-3.5 w-3.5 animate-pulse" /> يسجّل…</span>
        )}
        {phase === 'idle' || phase === 'ended' ? (
          <button type="button" onClick={start} className="h-12 px-6 rounded-full bg-success text-white font-bold inline-flex items-center gap-2" style={{ color: '#fff' }}>
            <Phone className="h-4 w-4" /> {phase === 'ended' ? 'اتصال مرة أخرى' : 'اتصال'}
          </button>
        ) : (
          <button type="button" onClick={() => hangUp()} aria-label={phase === 'recording' ? 'إنهاء الرسالة' : 'إنهاء المكالمة'} className="h-12 w-12 rounded-full bg-danger text-white inline-flex items-center justify-center" style={{ color: '#fff' }}>
            {phase === 'recording' ? <Square className="h-4 w-4" /> : <PhoneOff className="h-5 w-5" />}
          </button>
        )}
      </div>
    </div>
  );
}

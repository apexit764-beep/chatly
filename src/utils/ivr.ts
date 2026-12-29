/**
 * «الرد الآلي (IVR)» — a recorded voice menu on a number: «للمبيعات اضغط 1، للدعم اضغط 2…».
 * The client writes the text; Qhub turns it into speech with one of the admin-approved voices.
 * Demo: everything lives in the browser and the simulator speaks with the browser's voice.
 */
import { ltr } from '@/utils/phoneText';
import type { VoiceDialect } from '@/store/useNumbersStore';

export type IvrTargetKind = 'department' | 'agent' | 'ai_voice' | 'ai_agent' | 'external' | 'submenu' | 'voicemail' | 'message' | 'repeat';

export interface IvrTarget {
  kind: IvrTargetKind;
  /** department / agent / AI agent / submenu id */
  id?: string;
  /** external: E.164 */
  phone?: string;
  /** message: spoken, then the call ends */
  text?: string;
}

export interface IvrOption {
  digit: string;
  /** Spoken line for this key, e.g. «للمبيعات اضغط 1». */
  prompt: string;
  target: IvrTarget;
}

export interface IvrSubmenu {
  id: string;
  name: string;
  prompt: string;
  options: IvrOption[];
}

export type IvrHours = 'always' | 'team' | 'custom';

export interface IvrMenu {
  id: string;
  name: string;
  active: boolean;
  dialect: VoiceDialect;
  voice: string;
  /** Said once before the options. */
  greeting: string;
  options: IvrOption[];
  submenus: IvrSubmenu[];
  /** No key / a wrong key: repeat the menu N times, then go to `fallback`. */
  waitSec: number;
  repeats: number;
  fallback: IvrTarget;
  hours: IvrHours;
  hoursFrom: string;
  hoursTo: string;
  /** 0 = Sunday … 6 = Saturday */
  days: number[];
  afterHoursText: string;
  afterHours: IvrTarget;
  voicemail: { greeting: string; maxSec: number; departmentId: string; transcribe: boolean };
  createdAt: string;
  updatedAt: string;
}

export const IVR_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'] as const;
export const IVR_MAX_OPTIONS = 10;
export const IVR_MAX_SUBMENUS = 5;
export const IVR_MAX_TEXT = 500;
export const IVR_WAIT = [5, 8, 10] as const;
export const IVR_VOICEMAIL_SEC = [60, 120, 180] as const;
export const DAY_LABEL = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'] as const;

export const TARGET_LABEL: Record<IvrTargetKind, string> = {
  department: 'قسم',
  agent: 'موظف',
  ai_voice: 'المساعد الصوتي (AI)',
  ai_agent: 'موظف ذكي',
  external: 'رقم خارجي',
  submenu: 'قائمة فرعية',
  voicemail: 'البريد الصوتي',
  message: 'رسالة ثم إنهاء المكالمة',
  repeat: 'إعادة القائمة',
};

/** Targets offered per place: a key, the fallback after no input, and after hours. */
export const OPTION_TARGETS: IvrTargetKind[] = ['department', 'agent', 'ai_voice', 'ai_agent', 'submenu', 'external', 'voicemail', 'message', 'repeat'];
export const SUB_TARGETS: IvrTargetKind[] = ['department', 'agent', 'ai_voice', 'ai_agent', 'external', 'voicemail', 'message', 'repeat'];
export const FALLBACK_TARGETS: IvrTargetKind[] = ['department', 'agent', 'ai_voice', 'voicemail', 'message'];
export const AFTER_HOURS_TARGETS: IvrTargetKind[] = ['voicemail', 'ai_voice', 'external', 'message'];

const uid = (p: string): string => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const newIvrId = (): string => uid('ivr');
export const newSubId = (): string => uid('sub');

/** Everything the caller hears when the menu starts. */
export function spokenMenu(greeting: string, options: IvrOption[]): string {
  return [greeting.trim(), ...options.map((o) => o.prompt.trim()).filter(Boolean)].filter(Boolean).join(' ');
}

const E164 = /^\+\d{8,15}$/;

/** First problem with a target, or null. */
function targetError(t: IvrTarget, subIds: string[]): string | null {
  switch (t.kind) {
    case 'department':
    case 'agent':
    case 'ai_agent':
      return t.id ? null : `اختر ${TARGET_LABEL[t.kind]}`;
    case 'submenu':
      return t.id && subIds.includes(t.id) ? null : 'اختر القائمة الفرعية';
    case 'external':
      return t.phone && E164.test(t.phone.replace(/\s/g, '')) ? null : `يجب أن يكون الرقم الخارجي بالصيغة الدولية، مثل ${ltr('+9689xxxxxxx')}`;
    case 'message':
      return t.text?.trim() ? null : 'اكتب نص الرسالة';
    default:
      return null;
  }
}

function optionsError(opts: IvrOption[], where: string, subIds: string[]): string | null {
  if (opts.length === 0) return `${where}: أضف خيارًا واحدًا على الأقل`;
  const digits = opts.map((o) => o.digit);
  if (new Set(digits).size !== digits.length) return `${where}: يجب أن يكون لكل خيار رقم مختلف`;
  for (const o of opts) {
    if (!o.prompt.trim()) return `${where}: اكتب ما يُقال للخيار ${o.digit}`;
    const e = targetError(o.target, subIds);
    if (e) return `${where} — الخيار ${o.digit}: ${e}`;
  }
  return null;
}

/** The parts the menu editor is split into. */
export type IvrPart = 'options' | 'subs' | 'hours' | 'basics';

/** First problem with the whole menu and the editor part it is in, or null when it can be saved. */
export function validateIvr(m: IvrMenu): { part: IvrPart; text: string } | null {
  const at = (part: IvrPart, text: string): { part: IvrPart; text: string } => ({ part, text });
  if (!m.name.trim()) return at('basics', 'اكتب اسم القائمة');
  if (!m.greeting.trim()) return at('options', 'اكتب رسالة الترحيب');
  const subIds = m.submenus.map((s) => s.id);
  const main = optionsError(m.options, 'القائمة الرئيسية', subIds);
  if (main) return at('options', main);
  for (const s of m.submenus) {
    if (!s.name.trim()) return at('subs', 'اكتب اسم كل قائمة فرعية');
    if (!s.prompt.trim()) return at('subs', `القائمة الفرعية «${s.name}»: اكتب ما يُقال في أولها`);
    const e = optionsError(s.options, `القائمة الفرعية «${s.name}»`, subIds);
    if (e) return at('subs', e);
  }
  const fb = targetError(m.fallback, subIds);
  if (fb) return at('options', `بعد عدم الضغط: ${fb}`);
  if (m.hours !== 'always') {
    if (m.hours === 'custom' && (m.days.length === 0 || m.hoursFrom >= m.hoursTo)) return at('hours', 'مواعيد العمل غير صحيحة');
    const ah = targetError(m.afterHours, subIds);
    if (ah) return at('hours', `خارج مواعيد العمل: ${ah}`);
  }
  return null;
}

/** The voicemail box is used by at least one path in the menu. */
export function usesVoicemail(m: IvrMenu): boolean {
  const all = [...m.options, ...m.submenus.flatMap((s) => s.options)].map((o) => o.target);
  return [...all, m.fallback, ...(m.hours === 'always' ? [] : [m.afterHours])].some((t) => t.kind === 'voicemail');
}

type Tpl = Pick<IvrMenu, 'name' | 'greeting' | 'options' | 'submenus' | 'fallback' | 'hours' | 'afterHoursText' | 'afterHours'> & { key: string; title: string; text: string };

const dep = (id: string): IvrTarget => ({ kind: 'department', id });

export const IVR_TEMPLATES: Tpl[] = [
  {
    key: 'departments',
    title: 'ترحيب وتوجيه للأقسام',
    text: 'يختار المتصل القسم: المبيعات، أو خدمة العملاء، أو المالية، أو موظف مباشرة.',
    name: 'القائمة الرئيسية',
    greeting: 'أهلًا بك في شركتنا، يسعدنا اتصالك.',
    options: [
      { digit: '1', prompt: 'للمبيعات اضغط 1.', target: dep('d1') },
      { digit: '2', prompt: 'لخدمة العملاء اضغط 2.', target: dep('d2') },
      { digit: '3', prompt: 'للفواتير والدفع اضغط 3.', target: dep('d3') },
      { digit: '0', prompt: 'للتحدث مع موظف اضغط 0.', target: { kind: 'agent', id: 'a1' } },
    ],
    submenus: [],
    fallback: dep('d2'),
    hours: 'team',
    afterHoursText: 'شكرًا لاتصالك. مواعيد العمل من الأحد إلى الخميس، من 9 صباحًا حتى 5 مساءً.',
    afterHours: { kind: 'voicemail' },
  },
  {
    key: 'store',
    title: 'متجر إلكتروني',
    text: 'حالة الطلب يرد عليها المساعد الصوتي، ومعها قائمة فرعية للمرتجعات.',
    name: 'خط المتجر',
    greeting: 'أهلًا بك في متجرنا.',
    options: [
      { digit: '1', prompt: 'لمعرفة حالة طلبك اضغط 1.', target: { kind: 'ai_voice' } },
      { digit: '2', prompt: 'للمرتجعات والاستبدال اضغط 2.', target: { kind: 'submenu', id: 'sub_returns' } },
      { digit: '3', prompt: 'لطلب جديد اضغط 3.', target: dep('d1') },
      { digit: '9', prompt: 'لإعادة القائمة اضغط 9.', target: { kind: 'repeat' } },
    ],
    submenus: [
      {
        id: 'sub_returns',
        name: 'المرتجعات',
        prompt: 'المرتجعات والاستبدال.',
        options: [
          { digit: '1', prompt: 'لإرجاع منتج اضغط 1.', target: dep('d2') },
          { digit: '2', prompt: 'لمعرفة حالة مرتجع سابق اضغط 2.', target: { kind: 'ai_voice' } },
        ],
      },
    ],
    fallback: { kind: 'ai_voice' },
    hours: 'always',
    afterHoursText: '',
    afterHours: { kind: 'voicemail' },
  },
  {
    key: 'clinic',
    title: 'عيادة وحجوزات',
    text: 'حجز موعد مع موظف ذكي، وتُحوَّل الحالات الطارئة إلى رقم خارجي.',
    name: 'خط العيادة',
    greeting: 'أهلًا بك في العيادة.',
    options: [
      { digit: '1', prompt: 'لحجز موعد أو تعديله اضغط 1.', target: { kind: 'ai_agent' } },
      { digit: '2', prompt: 'للاستفسار عن نتائج التحاليل اضغط 2.', target: dep('d2') },
      { digit: '9', prompt: 'للحالات الطارئة اضغط 9.', target: { kind: 'external', phone: '+96824000000' } },
    ],
    submenus: [],
    fallback: dep('d2'),
    hours: 'custom',
    afterHoursText: 'العيادة مغلقة الآن. للحالات الطارئة اتصل بالإسعاف، أو اترك رسالتك وسنعاود الاتصال بك.',
    afterHours: { kind: 'voicemail' },
  },
  {
    key: 'voicemail',
    title: 'بريد صوتي فقط',
    text: 'رسالة قصيرة ثم يترك المتصل رسالته، وتصل للفريق مع نصها.',
    name: 'البريد الصوتي',
    greeting: 'شكرًا لاتصالك.',
    options: [{ digit: '1', prompt: 'لترك رسالة صوتية اضغط 1.', target: { kind: 'voicemail' } }],
    submenus: [],
    fallback: { kind: 'voicemail' },
    hours: 'always',
    afterHoursText: '',
    afterHours: { kind: 'voicemail' },
  },
];

export function draftIvr(tpl: Tpl | undefined, voice: { dialect: VoiceDialect; voice: string }, aiAgentId?: string): IvrMenu {
  const now = new Date().toISOString();
  const fill = (t: IvrTarget): IvrTarget => (t.kind === 'ai_agent' && !t.id && aiAgentId ? { ...t, id: aiAgentId } : t);
  return {
    id: newIvrId(),
    name: tpl?.name ?? '',
    active: true,
    dialect: voice.dialect,
    voice: voice.voice,
    greeting: tpl?.greeting ?? '',
    options: (tpl?.options ?? [{ digit: '1', prompt: '', target: { kind: 'department' } }]).map((o) => ({ ...o, target: fill(o.target) })),
    submenus: (tpl?.submenus ?? []).map((s) => ({ ...s, options: s.options.map((o) => ({ ...o, target: fill(o.target) })) })),
    waitSec: 8,
    repeats: 2,
    fallback: tpl?.fallback ?? { kind: 'department', id: 'd2' },
    hours: tpl?.hours ?? 'always',
    hoursFrom: '09:00',
    hoursTo: '17:00',
    days: [0, 1, 2, 3, 4],
    afterHoursText: tpl?.afterHoursText ?? 'شكرًا لاتصالك، نحن خارج مواعيد العمل الآن.',
    afterHours: tpl?.afterHours ?? { kind: 'voicemail' },
    voicemail: { greeting: 'اترك رسالتك بعد الصافرة، وسنعاود الاتصال بك في أقرب وقت.', maxSec: 120, departmentId: 'd2', transcribe: true },
    createdAt: now,
    updatedAt: now,
  };
}

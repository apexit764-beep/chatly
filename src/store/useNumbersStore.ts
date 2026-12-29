import { VOICE_SCENARIOS, type Urgency } from '@/utils/voiceScenarios';
import { create } from 'zustand';
import { useDataStore } from '@/store/useDataStore';
import { moneyExact } from '@/utils/aiBalance';
import { ltr } from '@/utils/phoneText';
import { usePaymentMethodsStore } from '@/store/usePaymentMethodsStore';
import { useAuthStore } from '@/store/useAuthStore';
import type { PermissionKey } from '@/types';
import { getCountries, getCountryCallingCode, getExampleNumber, parsePhoneNumberFromString } from 'libphonenumber-js/max';
import type { CountryCode } from 'libphonenumber-js';
import examples from 'libphonenumber-js/examples.mobile.json';

/**
 * «الأرقام والاتصالات» — Qhub Numbers.
 *
 * The client buys phone numbers (local, mobile or toll-free) in any country Qhub offers, and calls and
 * texts from them inside and outside that country. Qhub buys the numbers from a provider (Twilio first)
 * under one master account, one sub-account per client, and resells them: the admin sets every sale
 * price (provider cost + margin, or a fixed price per country). The client never sees the provider.
 *
 * Money: the monthly rental of each number is paid by card (first month and every renewal); every
 * minute / SMS / recording / assistant minute is taken from that number's own prepaid balance (each
 * number is topped up on its own; separate from the assistant balance) — a balance never pays rentals. Prices are stored in USD and shown in the
 * client's currency. Mock data here; the backend owns all of it on staging.
 *
 * Paying: buying a number (its first month) is a card payment, the same flow as a plan — the saved
 * default card is charged; with no usable card the client goes to the Paymob checkout. A number that
 * needs documents is reserved free, and is paid for once they're approved. Renewals are charged to the
 * default card; a renewal the card can't pay suspends the number until the client pays it.
 */

export type NumberType = 'local' | 'mobile' | 'tollfree';
export type Capability = 'voice' | 'sms' | 'whatsapp';
export type DocKey = 'cr' | 'address' | 'id';
export type DocsStatus = 'none' | 'in_review' | 'approved' | 'rejected';
export type NumberStatus = 'active' | 'pending_docs' | 'in_review' | 'pending_payment' | 'payment_failed' | 'ended';

/** The number works: calls, texts, settings. A failed renewal keeps it working until its renewal date. */
export const isLive = (n: Pick<OwnedNumber, 'status'>): boolean => n.status === 'active' || n.status === 'payment_failed';

/**
 * Monthly rent, from the card only (never from the number's balance):
 * - reminders 5 and 3 days before the renewal date;
 * - the card is charged 48 hours before it, so Qhub pays the provider only with the client's money;
 * - a declined or missing card is tried again 24 hours later; if that fails too the rent ends and the number stops
 *   (released to the provider before it bills the next month).
 */
export const RENEWAL = { noticeDays: [5, 3], chargeHoursBefore: 48, retryAfterHours: 24 } as const;

export const TYPE_LABEL: Record<NumberType, string> = { local: 'أرضي محلي', mobile: 'موبايل', tollfree: 'خدمة عملاء مجاني للمتصل (800)' };
export const TYPE_HINT: Record<NumberType, string> = {
  local: 'رقم أرضي بمفتاح مدينة داخل الدولة.',
  mobile: 'رقم جوال — الأنسب للرسائل SMS وواتساب.',
  tollfree: 'رقم 800 لخدمة العملاء: المتصل لا يدفع شيئًا، وتُحسب دقائق المكالمات الواردة عليك.',
};
export const CAP_LABEL: Record<Capability, string> = { voice: 'مكالمات', sms: 'SMS', whatsapp: 'واتساب' };
export const DOC_LABEL: Record<DocKey, string> = {
  cr: 'السجل التجاري',
  address: 'إثبات عنوان داخل الدولة',
  id: 'هوية المسؤول',
};
export const STATUS_LABEL: Record<NumberStatus, string> = {
  active: 'مفعّل',
  pending_docs: 'بانتظار المستندات',
  in_review: 'بانتظار الاعتماد',
  pending_payment: 'معتمد — بانتظار الدفع',
  payment_failed: 'فشل الدفع',
  ended: 'انتهى الاشتراك',
};

/** What the admin offers for one number type in one country. */
export interface TypeOffer {
  type: NumberType;
  monthlyUsd: number;
  caps: Capability[];
}

/** A country in the catalog, with its sale prices (admin-set). */
export interface NumberCountry {
  code: string;
  nameAr: string;
  flag: string;
  dial: string;
  /** Number types on sale; empty = «غير متاح حاليًا». */
  offers: TypeOffer[];
  /** Documents the regulator asks of the client before a number here is activated. */
  docs: DocKey[];
  /** Per minute, an incoming call on a number of this country. */
  inboundPerMinUsd: number;
}

/** Countries the admin configured one by one (offers, documents, inbound price). */
const CONFIGURED: NumberCountry[] = [
  {
    code: 'US', nameAr: 'الولايات المتحدة', flag: '🇺🇸', dial: '+1', docs: [], inboundPerMinUsd: 0.013,
    offers: [
      { type: 'local', monthlyUsd: 1.5, caps: ['voice', 'sms', 'whatsapp'] },
      { type: 'tollfree', monthlyUsd: 3, caps: ['voice', 'sms'] },
    ],
  },
  // US and Canada sell no separate mobile type: every number is local and takes SMS.
  {
    code: 'CA', nameAr: 'كندا', flag: '🇨🇦', dial: '+1', docs: [], inboundPerMinUsd: 0.013,
    offers: [
      { type: 'local', monthlyUsd: 1.5, caps: ['voice', 'sms', 'whatsapp'] },
      { type: 'tollfree', monthlyUsd: 3, caps: ['voice', 'sms'] },
    ],
  },
  {
    code: 'GB', nameAr: 'المملكة المتحدة', flag: '🇬🇧', dial: '+44', docs: ['address'], inboundPerMinUsd: 0.015,
    offers: [
      { type: 'local', monthlyUsd: 1.5, caps: ['voice', 'whatsapp'] },
      { type: 'mobile', monthlyUsd: 2.5, caps: ['voice', 'sms', 'whatsapp'] },
    ],
  },
  {
    code: 'DE', nameAr: 'ألمانيا', flag: '🇩🇪', dial: '+49', docs: ['address', 'id'], inboundPerMinUsd: 0.015,
    offers: [
      { type: 'local', monthlyUsd: 2, caps: ['voice'] },
      { type: 'mobile', monthlyUsd: 4, caps: ['voice', 'sms', 'whatsapp'] },
    ],
  },
  {
    code: 'AE', nameAr: 'الإمارات', flag: '🇦🇪', dial: '+971', docs: ['cr', 'address', 'id'], inboundPerMinUsd: 0.05,
    offers: [
      { type: 'mobile', monthlyUsd: 15, caps: ['voice', 'sms', 'whatsapp'] },
      { type: 'tollfree', monthlyUsd: 25, caps: ['voice'] },
    ],
  },
  {
    code: 'EG', nameAr: 'مصر', flag: '🇪🇬', dial: '+20', docs: ['cr', 'id'], inboundPerMinUsd: 0.04,
    offers: [
      { type: 'local', monthlyUsd: 8, caps: ['voice'] },
      { type: 'mobile', monthlyUsd: 6, caps: ['voice', 'sms', 'whatsapp'] },
    ],
  },
  { code: 'SA', nameAr: 'السعودية', flag: '🇸🇦', dial: '+966', docs: ['cr', 'address', 'id'], inboundPerMinUsd: 0, offers: [] },
  { code: 'OM', nameAr: 'عُمان', flag: '🇴🇲', dial: '+968', docs: ['cr', 'address', 'id'], inboundPerMinUsd: 0, offers: [] },
];

/**
 * Every other country gets the admin's default offer — the same «one setting for all, override per
 * country» model as the call prices. A configured country with no offers is one the admin turned off.
 */
export const DEFAULT_COUNTRY_OFFER: Pick<NumberCountry, 'offers' | 'docs' | 'inboundPerMinUsd'> = {
  offers: [
    { type: 'local', monthlyUsd: 3, caps: ['voice', 'sms'] },
    { type: 'mobile', monthlyUsd: 4, caps: ['voice', 'sms', 'whatsapp'] },
  ],
  docs: ['address', 'id'],
  inboundPerMinUsd: 0.02,
};

const arName = (() => {
  try {
    const dn = new Intl.DisplayNames(['ar'], { type: 'region' });
    return (code: string): string => dn.of(code) ?? code;
  } catch {
    return (code: string): string => code;
  }
})();

/** All countries, A→Z in Arabic: the configured ones as set, the rest on the default offer. */
export const NUMBER_COUNTRIES: NumberCountry[] = getCountries()
  .map((code): NumberCountry => {
    const own = CONFIGURED.find((c) => c.code === code);
    return own ?? { code, nameAr: arName(code), flag: '', dial: `+${getCountryCallingCode(code)}`, ...DEFAULT_COUNTRY_OFFER };
  })
  .sort((a, b) => a.nameAr.localeCompare(b.nameAr, 'ar'));

/** Arab countries, shown first in every country list (the Gulf, then Egypt and the Levant, then the rest). */
export const ARAB_CODES = ['SA', 'AE', 'OM', 'KW', 'QA', 'BH', 'EG', 'JO', 'PS', 'LB', 'IQ', 'SY', 'YE', 'MA', 'DZ', 'TN', 'LY', 'SD', 'MR', 'SO', 'DJ', 'KM'];
export const isArab = (code: string): boolean => ARAB_CODES.includes(code);
/** Every country, the Arab ones first (in ARAB_CODES order), then the rest A→Z in Arabic. */
export const COUNTRIES_ARAB_FIRST: NumberCountry[] = [
  ...ARAB_CODES.map((code) => NUMBER_COUNTRIES.find((c) => c.code === code)).filter((c): c is NumberCountry => !!c),
  ...NUMBER_COUNTRIES.filter((c) => !isArab(c.code)),
];

/**
 * Outgoing prices (admin-set): one unified price for every destination, plus optional per-country
 * prices that override it for that country.
 */
export const DEFAULT_RATE = { callUsd: 0.25, smsUsd: 0.12 };
/** The cheapest call minute: a balance below it can't cover one minute, so it counts as empty. */
/** One minute at this number's own rate (its country's per-minute price). Below it, the number's calls and messages stop. */
export const minMinuteUsd = (n?: Pick<OwnedNumber, 'country'>): number =>
  n ? (DEST_RATES[n.country] ?? DEFAULT_RATE).callUsd : Math.min(DEFAULT_RATE.callUsd, ...Object.values(DEST_RATES).map((r) => r.callUsd));
/** At or below this a number's balance counts as low: the client is warned while calls still work. */
export const LOW_BALANCE_USD = 2;
/** Low but not empty yet, and nothing will top it up on its own. */
export const isLowBalance = (n: Pick<OwnedNumber, 'balance' | 'autoRecharge' | 'country'>): boolean =>
  n.balance >= minMinuteUsd(n) && n.balance <= LOW_BALANCE_USD && !n.autoRecharge.on;
/** Per-country overrides of the unified price. */
export const DEST_RATES: Record<string, { callUsd: number; smsUsd: number }> = {
  US: { callUsd: 0.02, smsUsd: 0.012 },
  GB: { callUsd: 0.03, smsUsd: 0.05 },
  DE: { callUsd: 0.04, smsUsd: 0.09 },
  AE: { callUsd: 0.16, smsUsd: 0.07 },
  SA: { callUsd: 0.14, smsUsd: 0.06 },
  EG: { callUsd: 0.12, smsUsd: 0.1 },
  OM: { callUsd: 0.18, smsUsd: 0.06 },
};

/** «رصيد الاتصالات» top-up: packs plus a free amount between the admin's bounds. */
/**
 * Call recording (admin-set): price per minute of a recorded call, charged with the call itself,
 * and how long recordings are kept before they are deleted.
 */
export const RECORDING = { perMinUsd: 0.005, retentionDays: 90 };

/**
 * AI voice assistant (admin-set): one price per minute the assistant answers, on top of the line's
 * own minute. It covers the voice platform and the language model, and is charged from
 * «رصيد الاتصالات» with the call.
 */
/** «white»: a neutral Arabic between MSA and the dialects, understood across Arab countries — the default. */
export type VoiceDialect = 'white' | 'gulf' | 'egyptian' | 'levantine' | 'msa';
export interface VoiceOption {
  id: string;
  name: string;
  gender: 'female' | 'male';
  dialect: VoiceDialect;
  /** The dialect's default voice, set by the admin. */
  isDefault: boolean;
}
/**
 * «الإتاحة»: what the admin allows (read from the backend). `available`, not on the client's plan,
 * switched off for everyone, or stopped for this client by the admin.
 */
export type VoiceAvailability = 'available' | 'plan' | 'off' | 'suspended';
/**
 * Set by the admin («الأرقام والاتصالات» ← «المساعد الصوتي»): the minute price (ElevenLabs cost +
 * margin), the dialects and voices clients may pick, the limits and the disclosure line. The client
 * never sees the voice provider or its voice ids.
 */
export const VOICE_AI = {
  perMinUsd: 0.12,
  availability: 'available' as VoiceAvailability,
  dialects: ['white', 'gulf', 'egyptian', 'levantine', 'msa'] as VoiceDialect[],
  voices: [
    // «بلال» (Bilal A, ElevenLabs) is the only voice: it speaks every dialect.
    { id: 'v_bilal', name: 'بلال', gender: 'male', dialect: 'white', isDefault: true },
    { id: 'v_bilal', name: 'بلال', gender: 'male', dialect: 'gulf', isDefault: true },
    { id: 'v_bilal', name: 'بلال', gender: 'male', dialect: 'egyptian', isDefault: true },
    { id: 'v_bilal', name: 'بلال', gender: 'male', dialect: 'levantine', isDefault: true },
    { id: 'v_bilal', name: 'بلال', gender: 'male', dialect: 'msa', isDefault: true },
  ] as VoiceOption[],
  maxInstructions: 4000,
  maxCallMinutes: 10,
  maxConcurrentCalls: 3,
  disclosure: 'هذه المكالمة يرد عليها مساعد آلي وقد تُسجَّل لأغراض الجودة.',
};

export const voicesFor = (dialect: VoiceDialect): VoiceOption[] => VOICE_AI.voices.filter((v) => v.dialect === dialect);
export const defaultVoice = (dialect: VoiceDialect): string => (voicesFor(dialect).find((v) => v.isDefault) ?? voicesFor(dialect)[0])?.id ?? '';
/** A saved voice the admin no longer offers (or the old «female»/«male») falls back to the dialect's default. */
export function validVoice(dialect: VoiceDialect, voice: string): string {
  return voicesFor(dialect).some((v) => v.id === voice) ? voice : defaultVoice(dialect);
}

/** What the assistant can collect from the caller. */
export type VoiceField = 'caller_name' | 'caller_phone' | 'request_reason' | 'urgency' | 'preferred_callback_time' | 'language_dialect';
export const VOICE_FIELD_LABEL: Record<VoiceField, string> = {
  caller_name: 'الاسم',
  caller_phone: 'الهاتف',
  request_reason: 'سبب الاتصال',
  urgency: 'الأهمية',
  preferred_callback_time: 'وقت معاودة الاتصال',
  language_dialect: 'اللغة أو اللهجة',
};
export interface VoiceAgentSettings {
  greeting: string;
  /** System prompt: who the assistant is, what it may say and do. */
  instructions: string;
  /** Knowledge it answers from: the knowledge base and/or connected data sources (integration ids). */
  useKnowledgeBase: boolean;
  sources: string[];
  dialect: VoiceDialect;
  /** One of the voices the admin offers for the dialect (VOICE_AI.voices). */
  voice: string;
  collect: VoiceField[];
  /** Hand the call to the number's backup agent when the caller asks for a person. */
  transferOnRequest: boolean;
  /** …and when the request is urgent. */
  transferUrgent: boolean;
}
/** Ready-made instructions the client can start from. */
export const VOICE_PROMPT_TEMPLATES: { id: string; label: string; text: string }[] = [
  {
    id: 'store',
    label: 'متجر إلكتروني',
    text: 'أنت موظف خدمة عملاء لمتجرنا الإلكتروني. ساعد المتصل في متابعة طلبه وحالة الشحن ومواعيد التوصيل والاستبدال والاسترجاع. اطلب رقم الطلب أو رقم الجوال المسجّل للبحث عنه. لا تذكر أسعارًا أو عروضًا غير موجودة في مصادر المعرفة. إذا كان المتصل غاضبًا أو طلب استرداد مبلغ، سجّل طلبه وحوّله لموظف.',
  },
  {
    id: 'clinic',
    label: 'عيادة',
    text: 'أنت موظف استقبال في العيادة. ساعد المتصل في حجز موعد أو تعديله أو إلغائه، واسأله عن الاسم والتخصص المطلوب والوقت المناسب. لا تقدّم أي تشخيص أو نصيحة طبية. في الحالات الطارئة اطلب منه الاتصال بالإسعاف فورًا.',
  },
  {
    id: 'booking',
    label: 'حجوزات',
    text: 'أنت مسؤول الحجوزات. أجب عن الأسئلة حول المواعيد المتاحة والأسعار المذكورة في مصادر المعرفة، وسجّل الحجز بالاسم والتاريخ وعدد الأشخاص. أكّد التفاصيل مع المتصل قبل إنهاء المكالمة.',
  },
  {
    id: 'support',
    label: 'دعم فني',
    text: 'أنت موظف الدعم الفني. افهم المشكلة واسأل عن خطوات حدوثها ونوع الجهاز، واقترح الحلول الموجودة في قاعدة المعرفة خطوة بخطوة. إذا لم تُحل المشكلة، سجّل التفاصيل وأخبر المتصل أن فريق الدعم سيتواصل معه.',
  },
];

export const DIALECT_LABEL: Record<VoiceAgentSettings['dialect'], string> = {
  white: 'بيضاء (لكل الدول)', gulf: 'خليجية', egyptian: 'مصرية', levantine: 'شامية', msa: 'فصحى',
};

export const NUMBERS_TOPUP = { packs: [5, 10, 25, 50], minUsd: 5, maxUsd: 500 };

export const countryOf = (code: string): NumberCountry | undefined => NUMBER_COUNTRIES.find((c) => c.code === code);

/** The destination country of an E.164 number. */
export function destOf(e164: string): { code: string; nameAr: string } | null {
  const n = e164.replace(/[^\d+]/g, '');
  // The number plan knows which country a shared code belongs to (+1 → US / CA / …).
  const iso = parsePhoneNumberFromString(n)?.country;
  const hit = (iso && countryOf(iso)) || [...NUMBER_COUNTRIES].sort((a, b) => b.dial.length - a.dial.length).find((c) => n.startsWith(c.dial));
  return hit ? { code: hit.code, nameAr: hit.nameAr } : null;
}

export function rateTo(e164: string): { callUsd: number; smsUsd: number; known: boolean } {
  // known = a price set for this country; otherwise the unified price applies.
  const d = destOf(e164);
  const r = d ? DEST_RATES[d.code] : undefined;
  return r ? { ...r, known: true } : { ...DEFAULT_RATE, known: false };
}

export type RingStrategy = 'rotate' | 'order' | 'all';
export const RING_STRATEGY: Record<RingStrategy, { label: string; desc: string }> = {
  rotate: { label: 'بالدور', desc: 'ترن عند الموظف المتاح الذي مرّ أطول وقت على آخر مكالمة استقبلها.' },
  order: { label: 'بالترتيب', desc: 'ترن عند أول موظف متاح في القائمة، وإن لم يرد تنتقل للتالي.' },
  all: { label: 'الكل معًا', desc: 'ترن عند كل الموظفين المتاحين في نفس الوقت، ويستلمها أول من يرد.' },
};
export const NO_ANSWER_VOICEMAIL = 'اترك رسالتك بعد الصافرة، وسنعاود الاتصال بك في أقرب وقت.';

export interface OwnedNumber {
  id: string;
  e164: string;
  country: string;
  type: NumberType;
  caps: Capability[];
  monthlyUsd: number;
  status: NumberStatus;
  label: string;
  /** Where incoming calls and texts go: the agent `id` (of department `departmentId`) answers. */
  route: {
    kind: 'auto' | 'department' | 'agent' | 'ai' | 'ivr';
    /** The first of `agentIds` (kept for code that reads one agent). */
    id?: string;
    /** The agents a call rings at: each call goes to the free one who has waited longest since their last call. */
    agentIds?: string[];
    menuId?: string;
    departmentId?: string;
    /** How a call picks among `agentIds`: rotate (longest since last call), order (first free in the list), all (rings everyone free; the first to answer takes it). */
    strategy?: RingStrategy;
    /** Seconds a call rings at one agent before it moves on. */
    ringSec?: number;
    /** When no agent answers: the apology message, or a voicemail. */
    noAnswer?: 'message' | 'voicemail';
  };
  /* kind 'ai': the AI voice assistant answers; `id` is the backup agent it hands calls to.
     kind 'ivr': the voice menu `menuId` answers; `id` is the backup agent (menu off or failed). */
  /** Forward incoming calls to another phone instead. */
  forwardTo?: string;
  autoRenew: boolean;
  /** Record answered calls; the recording is charged per minute with the call. */
  record?: boolean;
  boughtAt: string;
  renewsAt?: string;
  /** This number's own prepaid balance: its calls, texts, recordings and AI minutes draw on it. */
  balance: number;
  /** Auto top-up of this number: when its balance can't cover one minute, charge `amountUsd` to the default card. */
  autoRecharge: { on: boolean; amountUsd: number };
  /** This number's own voice menu — kept while the menu is switched off (`route.kind` ≠ 'ivr'). */
  ivrMenuId?: string;
  /** This number's own voice-assistant settings — kept while the assistant is switched off. Unset = the defaults. */
  voiceAgent?: VoiceAgentSettings;
  /** Renewal reminders already sent, as `${renewsAt}|${days}`. */
  renewalNotices?: string[];
  /** status 'payment_failed': when the card is tried again (24 h after the first try). */
  retryAt?: string;
  /** status 'ended': when the rent ended. */
  endedAt?: string;
  /** Demo only: this number's renewal charge is declined, whatever card is saved. */
  demoDeclines?: boolean;
}

export interface CommLog {
  id: string;
  at: string;
  numberId: string;
  kind: 'call_out' | 'call_in' | 'sms_out' | 'sms_in';
  peer: string;
  /** An SMS: what it says. */
  text?: string;
  durationSec?: number;
  /** Total charged: the call plus its recording. */
  costUsd: number;
  /** missed: nobody answered (an incoming call, or the other side of an outgoing one). cancelled: the caller hung up while it rang. */
  status: 'completed' | 'missed' | 'cancelled' | 'delivered';
  /** Set when the call was recorded: the recording's part of `costUsd`. */
  recording?: { costUsd: number };
  /** Answered by the AI voice assistant. */
  ai?: {
    costUsd: number;
    summary: string;
    transcript: { who: 'agent' | 'caller'; text: string }[];
    fields: Partial<Record<VoiceField, string>> & { urgency?: Urgency };
    /** Opened in the inbox. */
    conversationId?: string;
  };
  /** A test call from the browser (no number, no line minute). */
  test?: boolean;
  /** Came through a voice menu: the keys pressed, as read by people. */
  ivr?: { menuId: string; path: string };
  /** The caller left a voicemail: recorded, and transcribed when the menu asks for it. */
  voicemail?: { transcript?: string; departmentId: string };
  /** The agent the call rang at (an incoming call routed to people). */
  agentId?: string;
  /** Every agent of the number was busy: the caller heard ALL_BUSY_MESSAGE and the call ended. */
  allBusy?: boolean;
}

/** What a caller hears when every agent of the number is busy; the call then ends. */
export const ALL_BUSY_MESSAGE = 'جميع الموظفين مشغولون الآن، يُرجى معاودة الاتصال لاحقًا.';

/** The agents a number's calls ring at (older numbers saved one agent in `route.id`). */
export function routeAgentIds(n: Pick<OwnedNumber, 'route'>): string[] {
  return n.route.agentIds?.length ? n.route.agentIds : n.route.id ? [n.route.id] : [];
}

export interface NumbersTx {
  id: string;
  at: string;
  /** The number whose balance this moved. */
  numberId: string;
  kind: 'topup' | 'rental' | 'call' | 'sms';
  /** Signed. */
  usd: number;
  note: string;
  /** A recorded call: the call and recording parts of `usd` (both positive). */
  split?: { callUsd: number; aiUsd?: number; recordingUsd?: number };
}

export interface CountryDocs {
  status: DocsStatus;
  files: Partial<Record<DocKey, string>>;
  reason?: string;
}

export type BalanceAlert = { numberId: string; kind: 'empty' | 'call_blocked' | 'call_cut' };

interface NumbersState {
  /** Why the «رصيد الرقم نفد» popup is open, and for which number (not persisted). */
  balanceAlert: BalanceAlert | null;
  setBalanceAlert: (v: NumbersState['balanceAlert']) => void;
  numbers: OwnedNumber[];
  logs: CommLog[];
  tx: NumbersTx[];
  docs: Record<string, CountryDocs>;
  voiceAgent: VoiceAgentSettings;
  setVoiceAgent: (v: VoiceAgentSettings) => void;
  /**
   * Logs a call the AI voice assistant answered. numberId null = a test call from the browser, charged
   * (assistant minutes only) to the number `billTo`.
   */
  logAiCall: (numberId: string | null, from: string, name: string, durationSec: number, scenario: number, billTo?: string) => string;
  linkConversation: (logId: string, conversationId: string) => void;
  topUp: (numberId: string, usd: number, note?: string) => void;
  setAutoRecharge: (numberId: string, v: OwnedNumber['autoRecharge']) => void;
  /**
   * Adds a bought number. `paid`: its first month was paid by card → active now. Not paid (the
   * country needs documents) → reserved until they're approved, then «بانتظار الدفع».
   * `balanceUsd`: a starting balance paid together with the first month.
   */
  buy: (country: string, type: NumberType, e164: string, opts: { paid: boolean; route: OwnedNumber['route']; record?: boolean; balanceUsd?: number }) => { id?: string; error?: string };
  /** A reserved number's first month was paid by card (with an optional starting balance) → active. */
  activatePaid: (id: string, balanceUsd?: number) => void;
  /** Demo: a call to one of the client's numbers. */
  logIncoming: (numberId: string, from: string, durationSec: number | null, routed?: { agentId?: string; allBusy?: boolean }) => void;
  /** When each agent last took a call from a number: the next call goes to the free one who waited longest. */
  lastRangAt: Record<string, string>;
  /** Agents on a call right now (demo: the incoming-call window while answered). */
  onCall: string[];
  setOnCall: (agentId: string, on: boolean) => void;
  /** The agent the next call on `numberId` rings at, or null when all of them are busy. */
  pickAgent: (numberId: string) => string | null;
  submitDocs: (country: string, files: Partial<Record<DocKey, string>>) => void;
  update: (id: string, patch: Partial<Pick<OwnedNumber, 'label' | 'route' | 'forwardTo' | 'autoRenew' | 'record' | 'ivrMenuId' | 'voiceAgent'>>) => void;
  /** An outgoing call that never connected: hung up while ringing (cancelled) or not answered (missed). No charge. */
  logUnconnected: (numberId: string, to: string, status: 'cancelled' | 'missed') => void;
  release: (id: string) => void;
  /** Logs a finished outgoing call and charges it (per started minute). */
  logCall: (numberId: string, to: string, durationSec: number) => string | null;
  sendSms: (numberId: string, to: string, text: string) => string | null;
  /** Rent cycle: reminders, the card charge 48 h before renewal, the retry 24 h later, then the end of the rent. */
  runRenewals: () => void;
  reset: () => void;
}

const STORAGE_KEY = 'qhub_numbers_v12';
const DAY = 86_400_000;
const iso = (offsetDays = 0): string => new Date(Date.now() + offsetDays * DAY).toISOString();
const uid = (p: string): string => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const r4 = (n: number): number => Math.round(n * 10000) / 10000;

/** SMS segments: 70 chars per part for Arabic (UCS-2), 160 for Latin. */
export function smsParts(text: string): number {
  const unicode = /[^\u0000-\u007f]/.test(text);
  const per = unicode ? 70 : 160;
  return Math.max(1, Math.ceil(text.length / per));
}

/* Demo: calls that went through the voice menu on num_us1 (seeded and migrated into old demo data). */
const IVR_SEED_LOGS: CommLog[] = [
  {
    id: 'l_vm1', at: iso(-0.6), numberId: 'num_us1', kind: 'call_in', peer: '+12025550174', durationSec: 48, costUsd: 0.012, status: 'completed',
    ivr: { menuId: 'ivr_main', path: 'خارج مواعيد العمل · البريد الصوتي' },
    voicemail: { departmentId: 'd2', transcript: 'مرحبًا، معك خالد. طلبت جهازين الأسبوع الماضي ولم يصلني رقم الشحنة. أرجو الاتصال بي على هذا الرقم بعد الساعة الرابعة. شكرًا.' },
  },
  { id: 'l_ivr2', at: iso(-0.8), numberId: 'num_us1', kind: 'call_in', peer: '+13125550199', durationSec: 22, costUsd: 0.006, status: 'missed', ivr: { menuId: 'ivr_main', path: 'لم يضغط شيئًا · خدمة العملاء (لم يرد أحد)' } },
];
const IVR_SEED_TX: NumbersTx[] = [
  { id: 't_vm1', at: iso(-0.6), numberId: 'num_us1', kind: 'call', usd: -0.012, note: 'مكالمة واردة من +12025550174 — 1 د · البريد الصوتي' },
  { id: 't_ivr2', at: iso(-0.8), numberId: 'num_us1', kind: 'call', usd: -0.006, note: 'مكالمة واردة من +13125550199 — 1 د · القائمة الصوتية' },
];

/** Demo: the texts of num_us1, also added to demo data saved before texts were kept. */
const SMS_SEED_LOGS: CommLog[] = [
  { id: 'l_sms2', at: iso(-0.45), numberId: 'num_us1', kind: 'sms_in', peer: '+13105550123', costUsd: 0, status: 'delivered', text: 'شكرًا لكم. هل يمكن تغيير موعد التوصيل إلى يوم الخميس بعد الساعة 4؟' },
  { id: 'l3', at: iso(-0.5), numberId: 'num_us1', kind: 'sms_out', peer: '+13105550123', costUsd: 0.012, status: 'delivered', text: 'مرحبًا، طلبك رقم 4821 خرج للتوصيل وسيصلك غدًا.' },
];

function seed(): Pick<NumbersState, 'numbers' | 'logs' | 'tx' | 'docs' | 'voiceAgent'> {
  const gbRenews = iso(4.6);
  const numbers: OwnedNumber[] = [
    { id: 'num_us1', e164: '+14155550142', country: 'US', type: 'local', caps: ['voice', 'sms', 'whatsapp'], monthlyUsd: 1.5, status: 'active', label: 'خط المبيعات — أمريكا', route: { kind: 'ivr', id: 'a2', agentIds: ['a2', 'a5'], menuId: 'ivr_main', departmentId: 'd1' }, ivrMenuId: 'ivr_main', autoRenew: true, record: true, boughtAt: iso(-40), renewsAt: iso(20), balance: 0, autoRecharge: { on: true, amountUsd: 10 } },
    { id: 'num_gb1', e164: '+447700900318', country: 'GB', type: 'mobile', caps: ['voice', 'sms', 'whatsapp'], monthlyUsd: 2.5, status: 'active', label: 'الدعم — بريطانيا', route: { kind: 'ai', id: 'a3', departmentId: 'd2' }, autoRenew: true, record: true, boughtAt: iso(-12), renewsAt: gbRenews, renewalNotices: [`${gbRenews}|5`], balance: 0, autoRecharge: { on: false, amountUsd: 10 } },
    // Demo: the renewal charge 48 h before the date was declined; the card is tried again in 12 hours.
    { id: 'num_de1', e164: '+4930555012345', country: 'DE', type: 'local', caps: ['voice', 'sms'], monthlyUsd: 3, status: 'payment_failed', label: 'فرع برلين — ألمانيا', route: { kind: 'agent', id: 'a1', departmentId: 'd4' }, autoRenew: true, record: false, boughtAt: iso(-28.5), renewsAt: iso(1.5), retryAt: iso(0.5), demoDeclines: true, renewalNotices: [], balance: 4.2, autoRecharge: { on: false, amountUsd: 10 } },
    // Demo: documents approved — waiting for the first month's payment.
    { id: 'num_ae1', e164: '+97145550127', country: 'AE', type: 'local', caps: ['voice', 'sms'], monthlyUsd: 9, status: 'pending_payment', label: 'دبي — الإمارات', route: { kind: 'agent', id: 'a1', departmentId: 'd1' }, autoRenew: true, record: false, boughtAt: iso(-3), balance: 0, autoRecharge: { on: false, amountUsd: 10 } },
    // Demo: the retry failed too, so the rent ended and the number went back to the provider.
    { id: 'num_ca1', e164: '+14165550190', country: 'CA', type: 'local', caps: ['voice', 'sms'], monthlyUsd: 1.5, status: 'ended', label: 'تورونتو — كندا', route: { kind: 'agent', id: 'a1', departmentId: 'd2' }, autoRenew: true, record: false, boughtAt: iso(-62), renewsAt: iso(-2), endedAt: iso(-3), balance: 0, autoRecharge: { on: false, amountUsd: 10 } },
  ];
  const logs: CommLog[] = [
    { id: 'l1', at: iso(-0.1), numberId: 'num_us1', kind: 'call_in', peer: '+12125550188', durationSec: 214, costUsd: 0.072, status: 'completed', recording: { costUsd: 0.02 }, ivr: { menuId: 'ivr_main', path: '1 · المبيعات' } },
    ...IVR_SEED_LOGS,
    { id: 'l2', at: iso(-0.3), numberId: 'num_gb1', kind: 'call_out', peer: '+96891234567', durationSec: 95, costUsd: 0.36, status: 'completed' },
    ...SMS_SEED_LOGS,
    { id: 'l4', at: iso(-1), numberId: 'num_gb1', kind: 'call_in', peer: '+447911123456', costUsd: 0, status: 'missed' },
    { id: 'l6', at: iso(-0.4), numberId: 'num_us1', kind: 'call_out', peer: '+13105550123', costUsd: 0, status: 'cancelled' },
    { id: 'l7', at: iso(-0.9), numberId: 'num_us1', kind: 'call_out', peer: '+16465550147', costUsd: 0, status: 'missed' },
    { id: 'l8', at: iso(-1.4), numberId: 'num_gb1', kind: 'call_out', peer: '+96891234567', costUsd: 0, status: 'cancelled' },
    {
      id: 'l5', at: iso(-0.2), numberId: 'num_gb1', kind: 'call_in', peer: '+447700900611', durationSec: 152, costUsd: 0.42, status: 'completed',
      recording: { costUsd: 0.015 },
      ai: {
        costUsd: 0.36,
        summary: VOICE_SCENARIOS[0].summary,
        transcript: VOICE_SCENARIOS[0].lines,
        fields: { caller_name: 'أحمد', caller_phone: '+447700900611', request_reason: VOICE_SCENARIOS[0].reason, urgency: 'high', preferred_callback_time: VOICE_SCENARIOS[0].callback, language_dialect: VOICE_SCENARIOS[0].dialect },
      },
    },
  ];
  const tx: NumbersTx[] = [
    { id: 't0', at: iso(-41), numberId: 'num_us1', kind: 'topup', usd: 6, note: 'شحن رصيد — Visa •••• 4242' },
    { id: 't0b', at: iso(-12), numberId: 'num_gb1', kind: 'topup', usd: 5, note: 'شحن رصيد — Visa •••• 4242' },
    { id: 't0c', at: iso(-33), numberId: 'num_de1', kind: 'topup', usd: 2, note: 'شحن رصيد — Visa •••• 4242' },
    { id: 't4', at: iso(-0.3), numberId: 'num_gb1', kind: 'call', usd: -0.36, note: 'مكالمة إلى +96891234567 — 2 د' },
    ...IVR_SEED_TX,
    { id: 't5', at: iso(-0.1), numberId: 'num_us1', kind: 'call', usd: -0.072, note: 'مكالمة واردة من +12125550188 — 4 د + تسجيل', split: { callUsd: 0.052, recordingUsd: 0.02 } },
    { id: 't7', at: iso(-0.2), numberId: 'num_gb1', kind: 'call', usd: -0.42, note: 'مكالمة واردة من +447700900611 — 3 د · المساعد الصوتي + تسجيل', split: { callUsd: 0.045, aiUsd: 0.36, recordingUsd: 0.015 } },
    { id: 't6', at: iso(-0.5), numberId: 'num_us1', kind: 'sms', usd: -0.012, note: 'SMS إلى +13105550123' },
    { id: 't_h1', at: iso(-2.3), numberId: 'num_us1', kind: 'call', usd: -0.026, note: 'مكالمة إلى +13105550123 — 2 د' },
    { id: 't_h2', at: iso(-3.1), numberId: 'num_us1', kind: 'sms', usd: -0.012, note: 'SMS إلى +16465550147' },
    { id: 't_h3', at: iso(-4.6), numberId: 'num_us1', kind: 'call', usd: -0.039, note: 'مكالمة واردة من +12125550188 — 3 د' },
    { id: 't_h4', at: iso(-6.2), numberId: 'num_us1', kind: 'call', usd: -0.013, note: 'مكالمة واردة من +13125550199 — 1 د · القائمة الصوتية' },
    { id: 't_h5', at: iso(-8.4), numberId: 'num_us1', kind: 'sms', usd: -0.012, note: 'SMS إلى +12025550174' },
    { id: 't_h6', at: iso(-11.0), numberId: 'num_us1', kind: 'call', usd: -0.065, note: 'مكالمة إلى +16465550147 — 5 د' },
    { id: 't_h7', at: iso(-14.5), numberId: 'num_us1', kind: 'topup', usd: 3, note: 'شحن رصيد — Visa •••• 4242' },
    { id: 't_h8', at: iso(-16.2), numberId: 'num_us1', kind: 'call', usd: -0.026, note: 'مكالمة واردة من +12025550174 — 2 د' },
    { id: 't_h9', at: iso(-19.8), numberId: 'num_us1', kind: 'sms', usd: -0.012, note: 'SMS إلى +13105550123' },
    { id: 't_h10', at: iso(-23.4), numberId: 'num_us1', kind: 'call', usd: -0.052, note: 'مكالمة إلى +12125550188 — 4 د' },
    { id: 't_h11', at: iso(-27.9), numberId: 'num_us1', kind: 'call', usd: -0.013, note: 'مكالمة واردة من +13125550199 — 1 د' },
  ];
  // Each number's balance is what its own top-ups and charges add up to.
  for (const n of numbers) n.balance = r4(tx.filter((t) => t.numberId === n.id).reduce((a, t) => a + t.usd, 0));
  return {
    numbers,
    logs,
    tx,
    docs: { GB: { status: 'approved', files: { address: 'utility-bill-london.pdf' } } },
    voiceAgent: {
      greeting: 'أهلًا بك، معك المساعد الصوتي. كيف أقدر أساعدك اليوم؟',
      instructions: VOICE_PROMPT_TEMPLATES[0].text,
      useKnowledgeBase: true,
      sources: [],
      dialect: 'white',
      voice: 'v_bilal',
      collect: ['caller_name', 'caller_phone', 'request_reason', 'urgency', 'preferred_callback_time', 'language_dialect'],
      transferOnRequest: true,
      transferUrgent: false,
    },
  };
}

function load(): ReturnType<typeof seed> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const base = seed();
      const saved = JSON.parse(raw) as Partial<typeof base>;
      const va = { ...base.voiceAgent, ...(saved.voiceAgent ?? {}) };
      if (!VOICE_AI.dialects.includes(va.dialect)) va.dialect = VOICE_AI.dialects[0];
      va.voice = validVoice(va.dialect, va.voice);
      const out = { ...base, ...saved, voiceAgent: va };
      if (!out.logs.some((l) => l.text) && out.numbers.some((n) => n.id === 'num_us1')) {
        out.logs = [...SMS_SEED_LOGS, ...out.logs.filter((l) => l.id !== 'l3')];
      }
      return out;
    }
  } catch {
    /* seed */
  }
  return seed();
}

/** «28 ديسمبر» */
const formatDateShort = (at: string): string => new Date(at).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long' });

/** One more month from the current renewal date; reminders start over. */
function renewed(n: OwnedNumber): OwnedNumber {
  const from = n.renewsAt ? +new Date(n.renewsAt) : Date.now();
  return { ...n, status: 'active', renewsAt: new Date(from + 30 * 86_400_000).toISOString(), retryAt: undefined, renewalNotices: [] };
}

function notify(permission: PermissionKey, title: string, body: string, link: string): void {
  useDataStore.getState().pushNotification({ title, body, type: 'system', link, audience: { permission } });
}

export const useNumbersStore = create<NumbersState>((set, get) => {
  const save = (): void => {
    const { numbers, logs, tx, docs, voiceAgent } = get();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ numbers, logs, tx, docs, voiceAgent }));
    } catch {
      /* ignore */
    }
  };
  /** Takes `usd` off one number's balance; tops it up (auto) or raises the popup once it runs out. */
  const charge = (numberId: string, usd: number, kind: NumbersTx['kind'], note: string, split?: NumbersTx['split']): void => {
    set((s) => ({
      numbers: s.numbers.map((n) => (n.id === numberId ? { ...n, balance: r4(n.balance - usd) } : n)),
      tx: [{ id: uid('t'), at: iso(), numberId, kind, usd: -usd, note, split }, ...s.tx],
    }));
    const n = get().numbers.find((x) => x.id === numberId);
    if (!n) return;
    const before = n.balance + usd;
    if (n.balance >= minMinuteUsd(n)) {
      // Once, on the way down.
      if (isLowBalance(n) && before > LOW_BALANCE_USD) {
        notify('numbers.manage', 'رصيد رقم على وشك النفاد', `تبقّى ${moneyExact(n.balance)} في رصيد ${ltr(n.e164)}. اشحنه لتستمر المكالمات.`, `/numbers/${n.id}?topup=1`);
      }
      return;
    }
    if (n.autoRecharge.on) {
      get().topUp(numberId, n.autoRecharge.amountUsd, 'شحن تلقائي — Visa •••• 4242');
      notify('numbers.manage', 'شحن تلقائي', `تم شحن ${moneyExact(n.autoRecharge.amountUsd)} في رصيد ${ltr(n.e164)} من بطاقتك.`, `/numbers/${n.id}?tab=tx`);
      return;
    }
    if (before >= minMinuteUsd(n)) {
      notify('numbers.manage', 'نفد رصيد رقم', `توقفت مكالمات ${ltr(n.e164)} ورسائله. اشحن الرصيد لاستئنافها.`, `/numbers/${n.id}?topup=1`);
    }
    if (!get().balanceAlert) set({ balanceAlert: { numberId, kind: 'empty' } });
  };
  /** Docs approved: every number reserved in this country now waits for its first-month payment. */
  const activateCountry = (country: string): void => {
    set((s) => ({
      numbers: s.numbers.map((n) => (n.country === country && (n.status === 'in_review' || n.status === 'pending_docs') ? { ...n, status: 'pending_payment' } : n)),
    }));
  };

  return {
    ...load(),
    setVoiceAgent: (v) => {
      set({ voiceAgent: v });
      save();
    },
    logAiCall: (numberId, from, name, durationSec, scenario, billTo) => {
      const n = numberId ? get().numbers.find((x) => x.id === numberId) : undefined;
      const sc = VOICE_SCENARIOS[scenario % VOICE_SCENARIOS.length];
      const minutes = Math.max(1, Math.ceil(durationSec / 60));
      const callCost = n ? r4(minutes * (countryOf(n.country)?.inboundPerMinUsd ?? 0)) : 0;
      const aiCost = r4(minutes * VOICE_AI.perMinUsd);
      const rec = n?.record ? r4(minutes * RECORDING.perMinUsd) : 0;
      const cost = r4(callCost + aiCost + rec);
      const owner = get().numbers.find((x) => x.id === (numberId ?? billTo));
      const want = (owner?.voiceAgent ?? get().voiceAgent).collect;
      const all: Record<VoiceField, string> = {
        caller_name: name || '—',
        caller_phone: from,
        request_reason: sc.reason,
        urgency: sc.urgency,
        preferred_callback_time: sc.callback,
        language_dialect: sc.dialect,
      };
      const fields = Object.fromEntries(want.map((k) => [k, all[k]])) as Partial<Record<VoiceField, string>> & { urgency?: Urgency };
      const id = uid('l');
      set((s) => ({
        logs: [
          {
            id, at: iso(), numberId: numberId ?? billTo ?? '', kind: 'call_in', peer: from, durationSec, costUsd: cost, status: 'completed',
            recording: rec ? { costUsd: rec } : undefined,
            ai: { costUsd: aiCost, summary: sc.summary, transcript: sc.lines, fields },
            test: !numberId || undefined,
          },
          ...s.logs,
        ],
      }));
      const parts = [rec ? 'تسجيل' : ''].filter(Boolean);
      const payer = numberId ?? billTo;
      if (payer) charge(
        payer,
        cost,
        'call',
        n ? `مكالمة واردة من ${from} — ${minutes} د · المساعد الصوتي${parts.length ? ` + ${parts.join(' + ')}` : ''}` : `تجربة المساعد الصوتي — ${minutes} د`,
        { callUsd: callCost, aiUsd: aiCost, recordingUsd: rec || undefined },
      );
      save();
      return id;
    },
    linkConversation: (logId, conversationId) => {
      set((s) => ({ logs: s.logs.map((l) => (l.id === logId && l.ai ? { ...l, ai: { ...l.ai, conversationId } } : l)) }));
      save();
    },
    topUp: (numberId, usd, note) => {
      set((s) => ({
        numbers: s.numbers.map((n) => (n.id === numberId ? { ...n, balance: r4(n.balance + usd) } : n)),
        tx: [{ id: uid('t'), at: iso(), numberId, kind: 'topup', usd, note: note ?? 'شحن رصيد — Visa •••• 4242' }, ...s.tx],
      }));
      save();
    },
    balanceAlert: null,
    setBalanceAlert: (v) => set({ balanceAlert: v }),
    setAutoRecharge: (numberId, v) => {
      set((s) => ({ numbers: s.numbers.map((n) => (n.id === numberId ? { ...n, autoRecharge: v } : n)) }));
      save();
    },
    buy: (country, type, e164, { paid, route, record, balanceUsd }) => {
      const c = countryOf(country);
      const offer = c?.offers.find((o) => o.type === type);
      if (!c || !offer) return { error: 'هذا النوع غير متاح في هذه الدولة' };
      if (get().numbers.some((n) => n.e164 === e164)) return { error: 'هذا الرقم لديك بالفعل' };
      const docsState = get().docs[country]?.status;
      const docsOk = c.docs.length === 0 || docsState === 'approved';
      const n: OwnedNumber = {
        id: uid('num'),
        e164,
        country,
        type,
        caps: offer.caps,
        monthlyUsd: offer.monthlyUsd,
        status: docsOk ? (paid ? 'active' : 'pending_payment') : docsState === 'in_review' ? 'in_review' : 'pending_docs',
        label: `${c.nameAr} — ${TYPE_LABEL[type]}`,
        route,
        autoRenew: true,
        record: !!record,
        boughtAt: iso(),
        renewsAt: docsOk && paid ? iso(30) : undefined,
        balance: 0,
        autoRecharge: { on: false, amountUsd: 10 },
      };
      set((s) => ({ numbers: [n, ...s.numbers] }));
      save();
      if (n.status === 'active' && balanceUsd) get().topUp(n.id, balanceUsd, 'رصيد البداية — مع شراء الرقم');
      return { id: n.id };
    },
    activatePaid: (id, balanceUsd) => {
      const n0 = get().numbers.find((x) => x.id === id);
      if (n0 && isLive(n0) && n0.renewsAt) {
        // Paying a renewal by hand: the next month starts from the current renewal date.
        set((s) => ({ numbers: s.numbers.map((n) => (n.id === id ? renewed(n) : n)) }));
        save();
        return;
      }
      set((s) => ({ numbers: s.numbers.map((n) => (n.id === id ? { ...n, status: 'active', renewsAt: iso(30) } : n)) }));
      save();
      if (balanceUsd) get().topUp(id, balanceUsd, 'رصيد البداية — مع تفعيل الرقم');
    },
    lastRangAt: {},
    onCall: [],
    setOnCall: (agentId, on) => set((s) => ({ onCall: on ? [...new Set([...s.onCall, agentId])] : s.onCall.filter((x) => x !== agentId) })),
    pickAgent: (numberId) => {
      const n = get().numbers.find((x) => x.id === numberId);
      if (!n) return null;
      const { agents } = useDataStore.getState();
      const { lastRangAt, onCall } = get();
      const free = routeAgentIds(n)
        .map((id) => agents.find((a) => a.id === id))
        .filter((a): a is NonNullable<typeof a> => !!a && !a.isAi && a.status === 'online' && !onCall.includes(a.id));
      if (free.length === 0) return null;
      // rotate: longest since their last call first (never called counts as longest). order / all: the list's order.
      if ((n.route.strategy ?? 'rotate') === 'rotate') free.sort((a, b) => (lastRangAt[a.id] ?? '').localeCompare(lastRangAt[b.id] ?? ''));
      const pick = free[0].id;
      set((s) => ({ lastRangAt: { ...s.lastRangAt, [pick]: new Date().toISOString() } }));
      return pick;
    },
    logIncoming: (numberId, from, durationSec, routed) => {
      const n = get().numbers.find((x) => x.id === numberId);
      if (!n) return;
      // All busy: the line answers to play the message, so one inbound minute is charged.
      if (routed?.allBusy) {
        const cost = r4(countryOf(n.country)?.inboundPerMinUsd ?? 0);
        const vm = n.route.noAnswer === 'voicemail';
        set((s) => ({ logs: [{ id: uid('l'), at: iso(), numberId, kind: 'call_in', peer: from, durationSec: vm ? 35 : 10, costUsd: cost, status: 'missed', allBusy: true, voicemail: vm ? { transcript: 'مرحبًا، أردت الاستفسار عن طلبي، أرجو الاتصال بي.', departmentId: n.route.departmentId ?? '' } : undefined }, ...s.logs] }));
        notify('numbers.view', vm ? 'بريد صوتي جديد' : 'مكالمة فائتة', vm ? `ترك ${ltr(from)} رسالة صوتية على ${n.label}.` : `اتصل ${ltr(from)} على ${n.label} وكان جميع الموظفين مشغولين.`, `/numbers/${n.id}?tab=logs`);
        if (cost > 0) charge(numberId, cost, 'call', `مكالمة واردة من ${from} — 1 د · ${vm ? 'بريد صوتي' : 'جميع الموظفين مشغولون'}`);
        save();
        return;
      }
      const answered = durationSec !== null;
      const minutes = answered ? Math.max(1, Math.ceil(durationSec / 60)) : 0;
      const callCost = r4(minutes * (countryOf(n.country)?.inboundPerMinUsd ?? 0));
      const rec = answered && n.record ? r4(minutes * RECORDING.perMinUsd) : 0;
      const cost = r4(callCost + rec);
      set((s) => ({ logs: [{ id: uid('l'), at: iso(), numberId, kind: 'call_in', peer: from, durationSec: durationSec ?? undefined, costUsd: cost, status: answered ? 'completed' : 'missed', recording: rec ? { costUsd: rec } : undefined, agentId: routed?.agentId }, ...s.logs] }));
      if (!answered) notify('numbers.view', 'مكالمة فائتة', `اتصل ${ltr(from)} على ${n.label} ولم يُرد عليه.`, `/numbers/${n.id}?tab=logs`);
      if (cost > 0) charge(numberId, cost, 'call', `مكالمة واردة من ${from} — ${minutes} د${rec ? ' + تسجيل' : ''}`, rec ? { callUsd: callCost, recordingUsd: rec } : undefined);
      save();
    },
    submitDocs: (country, files) => {
      set((s) => ({
        docs: { ...s.docs, [country]: { status: 'in_review', files } },
        numbers: s.numbers.map((n) => (n.country === country && n.status === 'pending_docs' ? { ...n, status: 'in_review' } : n)),
      }));
      save();
      // Demo: the provider's review answers after a few seconds (real reviews take 1–3 working days).
      window.setTimeout(() => {
        if (get().docs[country]?.status !== 'in_review') return;
        set((s) => ({ docs: { ...s.docs, [country]: { ...s.docs[country], status: 'approved' } } }));
        activateCountry(country);
        save();
        get().numbers.filter((n) => n.country === country && n.status === 'pending_payment').forEach((n) => {
          notify('numbers.manage', 'اعتُمدت المستندات', `ادفع الاشتراك الأول لتفعيل ${ltr(n.e164)}.`, `/numbers/${n.id}?pay=1`);
        });
      }, 6000);
    },
    update: (id, patch) => {
      set((s) => ({ numbers: s.numbers.map((n) => (n.id === id ? { ...n, ...patch } : n)) }));
      save();
    },
    release: (id) => {
      set((s) => ({ numbers: s.numbers.filter((n) => n.id !== id) }));
      save();
    },
    logCall: (numberId, to, durationSec) => {
      const n = get().numbers.find((x) => x.id === numberId);
      if (!n || !isLive(n)) return 'الرقم غير مفعّل';
      const minutes = Math.max(1, Math.ceil(durationSec / 60));
      const callCost = r4(minutes * rateTo(to).callUsd);
      const rec = n.record ? r4(minutes * RECORDING.perMinUsd) : 0;
      const cost = r4(callCost + rec);
      set((s) => ({ logs: [{ id: uid('l'), at: iso(), numberId, kind: 'call_out', peer: to, durationSec, costUsd: cost, status: 'completed', recording: rec ? { costUsd: rec } : undefined }, ...s.logs] }));
      charge(numberId, cost, 'call', `مكالمة إلى ${to} — ${minutes} د${rec ? ' + تسجيل' : ''}`, rec ? { callUsd: callCost, recordingUsd: rec } : undefined);
      save();
      return null;
    },
    logUnconnected: (numberId, to, status) => {
      set((s) => ({ logs: [{ id: uid('l'), at: iso(), numberId, kind: 'call_out', peer: to, costUsd: 0, status }, ...s.logs] }));
      save();
    },
    sendSms: (numberId, to, text) => {
      const n = get().numbers.find((x) => x.id === numberId);
      if (!n || !isLive(n)) return 'الرقم غير مفعّل';
      if (!n.caps.includes('sms')) return 'هذا الرقم لا يدعم الرسائل';
      const parts = smsParts(text);
      const cost = r4(parts * rateTo(to).smsUsd);
      if (n.balance < cost) return 'رصيد الرقم غير كافٍ';
      set((s) => ({ logs: [{ id: uid('l'), at: iso(), numberId, kind: 'sms_out', peer: to, text: text.trim(), costUsd: cost, status: 'delivered' }, ...s.logs] }));
      charge(numberId, cost, 'sms', `SMS إلى ${to}${parts > 1 ? ` — ${parts} أجزاء` : ''}`);
      save();
      return null;
    },
    runRenewals: () => {
      // Demo: the job runs in the signed-in client's browser, so its notices reach them (the server runs it for real).
      if (!useAuthStore.getState().isAuthenticated) return;
      const now = Date.now();
      const H = 3_600_000;
      const card = usePaymentMethodsStore.getState().defaultCard();
      const chargeOk = (n: OwnedNumber): boolean => !n.demoDeclines && !!card && cardChargeOk(card.expiry);
      const fee = (n: OwnedNumber): string => moneyExact(n.monthlyUsd);
      const link = (n: OwnedNumber): string => `/numbers/${n.id}`;
      let changed = false;
      const next = get().numbers.map((n0) => {
        let n = n0;
        if (n.status === 'active' && n.renewsAt) {
          const left = +new Date(n.renewsAt) - now;
          const date = formatDateShort(n.renewsAt);
          // Reminders: 5 and 3 days before, only while the charge hasn't happened yet.
          for (const d of RENEWAL.noticeDays) {
            const key = `${n.renewsAt}|${d}`;
            if (left <= d * 24 * H && left > RENEWAL.chargeHoursBefore * H && !(n.renewalNotices ?? []).includes(key)) {
              notify(
                'numbers.manage',
                `يتجدد رقم بعد ${d === 5 ? '5' : '3'} أيام`,
                n.autoRenew
                  ? `يتجدد ${ltr(n.e164)} في ${date}. سيُخصم ${fee(n)} من بطاقتك قبل الموعد بيومين، فتأكد من صلاحيتها وكفاية رصيدها.`
                  : `ينتهي اشتراك ${ltr(n.e164)} في ${date}، والتجديد التلقائي متوقف. جدّده قبل الموعد ليبقى الرقم فعّالًا.`,
                link(n),
              );
              n = { ...n, renewalNotices: [...(n.renewalNotices ?? []), key] };
              changed = true;
            }
          }
          if (n.autoRenew && left <= RENEWAL.chargeHoursBefore * H) {
            changed = true;
            if (chargeOk(n)) {
              notify('numbers.manage', 'تم تجديد رقم', `تم خصم ${fee(n)} من بطاقتك، وتجدد ${ltr(n.e164)} لشهر آخر.`, link(n));
              n = renewed(n);
            } else {
              notify('numbers.manage', 'تعذّر تجديد رقم', `تعذّر خصم ${fee(n)} من بطاقتك لتجديد ${ltr(n.e164)}. سنحاول مرة أخرى بعد 24 ساعة، وإن تعذّر الدفع ينتهي الاشتراك ويتوقف الرقم.`, link(n));
              n = { ...n, status: 'payment_failed', retryAt: new Date(now + RENEWAL.retryAfterHours * H).toISOString() };
            }
          } else if (!n.autoRenew && left <= (RENEWAL.chargeHoursBefore - RENEWAL.retryAfterHours) * H) {
            // Manual renewal not paid by the last day: the rent ends before the provider bills the next month.
            notify('numbers.manage', 'انتهى اشتراك رقم', `لم يُجدَّد ${ltr(n.e164)}، فانتهى اشتراكه وتوقف الرقم.`, link(n));
            n = { ...n, status: 'ended', endedAt: iso() };
            changed = true;
          }
        } else if (n.status === 'payment_failed' && n.retryAt && +new Date(n.retryAt) <= now) {
          changed = true;
          if (chargeOk(n)) {
            notify('numbers.manage', 'تم تجديد رقم', `نجح الخصم في المحاولة الثانية، وتجدد ${ltr(n.e164)} لشهر آخر.`, link(n));
            n = renewed(n);
          } else {
            notify('numbers.manage', 'انتهى اشتراك رقم', `تعذّر الدفع مرة أخرى، فانتهى اشتراك ${ltr(n.e164)} وتوقف الرقم.`, link(n));
            n = { ...n, status: 'ended', endedAt: iso(), retryAt: undefined };
          }
        }
        return n;
      });
      if (changed) {
        set({ numbers: next });
        save();
      }
    },
    reset: () => {
      set(seed());
      save();
    },
  };
});

/** Numbers on offer for a search — the provider's inventory, mocked deterministically. */
export function searchAvailable(country: string, type: NumberType, contains: string): string[] {
  const c = countryOf(country);
  if (!c || !c.offers.some((o) => o.type === type)) return [];
  const want = contains.replace(/\D/g, '');
  const prefix: Record<string, Record<NumberType, string>> = {
    US: { local: '1415555', mobile: '1415555', tollfree: '1888555' },
    GB: { local: '44207946', mobile: '4477009', tollfree: '44800' },
    DE: { local: '49301234', mobile: '4915123', tollfree: '49800' },
    AE: { local: '9714', mobile: '97150', tollfree: '971800' },
    EG: { local: '20225', mobile: '2010', tollfree: '20800' },
  };
  // Other countries: shaped like a real number there (the number plan's example, its tail varied).
  const example = getExampleNumber(country as CountryCode, examples)?.nationalNumber;
  const cc = c.dial.replace('+', '');
  const base = prefix[country]?.[type] ?? (example ? cc + example.slice(0, Math.ceil(example.length / 2)) : cc);
  const out: string[] = [];
  const total = c.dial === '+1' ? 11 : example && !prefix[country] ? cc.length + example.length : base.length + 6;
  // Types that share a prefix get different tails, so one number is never offered as two types.
  const seedOf = { local: 1013, mobile: 4271, tollfree: 6829 }[type];
  for (let i = 0; out.length < 8 && i < 400; i++) {
    const tail = String((i * 7919 + seedOf) % 10 ** (total - base.length)).padStart(total - base.length, '0');
    const num = base + tail;
    if (!want || num.includes(want)) out.push(`+${num}`);
  }
  return out;
}

/** Demo card charge: an expired card is declined (stands for «no funds»), anything else goes through. */
export function cardChargeOk(expiry: string): boolean {
  const [mm, yy] = expiry.split('/').map(Number);
  if (!mm || !yy) return false;
  return new Date(2000 + yy, mm, 1).getTime() > Date.now();
}

// The rent cycle runs when the app opens and every minute after (the server runs it as a scheduled job).
if (typeof window !== 'undefined') {
  window.setTimeout(() => useNumbersStore.getState().runRenewals(), 1500);
  useAuthStore.subscribe((st, prev) => {
    if (st.isAuthenticated && !prev.isAuthenticated) window.setTimeout(() => useNumbersStore.getState().runRenewals(), 1500);
  });
  window.setInterval(() => useNumbersStore.getState().runRenewals(), 60_000);
}

/**
 * Chat templates: a fixed script of steps (messages, questions, buttons, lists) that the
 * client sends automatically to a customer on WhatsApp with the customer's first message. This file holds the model, the checks run before publishing
 * and the runner that walks a customer through the steps.
 */

export type StepType = 'msg' | 'ask' | 'btn' | 'list' | 'agent' | 'end' | 'catalog' | 'checkout';
export type AnswerKind = 'any' | 'number' | 'email' | 'phone';
/**
 * Where a step leads: the next step, a hand-over to any staff member, a hand-over to one
 * department (`dept:<departmentId>`), the end, or a step by id.
 */
export type StepTarget = 'next' | 'agent' | 'end' | (string & {});

export const DEPT_PREFIX = 'dept:';
export function deptTarget(departmentId: string): StepTarget {
  return `${DEPT_PREFIX}${departmentId}`;
}
/** The department a target hands over to, or null when it is not a department hand-over. */
export function deptOf(target: StepTarget | undefined): string | null {
  return target && target.startsWith(DEPT_PREFIX) ? target.slice(DEPT_PREFIX.length) : null;
}

export interface StepOption {
  label: string;
  go: StepTarget;
}

/** A size of a store item, with its own stock (null = unlimited). */
export interface ShopSize {
  label: string;
  stock: number | null;
}

export interface ShopItem {
  id: string;
  title: string;
  desc: string;
  price: number;
  /** null = unlimited. An item with 0 left is not shown. */
  stock: number | null;
  /** Picture shown on the item's card. Without pictures the items go as a list. */
  image?: string;
  sizes?: ShopSize[];
}

/** «منتجات / منيو»: items the customer picks from, with sizes, quantity and a cart. */
export interface CatalogConfig {
  items: ShopItem[];
  currency: string;
  pickLabel: string;
  askQty: boolean;
  /** The customer can add more than one item before checking out. */
  cart: boolean;
  /** Where «أضف صنفًا آخر» leads; absent shows this step's items again. */
  moreGo?: StepTarget;
}

/** «إتمام الطلب»: cart summary, delivery location, payment and the order number. */
export interface CheckoutConfig {
  askLocation: boolean;
  cod: boolean;
  /** Online payment link (https), or empty. */
  payUrl: string;
  doneText: string;
}

export interface ChatStep {
  id: string;
  type: StepType;
  text: string;
  /** msg / ask: where it goes afterwards. */
  go: StepTarget;
  /** ask: how the answer is checked. */
  valid: AnswerKind;
  /** list: the label of the button that opens the list. */
  btnLabel?: string;
  /** btn / list: the choices. */
  opts?: StepOption[];
  /** agent: the department the conversation is handed to. Absent means any available staff member. */
  dept?: string;
  /** msg / ask / btn: a picture sent with the text. WhatsApp does not allow one on list messages. */
  image?: string;
  /** catalog: the items. */
  shop?: CatalogConfig;
  /** checkout: how the order is completed. */
  checkout?: CheckoutConfig;
}

/** Shop defaults (stage wording). */
export const SHOP_TEXT = {
  currency: 'ر.س',
  pickLabel: 'اختر هذا',
  sizeText: '📏 اختر المقاس (المعروض متوفر فقط):',
  qtyText: 'كم الكمية؟ اختر أو اكتب الرقم 🔢',
  cartText: '🛒 سلتك الآن:',
  moreLabel: '➕ أضف صنفًا آخر',
  doneLabel: '✅ إتمام الطلب',
  totalLabel: 'الإجمالي',
  locationText: '📍 أرسل موقع التوصيل بالضغط على الزر، أو اكتب العنوان بالتفصيل.',
  sendLocation: '📍 إرسال الموقع',
  sampleAddress: 'حي العليا، الرياض',
  codLabel: '💵 عند الاستلام',
  payLabel: '💳 ادفع أونلاين',
  payText: 'كيف تحب أن تدفع؟',
  doneText: '✅ تم استلام طلبك رقم #{order} بإجمالي {total}',
};
export const MAX_SHOP_ITEMS = 10;
export const MAX_SIZES = 10;
export const MAX_ITEM_TITLE = 24;
/** Steps that take a picture. */
export const IMAGE_STEPS: StepType[] = ['msg', 'ask', 'btn'];

export function isStoreTemplate(t: ChatTemplate): boolean {
  return t.steps.some((s) => s.type === 'catalog');
}

/** The first item picture of a store template, for its thumbnail. */
export function storeThumb(t: ChatTemplate): string | undefined {
  for (const s of t.steps) {
    const img = s.shop?.items.find((i) => i.image)?.image;
    if (img) return img;
  }
  return undefined;
}

const leftOf = (x: { stock: number | null }): boolean => x.stock === null || x.stock > 0;
/** The items the customer sees: in stock, and with at least one size in stock when it has sizes. */
export function visibleItems(c: CatalogConfig): ShopItem[] {
  return c.items.filter((i) => leftOf(i) && (!i.sizes?.length || i.sizes.some(leftOf)));
}

export function money(n: number, currency: string): string {
  return `${Number.isInteger(n) ? n : n.toFixed(2)} ${currency}`;
}

/**
 * Every template is sent automatically with the customer's first message (a new customer, or a
 * message after the conversation was closed), on the template's numbers. A number has at most one
 * switched-on template, so there is nothing to choose between. The fields are kept only so older
 * saved templates load; none of them is used.
 */
export interface ChatTemplateTriggers {
  first: boolean;
  kw: boolean;
  kws: string[];
  off: boolean;
}

export const NO_TRIGGERS: ChatTemplateTriggers = { first: false, kw: false, kws: [], off: false };

/** Clears the trigger options of a template saved before they were removed. */
export function normalizeTriggers(t: ChatTemplate): ChatTemplate {
  return { ...t, triggers: { ...NO_TRIGGERS, kws: [] } };
}

export interface ChatTemplate {
  id: string;
  name: string;
  status: 'published' | 'draft';
  /** A published template can be switched off without losing it. */
  active: boolean;
  triggers: ChatTemplateTriggers;
  /** Sent with the choices again when the customer answers with something else. */
  retry: string;
  /** Minutes of silence before the single reminder. */
  timeout: number;
  remind: string;
  steps: ChatStep[];
  /** The WhatsApp numbers (channel ids) the template works on. At least one to publish. */
  channelIds: string[];
  /**
   * For each of its numbers, the staff member the conversation goes to when the customer answers
   * outside the choices (or a wrong answer) twice. Required for every number to publish.
   */
  fallbackAgents: Record<string, string>;
  updatedAt: string;
}

export const STEP_TYPES: Record<StepType, { title: string; hint: string }> = {
  msg: { title: 'رسالة نصية', hint: 'رسالة يرسلها القالب ثم ينتقل للخطوة التالية مباشرة' },
  ask: { title: 'سؤال مفتوح', hint: 'سؤال يكتب العميل إجابته بنفسه' },
  btn: { title: 'أزرار اختيار', hint: 'حتى 3 أزرار، ولكل زر مسار' },
  list: { title: 'قائمة اختيارات', hint: 'حتى 10 اختيارات، ولكل اختيار مسار' },
  agent: { title: 'تحويل لموظف', hint: 'يوقف القالب ويحوّل المحادثة لموظف' },
  end: { title: 'إنهاء القالب', hint: 'رسالة ختامية ثم ينتهي القالب' },
  catalog: { title: 'منتجات / منيو', hint: 'كاروسيل صور بالسعر والمخزون، مقاسات وكمية وسلة' },
  checkout: { title: 'إتمام الطلب', hint: 'ملخص السلة، الموقع، طريقة الدفع وتأكيد برقم الطلب' },
};
export const STORE_STEP_TYPES: StepType[] = ['catalog', 'checkout'];

export const ANSWER_KINDS: Record<AnswerKind, string> = {
  any: 'أي نص',
  number: 'رقم',
  email: 'بريد إلكتروني',
  phone: 'رقم جوال',
};

export const MAX_BUTTONS = 3;
export const MAX_LIST_ITEMS = 10;
/** WhatsApp's own limit on a button or list label. */
export const MAX_OPTION_LENGTH = 20;
export const MIN_OPTIONS = 2;
export const REMINDER_CHOICES: Array<[number, string]> = [
  [30, '30 دقيقة'],
  [60, 'ساعة'],
  [180, '3 ساعات'],
  [360, '6 ساعات'],
];
export const DEFAULT_RETRY = 'من فضلك اختر من الاختيارات التالية:';
export const DEFAULT_REMIND = 'هل ما زلت معنا؟ يمكنك الإكمال من حيث توقفت.';
export const CUSTOMER_NAME_TAG = '{اسم العميل}';

let counter = 0;
export function newId(prefix: string): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

export function newStep(type: StepType): ChatStep {
  const step: ChatStep = { id: newId('st'), type, text: '', go: 'next', valid: 'any' };
  if (type === 'btn' || type === 'list') step.opts = [{ label: '', go: 'next' }, { label: '', go: 'next' }];
  if (type === 'list') step.btnLabel = 'عرض الخيارات';
  if (type === 'catalog') {
    step.text = 'اختر من الأصناف 👇';
    step.shop = { items: [newShopItem()], currency: SHOP_TEXT.currency, pickLabel: SHOP_TEXT.pickLabel, askQty: true, cart: true };
  }
  if (type === 'checkout') {
    step.checkout = { askLocation: true, cod: true, payUrl: '', doneText: SHOP_TEXT.doneText };
  }
  return step;
}

export function newShopItem(): ShopItem {
  return { id: newId('it'), title: '', desc: '', price: 0, stock: null };
}

export function blankTemplate(name = ''): ChatTemplate {
  return {
    id: newId('ct'),
    name,
    status: 'draft',
    active: true,
    triggers: { ...NO_TRIGGERS, kws: [] },
    retry: DEFAULT_RETRY,
    timeout: 60,
    remind: DEFAULT_REMIND,
    steps: [],
    channelIds: [],
    fallbackAgents: {},
    updatedAt: new Date().toISOString(),
  };
}

/** Same template with fresh ids; the paths between steps follow the new ids. */
export function cloneTemplate(t: ChatTemplate, patch: Partial<ChatTemplate> = {}): ChatTemplate {
  const copy: ChatTemplate = JSON.parse(JSON.stringify(t));
  const map = new Map<string, string>();
  copy.steps.forEach((s) => {
    const id = newId('st');
    map.set(s.id, id);
    s.id = id;
  });
  const remap = (g: StepTarget): StepTarget => map.get(g) ?? g;
  copy.steps.forEach((s) => {
    s.go = remap(s.go);
    s.opts?.forEach((o) => { o.go = remap(o.go); });
    if (s.shop?.moreGo) s.shop.moreGo = remap(s.shop.moreGo);
    s.shop?.items.forEach((it) => { it.id = newId('it'); });
  });
  return { ...copy, id: newId('ct'), ...patch };
}

/** Arabic digits and punctuation stripped, so «٢» and «2.» match the same choice. */
export function normalizeReply(x: string): string {
  return x
    .trim()
    .toLowerCase()
    .replace(/[!؟?.،,]/g, '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

export function fillName(text: string, customerName: string): string {
  return text.split(CUSTOMER_NAME_TAG).join(customerName);
}

/** Does the template work on this WhatsApp number? */
export function worksOn(t: ChatTemplate, channelId: string | undefined): boolean {
  return !channelId || (t.channelIds ?? []).includes(channelId);
}

/** A published, switched-on template other than `t` — the kind that holds its numbers. */
function holdsNumbers(x: ChatTemplate, t: ChatTemplate): boolean {
  return x.id !== t.id && x.status === 'published' && x.active;
}

/** For each number, the other switched-on template already working on it (numbers held by none are absent). */
export function numbersTakenBy(t: ChatTemplate, all: ChatTemplate[]): Map<string, ChatTemplate> {
  const taken = new Map<string, ChatTemplate>();
  all.filter((x) => holdsNumbers(x, t)).forEach((x) => (x.channelIds ?? []).forEach((c) => { if (!taken.has(c)) taken.set(c, x); }));
  return taken;
}

/**
 * A number works with one switched-on template only. Returns why `t` cannot be switched on or
 * published alongside the others, or null. `numberName` turns a channel id into its display name.
 */
export function findConflict(t: ChatTemplate, all: ChatTemplate[], numberName: (id: string) => string = (id) => id): string | null {
  const taken = numbersTakenBy(t, all);
  const clash = (t.channelIds ?? []).find((c) => taken.has(c));
  if (!clash) return null;
  return `الرقم «${numberName(clash)}» عليه قالب آخر مفعّل («${taken.get(clash)!.name}»)`;
}

/** The staff who can take a number's conversations: accepted their invitation and have access to it. */
export function agentsFor<A extends { id: string; invitationStatus: string; channels: string[] }>(agents: A[], channelId: string): A[] {
  return agents.filter((a) => a.invitationStatus === 'active' && a.channels.includes(channelId));
}

/**
 * The first number with no staff member (or one who can no longer take it) for the twice-wrong
 * hand-over, as a message, or null. `agentIdsFor` lists who can take a number.
 */
export function missingFallbackAgent(
  t: ChatTemplate,
  agentIdsFor: (channelId: string) => string[],
  numberName: (id: string) => string = (id) => id,
): string | null {
  const c = (t.channelIds ?? []).find((id) => !agentIdsFor(id).includes(t.fallbackAgents?.[id] ?? ''));
  return c ? `اختر الموظف الذي تُحوَّل له المحادثة على رقم «${numberName(c)}»` : null;
}

export interface TemplateIssue {
  message: string;
  tab: 'steps' | 'settings';
  stepId?: string;
}

/**
 * What stops a template being published, first problem only. `deptIds` are the departments
 * that exist now; a hand-over to a deleted one is caught here.
 */
export function validateForPublish(
  t: ChatTemplate,
  all: ChatTemplate[],
  deptIds?: string[],
  numberName?: (id: string) => string,
  agentIdsFor?: (channelId: string) => string[],
): TemplateIssue | null {
  if (!t.name.trim()) return { message: 'أدخل اسم القالب', tab: 'steps' };
  if (!t.steps.length) return { message: 'أضف خطوة واحدة على الأقل', tab: 'steps' };
  for (let i = 0; i < t.steps.length; i += 1) {
    const s = t.steps[i];
    const at = `الخطوة ${i + 1}: `;
    if (deptIds) {
      const targets = [s.go, ...(s.opts ?? []).map((o) => o.go)].map(deptOf);
      if (s.type === 'agent' && s.dept) targets.push(s.dept);
      if (targets.some((d) => d && !deptIds.includes(d))) {
        return { message: `${at}القسم المحدد لم يعد موجودًا، اختر قسمًا آخر`, tab: 'steps', stepId: s.id };
      }
    }
    if (s.type === 'catalog') {
      const items = s.shop?.items ?? [];
      const bad = (m: string): TemplateIssue => ({ message: `${at}${m}`, tab: 'steps', stepId: s.id });
      if (!items.length) return bad('أضف صنفًا واحدًا على الأقل');
      if (items.length > MAX_SHOP_ITEMS) return bad(`الخطوة تعرض ${MAX_SHOP_ITEMS} أصناف على الأكثر. قسّم الأصناف على أكثر من خطوة (مثلًا خطوة لكل قسم من المنيو)`);
      for (let k = 0; k < items.length; k += 1) {
        const it = items[k];
        if (!it.title.trim()) return bad(`أدخل اسم الصنف رقم ${k + 1}`);
        if (it.title.length > MAX_ITEM_TITLE) return bad(`اسم الصنف «${it.title}» يجب ألا يتجاوز ${MAX_ITEM_TITLE} حرفًا`);
        if (items.some((o, j) => j !== k && o.title.trim() === it.title.trim())) return bad(`الصنف «${it.title}» مكرر`);
        if (!(it.price > 0)) return bad(`سعر الصنف «${it.title}» لازم يكون أكبر من 0`);
        if (Math.round(it.price * 100) !== it.price * 100) return bad(`سعر الصنف «${it.title}» بحد أقصى خانتين عشريتين (مثل 10.25)`);
        if (!it.image) return bad(`الصنف «${it.title}» بدون صورة. ارفع صورته، فالعميل يرى الأصناف كروتًا بالصور`);
        if (it.sizes?.some((z) => !z.label.trim())) return bad(`كل مقاس للصنف «${it.title}» يحتاج اسمًا`);
        const labels = (it.sizes ?? []).map((z) => z.label.trim());
        if (new Set(labels).size !== labels.length) return bad(`مقاسات الصنف «${it.title}» مكررة`);
      }
      if (!(s.shop?.pickLabel ?? '').trim()) return bad(`أدخل نص زر الاختيار (حتى ${MAX_OPTION_LENGTH} حرفًا)`);
    }
    if (s.type === 'checkout') {
      const c = s.checkout;
      const bad = (m: string): TemplateIssue => ({ message: `${at}${m}`, tab: 'steps', stepId: s.id });
      if (!t.steps.slice(0, i).some((x) => x.type === 'catalog')) return bad('خطوة إتمام الطلب تحتاج خطوة منتجات قبلها');
      if (c?.payUrl && !/^https:\/\/\S+$/.test(c.payUrl.trim())) return bad('رابط الدفع يجب أن يبدأ بـ https://');
      if (!c?.cod && !c?.payUrl.trim()) return bad('اختر طريقة دفع واحدة على الأقل: رابط دفع أو الدفع عند الاستلام');
      if (!(c?.doneText ?? '').includes('{order}')) return bad('يجب أن تتضمن رسالة تأكيد الطلب رقم الطلب {order} ليتمكن العميل من السؤال عن طلبه');
      continue;
    }
    if (s.type !== 'agent' && !s.text.trim()) return { message: `${at}أدخل نص الرسالة`, tab: 'steps', stepId: s.id };
    if (s.type === 'list' && !(s.btnLabel ?? '').trim()) return { message: `${at}أدخل نص زر القائمة`, tab: 'steps', stepId: s.id };
    if (s.opts) {
      if (s.opts.some((o) => !o.label.trim())) return { message: `${at}أدخل نص كل خيار`, tab: 'steps', stepId: s.id };
      if (s.opts.some((o) => o.label.length > MAX_OPTION_LENGTH)) return { message: `${at}نص الخيار يجب ألا يتجاوز ${MAX_OPTION_LENGTH} حرفًا`, tab: 'steps', stepId: s.id };
      const labels = s.opts.map((o) => o.label.trim());
      if (new Set(labels).size !== labels.length) return { message: `${at}لا يمكن تكرار نص الخيار`, tab: 'steps', stepId: s.id };
    }
  }
  if (!(t.channelIds ?? []).length) return { message: 'اختر رقمًا واحدًا على الأقل يعمل عليه القالب', tab: 'settings' };
  const conflict = findConflict(t, all, numberName);
  if (conflict) return { message: conflict, tab: 'settings' };
  if (agentIdsFor) {
    const missing = missingFallbackAgent(t, agentIdsFor, numberName);
    if (missing) return { message: missing, tab: 'settings' };
  }
  return null;
}

/* ───────────────────────────── runner ───────────────────────────── */

export interface RunState {
  templateId: string;
  /** The step waiting for the customer, or null once the run has ended. */
  cur: string | null;
  /** Wrong answers at the current step. */
  attempts: number;
  /** The reminder has been sent once. */
  reminded: boolean;
  done: boolean;
  /** Store steps: where the customer is inside the current catalog or checkout step. */
  shop?: ShopPhase;
  /** Store steps: what the customer has picked so far. */
  cart?: CartLine[];
}

export interface CartLine {
  title: string;
  size?: string;
  qty: number;
  price: number;
  currency: string;
}

export type ShopPhase =
  | { at: 'pick' }
  | { at: 'size'; item: string }
  | { at: 'qty'; item: string; size?: string; max: number }
  | { at: 'cart' }
  | { at: 'location' }
  | { at: 'pay'; address: string };

export interface RunSink {
  /** A message to the customer; `step` is given when it carries choices. */
  bot: (text: string, step?: ChatStep) => void;
  /** A line about the run itself (handed over, ended, stopped). */
  sys: (text: string) => void;
  /** The run handed the conversation over: to a department, or (null) to any staff member. */
  handover?: (departmentId: string | null) => void;
  /** A department's name, or undefined when it no longer exists. */
  deptName?: (departmentId: string) => string | undefined;
  /** The run handed the conversation to this staff member (the number's twice-wrong hand-over). */
  assign?: (agentId: string) => void;
  /** A staff member's name, or undefined when they no longer exist. */
  agentName?: (agentId: string) => string | undefined;
}

export function newRunState(templateId: string): RunState {
  return { templateId, cur: null, attempts: 0, reminded: false, done: false };
}

const ANSWER_CHECKS: Record<AnswerKind, (raw: string) => boolean> = {
  any: () => true,
  number: (raw) => /^\d+([.,]\d+)?$/.test(normalizeReply(raw)),
  email: (raw) => /^\S+@\S+\.\S+$/.test(raw.trim()),
  phone: (raw) => /^\+?\d{8,15}$/.test(normalizeReply(raw).replace(/[\s-]/g, '')),
};

/** Walks one customer through a template. State is a plain object so the caller can keep it. */
export class ChatRunner {
  constructor(
    readonly template: ChatTemplate,
    readonly state: RunState,
    private readonly sink: RunSink,
    private readonly customerName: string,
    /** The number the run is on; picks the staff member for the twice-wrong hand-over. Absent in the editor preview. */
    private readonly channelId?: string,
  ) {}

  get done(): boolean { return this.state.done; }

  get current(): ChatStep | null {
    return this.state.cur ? this.template.steps.find((s) => s.id === this.state.cur) ?? null : null;
  }

  start(): void {
    if (!this.template.steps.length) { this.sink.sys('القالب لا يحتوي على خطوات'); this.state.done = true; return; }
    this.exec(this.template.steps[0].id);
  }

  /** The customer wrote something. Returns false when no run is waiting for it. */
  reply(text: string): boolean {
    const s = this.current;
    if (this.state.done || !s) return false;
    this.state.reminded = false;
    if (s.type === 'catalog' || s.type === 'checkout') { this.shopAnswer(s, text, null); return true; }
    if (s.type === 'ask') {
      if (ANSWER_CHECKS[s.valid](text)) { this.go(s.go, s.id); return true; }
      this.state.attempts += 1;
      if (this.state.attempts < 2) { this.sink.bot(`الرجاء إدخال ${ANSWER_KINDS[s.valid]} صحيح.`); return true; }
      this.toFallbackAgent();
      return true;
    }
    const opts = s.opts ?? [];
    const n = normalizeReply(text);
    const i = opts.findIndex((o, j) => normalizeReply(o.label) === n || n === String(j + 1));
    if (i >= 0) { this.go(opts[i].go, s.id); return true; }
    this.state.attempts += 1;
    if (this.state.attempts < 2) { this.sink.bot(this.template.retry, s); return true; }
    this.toFallbackAgent();
    return true;
  }

  /** The customer tapped a button or list item. */
  pick(index: number): void {
    const s = this.current;
    const o = s?.opts?.[index];
    if (s && (s.type === 'catalog' || s.type === 'checkout')) { this.state.reminded = false; this.shopAnswer(s, null, index); return; }
    if (!s || !o) return;
    this.state.reminded = false;
    this.go(o.go, s.id);
  }

  /** The options the customer can tap right now (store steps change them as the order goes). */
  get choices(): string[] {
    const s = this.current;
    if (!s) return [];
    if (s.type === 'catalog' || s.type === 'checkout') return this.shopChoices(s);
    return (s.opts ?? []).map((o) => o.label);
  }

  /* ───────── store steps ───────── */

  private cart(): CartLine[] {
    if (!this.state.cart) this.state.cart = [];
    return this.state.cart;
  }

  private shopChoices(s: ChatStep): string[] {
    const ph = this.state.shop;
    if (!ph) return [];
    const c = s.shop;
    if (ph.at === 'pick' && c) return visibleItems(c).map((i) => i.title);
    if (ph.at === 'size' && c) {
      const it = c.items.find((i) => i.id === ph.item);
      return (it?.sizes ?? []).filter(leftOf).map((z) => z.label);
    }
    if (ph.at === 'qty') return ['1', '2', '3'].filter((q) => Number(q) <= ph.max);
    if (ph.at === 'cart') return [SHOP_TEXT.moreLabel, SHOP_TEXT.doneLabel];
    if (ph.at === 'location') return [SHOP_TEXT.sendLocation];
    if (ph.at === 'pay') return this.payOptions(s).map((p) => p.label);
    return [];
  }

  private payOptions(s: ChatStep): Array<{ key: 'cod' | 'online'; label: string }> {
    const c = s.checkout;
    const out: Array<{ key: 'cod' | 'online'; label: string }> = [];
    if (c?.cod) out.push({ key: 'cod', label: SHOP_TEXT.codLabel });
    if (c?.payUrl.trim()) out.push({ key: 'online', label: SHOP_TEXT.payLabel });
    return out;
  }

  /** Sends a message with the choices the customer has now. */
  private ask(s: ChatStep, text: string): void {
    const labels = this.shopChoices(s);
    const ph = this.state.shop;
    const carousel = ph?.at === 'pick';
    this.sink.bot(text, {
      ...s,
      text,
      type: carousel ? 'catalog' : ph?.at === 'location' ? 'checkout' : 'btn',
      opts: labels.map((label) => ({ label, go: 'next' })),
    });
  }

  private showCatalog(s: ChatStep): void {
    const c = s.shop!;
    if (!visibleItems(c).length) {
      this.sink.sys('كل أصناف هذه الخطوة نفدت من المخزون، فتخطّاها القالب');
      this.go(s.go, s.id);
      return;
    }
    this.state.shop = { at: 'pick' };
    this.ask(s, fillName(s.text, this.customerName));
  }

  private addToCart(s: ChatStep, itemId: string, size: string | undefined, qty: number): void {
    const c = s.shop!;
    const it = c.items.find((i) => i.id === itemId);
    if (!it) return;
    const line = this.cart().find((l) => l.title === it.title && l.size === size);
    if (line) line.qty += qty;
    else this.cart().push({ title: it.title, size, qty, price: it.price, currency: c.currency });
    if (!c.cart) { this.state.shop = undefined; this.go(s.go, s.id); return; }
    this.state.shop = { at: 'cart' };
    this.ask(s, `${SHOP_TEXT.cartText}\n${this.cartLines()}`);
  }

  private cartLines(): string {
    const lines = this.cart().map((l) => `• ${l.title}${l.size ? ` (${l.size})` : ''} × ${l.qty} = ${money(l.price * l.qty, l.currency)}`);
    return [...lines, `${SHOP_TEXT.totalLabel}: ${this.cartTotal()}`].join('\n');
  }

  private cartTotal(): string {
    const cart = this.cart();
    const sum = cart.reduce((n, l) => n + l.price * l.qty, 0);
    return money(Math.round(sum * 100) / 100, cart[0]?.currency ?? SHOP_TEXT.currency);
  }

  private afterPickItem(s: ChatStep, it: ShopItem): void {
    const sizes = (it.sizes ?? []).filter(leftOf);
    if (sizes.length) { this.state.shop = { at: 'size', item: it.id }; this.ask(s, SHOP_TEXT.sizeText); return; }
    this.afterSize(s, it, undefined);
  }

  private afterSize(s: ChatStep, it: ShopItem, size: string | undefined): void {
    const z = it.sizes?.find((x) => x.label === size);
    const left = z ? z.stock : it.stock;
    const max = left === null ? 99 : left;
    if (!s.shop!.askQty) { this.addToCart(s, it.id, size, 1); return; }
    this.state.shop = { at: 'qty', item: it.id, size, max };
    this.ask(s, max < 99 ? `${SHOP_TEXT.qtyText}\nالمتاح ${max} قطع فقط` : SHOP_TEXT.qtyText);
  }

  private finishOrder(s: ChatStep, address: string, pay: 'cod' | 'online'): void {
    const c = s.checkout!;
    const order = String(1000 + Math.floor(Math.random() * 9000));
    const total = this.cartTotal();
    let text = c.doneText.split('{order}').join(order).split('{total}').join(total);
    if (pay === 'online') text += `\n💳 رابط الدفع: ${c.payUrl.trim()}`;
    this.sink.bot(text);
    const note = [
      `🛒 طلب جديد رقم #${order} من القالب`,
      this.cartLines(),
      pay === 'online' ? '💳 الدفع: إلكتروني (أُرسل رابط الدفع)' : '💵 الدفع: عند الاستلام',
      address ? `📍 العنوان: ${address}` : '',
    ].filter(Boolean).join('\n');
    this.sink.sys(note);
    this.state.cart = [];
    this.state.shop = undefined;
    this.go(s.go, s.id);
  }

  private toPayment(s: ChatStep, address: string): void {
    const opts = this.payOptions(s);
    if (opts.length === 1) { this.finishOrder(s, address, opts[0].key); return; }
    this.state.shop = { at: 'pay', address };
    this.ask(s, SHOP_TEXT.payText);
  }

  private startCheckout(s: ChatStep): void {
    if (!this.cart().length) { this.go(s.go, s.id); return; }
    this.sink.bot(`${SHOP_TEXT.cartText}\n${this.cartLines()}`);
    if (s.checkout!.askLocation) { this.state.shop = { at: 'location' }; this.ask(s, SHOP_TEXT.locationText); return; }
    this.toPayment(s, '');
  }

  /** A tap (index) or a typed reply (text) inside a store step. */
  private shopAnswer(s: ChatStep, text: string | null, index: number | null): void {
    const labels = this.shopChoices(s);
    const ph = this.state.shop;
    if (!ph) return;
    let i = index ?? -1;
    if (text !== null) {
      const n = normalizeReply(text);
      i = labels.findIndex((l, j) => normalizeReply(l) === n || n === String(j + 1));
    }
    const wrong = (): void => {
      this.state.attempts += 1;
      if (this.state.attempts < 2) { this.ask(s, this.template.retry); return; }
      this.toFallbackAgent();
    };
    if (ph.at === 'qty') {
      const q = text !== null ? Number(normalizeReply(text)) : Number(labels[i]);
      if (!Number.isInteger(q) || q < 1 || q > ph.max) {
        this.state.attempts += 1;
        if (this.state.attempts < 2) { this.ask(s, `اكتب الكمية رقمًا من 1 إلى ${ph.max}:`); return; }
        this.toFallbackAgent();
        return;
      }
      this.state.attempts = 0;
      this.addToCart(s, ph.item, ph.size, q);
      return;
    }
    if (ph.at === 'location') {
      if (i === 0) { this.sink.bot('📍 تم استلام موقعك'); this.toPayment(s, SHOP_TEXT.sampleAddress); return; }
      const addr = (text ?? '').trim();
      if (addr.length < 10) {
        this.state.attempts += 1;
        if (this.state.attempts < 2) { this.ask(s, 'العنوان قصير جدًا، اكتب العنوان بالتفصيل (المدينة والحي والشارع) أو أرسل موقعك 📍'); return; }
        this.toFallbackAgent();
        return;
      }
      this.toPayment(s, addr);
      return;
    }
    if (i < 0 || i >= labels.length) { wrong(); return; }
    this.state.attempts = 0;
    if (ph.at === 'pick') { this.afterPickItem(s, visibleItems(s.shop!)[i]); return; }
    if (ph.at === 'size') {
      const it = s.shop!.items.find((x) => x.id === ph.item)!;
      this.afterSize(s, it, labels[i]);
      return;
    }
    if (ph.at === 'cart') {
      if (i === 0) {
        const more = s.shop?.moreGo;
        if (more && more !== s.id) { this.state.shop = undefined; this.go(more, s.id); return; }
        this.showCatalog(s);
        return;
      }
      this.state.shop = undefined;
      this.go(s.go, s.id);
      return;
    }
    if (ph.at === 'pay') this.finishOrder(s, ph.address, this.payOptions(s)[i].key);
  }

  /** The silence timeout passed: one reminder, then the run stops. */
  noReply(): void {
    const s = this.current;
    if (this.state.done || !s) return;
    if (!this.state.reminded) {
      this.state.reminded = true;
      if (s.type === 'catalog' || s.type === 'checkout') this.ask(s, this.template.remind);
      else this.sink.bot(this.template.remind, s.opts ? s : undefined);
      return;
    }
    this.finish('توقف القالب لعدم رد العميل، والمحادثة متاحة للموظفين');
  }

  /** A staff member stopped it. */
  stop(): void { this.finish('أوقف الموظف القالب'); }

  private finish(line: string): void {
    this.state.done = true;
    this.state.cur = null;
    this.sink.sys(line);
  }

  /** Hands over to the department, or to any staff member when it is absent or was deleted. */
  private handOver(departmentId: string | null | undefined): void {
    const name = departmentId ? this.sink.deptName?.(departmentId) : undefined;
    if (departmentId && name) {
      this.finish(`تم تحويل المحادثة إلى قسم «${name}»`);
      this.sink.handover?.(departmentId);
      return;
    }
    this.finish('تم تحويل المحادثة إلى موظف');
    this.sink.handover?.(null);
  }

  /** Twice outside the choices (or a wrong answer): the conversation goes to the number's staff member. */
  private toFallbackAgent(): void {
    if (!this.channelId) { this.finish('تم تحويل المحادثة إلى الموظف المحدد لهذا الرقم'); return; }
    const id = this.template.fallbackAgents?.[this.channelId];
    const name = id ? this.sink.agentName?.(id) : undefined;
    if (!id || !name) { this.handOver(null); return; }
    this.finish(`تم تحويل المحادثة إلى «${name}»`);
    this.sink.assign?.(id);
  }

  private go(target: StepTarget, from: string): void {
    if (target === 'agent') { this.handOver(null); return; }
    const dept = deptOf(target);
    if (dept) { this.handOver(dept); return; }
    if (target === 'end') { this.finish('انتهى القالب'); return; }
    if (target === 'next') {
      const i = this.template.steps.findIndex((s) => s.id === from);
      const next = this.template.steps[i + 1];
      if (!next) { this.finish('انتهى القالب'); return; }
      this.exec(next.id);
      return;
    }
    this.exec(target);
  }

  private exec(id: string): void {
    const s = this.template.steps.find((x) => x.id === id);
    if (!s) { this.finish('انتهى القالب'); return; }
    this.state.cur = s.id;
    this.state.attempts = 0;
    this.state.reminded = false;
    this.state.shop = undefined;
    if (s.type === 'catalog') { this.showCatalog(s); return; }
    if (s.type === 'checkout') { this.startCheckout(s); return; }
    const text = fillName(s.text, this.customerName);
    const withImage = s.image ? { ...s, text, opts: undefined } : undefined;
    if (s.type === 'msg') { this.sink.bot(text, withImage); this.go(s.go, s.id); return; }
    if (s.type === 'end') { if (text) this.sink.bot(text); this.finish('انتهى القالب'); return; }
    if (s.type === 'agent') { if (text) this.sink.bot(text); this.handOver(s.dept); return; }
    this.sink.bot(text, s.type === 'ask' ? withImage : { ...s, text });
  }
}

const live = (t: ChatTemplate, channelId?: string): boolean => t.status === 'published' && t.active && worksOn(t, channelId);

/** The template for the customer's first message on this number: its one switched-on template, or none. */
export function templateForFirstMessage(all: ChatTemplate[], channelId?: string): ChatTemplate | null {
  return all.find((t) => live(t, channelId)) ?? null;
}

/* ───────────────────────── draft from a description ───────────────────────── */

type Draft = { type: StepType; text: string; opts?: string[]; btnLabel?: string; valid?: AnswerKind };

/** A starting point built from the description. Placeholder for the real model call. */
export function draftFromDescription(description: string): ChatTemplate {
  const has = (...words: string[]): boolean => words.some((w) => description.includes(w));
  let name: string;
  let steps: Draft[];
  if (has('حجز', 'موعد')) {
    name = 'حجز موعد';
    steps = [
      { type: 'msg', text: `أهلًا ${CUSTOMER_NAME_TAG} 👋\nيسعدنا مساعدتك في حجز موعد.` },
      { type: 'btn', text: 'ما نوع الخدمة التي تريدها؟', opts: ['استشارة', 'متابعة', 'أخرى'] },
      { type: 'list', text: 'اختر اليوم المناسب لك:', btnLabel: 'عرض الأيام', opts: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'] },
      { type: 'ask', text: 'اكتب رقم جوال للتواصل معك:', valid: 'phone' },
      { type: 'end', text: 'تم استلام طلبك ✅ سيتواصل معك أحد موظفينا لتأكيد الموعد.' },
    ];
  } else if (has('سعر', 'أسعار', 'منتج', 'باقة')) {
    name = 'الاستفسار عن الأسعار';
    steps = [
      { type: 'msg', text: `أهلًا ${CUSTOMER_NAME_TAG}، شكرًا لاهتمامك بمنتجاتنا.` },
      { type: 'list', text: 'ما المنتج الذي تريد معرفة سعره؟', btnLabel: 'عرض المنتجات', opts: ['المنتج الأول', 'المنتج الثاني', 'المنتج الثالث'] },
      { type: 'btn', text: 'هل تريد التحدث مع أحد موظفي المبيعات؟', opts: ['نعم', 'لا'] },
      { type: 'end', text: 'شكرًا لك، نسعد بخدمتك في أي وقت.' },
    ];
  } else if (has('شكوى', 'مشكلة', 'دعم')) {
    name = 'استقبال الشكاوى';
    steps = [
      { type: 'msg', text: 'نأسف لأي إزعاج واجهته، وسنساعدك في أسرع وقت.' },
      { type: 'btn', text: 'ما نوع المشكلة؟', opts: ['مشكلة في الطلب', 'مشكلة في الدفع', 'أخرى'] },
      { type: 'ask', text: 'اكتب تفاصيل المشكلة باختصار:', valid: 'any' },
      { type: 'agent', text: 'شكرًا لك، سيتابع معك أحد الموظفين الآن.' },
    ];
  } else {
    name = 'قالب جديد';
    steps = [
      { type: 'msg', text: `أهلًا ${CUSTOMER_NAME_TAG} 👋` },
      { type: 'btn', text: 'كيف يمكننا مساعدتك؟', opts: ['استفسار', 'شكوى', 'التحدث مع موظف'] },
      { type: 'ask', text: 'اكتب سؤالك وسنرد عليك:', valid: 'any' },
      { type: 'end', text: 'شكرًا لتواصلك معنا.' },
    ];
  }
  const t = blankTemplate(name);
  t.steps = steps.map((d) => {
    const s = newStep(d.type);
    s.text = d.text;
    if (d.valid) s.valid = d.valid;
    if (d.btnLabel) s.btnLabel = d.btnLabel;
    if (d.opts) s.opts = d.opts.map((label) => ({ label, go: d.type === 'btn' && /موظف|أخرى|نعم/.test(label) ? 'agent' : 'next' }));
    return s;
  });
  return t;
}

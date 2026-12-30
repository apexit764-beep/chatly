import { useInternalCallsOn, useInternalPlanStore, isPaid, INTERNAL_PLAN } from '@/store/useInternalPlanStore';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { InternalCallsCard } from '@components/internalCalls/InternalCallsCard';
import { useSoftphoneStore, type SoftphoneTab } from '@/store/useSoftphoneStore';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import * as FLAG_SVG from 'country-flag-icons/string/3x2';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bot,
  BarChart3,
  Check,
  ChevronDown,
  Download,
  FileText,
  FileUp,
  Globe2,
  Mic,
  MessageSquare,
  Pause,
  Pencil,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  PhoneOff,
  Play,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Wallet,
  ShoppingCart,
  Workflow,
  Lock,
  Info,
  ListTree,
  Voicemail,
  Voicemail as VoicemailIcon,
  Grid3x3,
  History,
  Users,
  Delete,
  CalendarClock,
  Send,
  Zap,
  LayoutGrid,
  Rows3,
  Smartphone,
  Headphones,
  UserRound,
} from 'lucide-react';
import { Avatar, Button, Card, DateRangePicker, Drawer, Hint, Input, Modal, Pager, Select, Textarea, useConfirm } from '@components/ui';
import {
  CAP_LABEL,
  DOC_LABEL,
  NUMBERS_TOPUP,
  COUNTRIES_ARAB_FIRST,
  NUMBER_COUNTRIES,
  isArab,
  DIALECT_LABEL,
  VOICE_PROMPT_TEMPLATES,
  VOICE_AI,
  defaultVoice,
  voicesFor,
  type VoiceAvailability,
  type VoiceDialect,
  VOICE_FIELD_LABEL,
  type VoiceField,
  RECORDING,
  RING_STRATEGY,
  NO_ANSWER_VOICEMAIL,
  type RingStrategy,
  minMinuteUsd,
  isLowBalance,
  STATUS_LABEL,
  RENEWAL,
  isLive,
  routeAgentIds,
  ALL_BUSY_MESSAGE,
  TYPE_HINT,
  TYPE_LABEL,
  cardChargeOk,
  countryOf,
  destOf,
  rateTo,
  searchAvailable,
  smsParts,
  useNumbersStore,
  type NumberStatus,
  type CommLog,
  type NumberType,
  type Capability,
  type OwnedNumber,
  type NumberCountry,
  type TypeOffer,
  type VoiceAgentSettings,
} from '@/store/useNumbersStore';
import { useDataStore } from '@/store/useDataStore';
import type { NumbersOrder } from '@/pages/NumbersCheckout';
import { useUIStore } from '@/store/useUIStore';
import { usePaymentMethodsStore, cardLabel } from '@/store/usePaymentMethodsStore';
import { usePermission } from '@/hooks/usePermission';
import { clientCurrency, exactLocal, moneyExact } from '@/utils/aiBalance';
import { formatDate, formatTime } from '@/utils/format';
import { formatMoney } from '@/utils/money';
import { cn } from '@/utils/cn';
import { isolatePhones, ltr } from '@/utils/phoneText';
import { demoRecordingWav } from '@/utils/demoRecording';
import { URGENCY_LABEL, VOICE_SCENARIOS } from '@/utils/voiceScenarios';
import { useInboxStore } from '@/store/useInboxStore';
import { useIvrStore } from '@/store/useIvrStore';
import { NumberIvrTab } from '@/components/numbers/NumberIvrTab';
import { FeatureSwitch } from '@/components/numbers/FeatureSwitch';
import { SaveBar } from '@/components/numbers/SaveBar';
import { SectionPills } from '@/components/numbers/SectionPills';
import { Switch } from '@/components/numbers/Switch';
import { DocsModal } from '@/components/numbers/DocsModal';
import { CopyNumber } from '@/components/numbers/CopyNumber';
import { useContactName } from '@/hooks/useContactName';
import { downloadCsv } from '@/utils/csv';
import { useUnsavedGuard } from '@/hooks/useUnsavedGuard';
import { speak, stopSpeaking } from '@/components/numbers/speech';
import { IvrSimulator } from '@/components/numbers/IvrSimulator';
import { VOICE_BLOCKED, useVoiceSample, voiceAvailability } from '@/components/numbers/voice';
import { useKnowledgeStore } from '@/store/useKnowledgeStore';
import { useIntegrationStore } from '@/store/useIntegrationStore';


const ALL_TYPES: NumberType[] = ['local', 'mobile', 'tollfree'];

/** Small prices (a minute, an SMS) need more precision than the balance shows. */
function rateMoney(usd: number): string {
  const c = clientCurrency();
  const v = exactLocal(usd, c);
  return `${v.toLocaleString('en-US', { maximumFractionDigits: v < 0.1 ? 4 : 3 })} ${formatMoney(0, c.code).replace(/[\d,\s.‎‏]+/, '').trim()}`;
}
const Ltr = ({ children }: { children: string }): JSX.Element => <bdi dir="ltr" className="tabular-nums">{children}</bdi>;
const when = (iso: string): string => `${formatDate(iso)} · ${formatTime(iso)}`;
const dur = (s?: number): string => (s === undefined ? '—' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);

const FLAGS = FLAG_SVG as unknown as Record<string, string | undefined>;
/** Flag images (emoji flags don't render on Windows). Unknown country → a globe. */
function Flag({ code, className }: { code?: string; className?: string }): JSX.Element {
  const svg = code ? FLAGS[code] : undefined;
  return svg ? <img src={`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`} alt="" className={cn('h-4 w-6 rounded-[2px] shadow-sm flex-shrink-0 object-cover', className)} /> : <Globe2 className={cn('h-4 w-4 text-muted-light dark:text-muted-dark flex-shrink-0', className)} />;
}

/**
 * Same flow as paying for a plan: the saved default card is charged straight away; with no card, or one
 * that's declined, the client goes to the Paymob checkout.
 */
function usePay(): (order: NumbersOrder, onPaid: () => void, done: string) => void {
  const navigate = useNavigate();
  const showToast = useUIStore((s) => s.showToast);
  const card = usePaymentMethodsStore((s) => s.cards.find((c) => c.isDefault) ?? s.cards[0] ?? null);
  return (order, onPaid, done) => {
    if (card && cardChargeOk(card.expiry)) {
      onPaid();
      showToast(`${done} — تم الدفع من ${cardLabel(card)}`, 'success');
      return;
    }
    navigate('/numbers/checkout', { state: { order, declined: !!card } });
  };
}

/** Badge colours that stay readable on the dark theme too. */
const CHIP_BLUE = 'bg-primary/10 text-primary dark:bg-primary/30 dark:text-blue-200';
const STATUS_TONE: Record<NumberStatus, string> = {
  active: 'bg-success/15 text-emerald-700 dark:bg-success/20 dark:text-emerald-300',
  pending_docs: 'bg-warning/15 text-amber-700 dark:bg-warning/20 dark:text-amber-300',
  in_review: CHIP_BLUE,
  pending_payment: 'bg-warning/15 text-amber-700 dark:bg-warning/20 dark:text-amber-300',
  payment_failed: 'bg-danger/10 text-red-700 dark:bg-danger/25 dark:text-red-300',
  ended: 'bg-border-light text-muted-light dark:bg-border-dark dark:text-muted-dark',
};

/** «الأرقام والاتصالات» — the client's numbers; each one opens its own page (settings, balance, calls). */
type NumbersTab = 'mine' | 'log' | 'reports' | 'buy';

export default function Numbers(): JSX.Element {
  const numbers = useNumbersStore((s) => s.numbers);
  const { has } = usePermission();
  const canManage = has('numbers.manage');
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  // «شراء رقم» is a tab, not a page: the URL keeps it (?tab=buy) so refresh and old links land on it.
  // With no number yet, buying is the only useful thing here, so it opens first.
  const asked = params.get('tab');
  const canUse = has('numbers.use');
  const tab: NumbersTab = asked === 'log' || asked === 'reports' ? asked : canManage && asked === 'buy' ? 'buy' : 'mine';
  const [howOpen, setHowOpen] = useState(false);
  const [internalOpen, setInternalOpen] = useState(false);
  const internalOn = useInternalPlanStore((s) => isPaid(s));
  const openPhone = useSoftphoneStore((s) => s.openPhone);
  const setTab = (t: NumbersTab): void => {
    const next = new URLSearchParams(params);
    next.set('tab', t);
    setParams(next, { replace: true });
  };

  return (
    <div className="p-4 lg:p-6 page-fade space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
      <div>
        <h1 className="text-h1 font-bold">الأرقام والاتصالات</h1>
        <p className="text-body text-muted-light dark:text-muted-dark mt-1">
          أرقام هاتف لشركتك في أي دولة، للاتصال بعملائك ومراسلتهم والرد عليهم من Qhub.
          {numbers.length > 0 && <button type="button" onClick={() => setHowOpen((v) => !v)} className="ms-2 text-small font-semibold text-primary hover:underline">{howOpen ? 'إخفاء الشرح' : 'كيف تعمل؟'}</button>}
        </p>
      </div>
        <div className="flex items-center gap-2 flex-wrap">
          {canManage && (
            <Button variant="secondary" onClick={() => setInternalOpen(true)}>
              <Users className="h-4 w-4" /> المكالمات الداخلية
              <span className={cn('h-2 w-2 rounded-full', internalOn ? 'bg-success' : 'bg-slate-300 dark:bg-slate-600')} aria-label={internalOn ? 'مفعّلة' : 'متوقفة'} />
            </Button>
          )}
          {(canUse && numbers.some((n) => isLive(n) && n.caps.includes('voice')) || internalOn) && (
            <Button className="text-white !bg-success hover:!bg-success/90" onClick={() => openPhone({ tab: canUse && numbers.some((n) => isLive(n) && n.caps.includes('voice')) ? 'keypad' : 'team' })}><PhoneCall className="h-4 w-4" /> مركز الاتصال</Button>
          )}
        </div>
      </div>
      {howOpen && numbers.length > 0 && <NumbersBrief />}

      {(numbers.length > 0 || tab === 'buy') && (
        <div role="tablist" aria-label="الأرقام" className="flex items-center gap-1 border-b border-border-light dark:border-border-dark overflow-x-auto">
          {([
            ['mine', 'أرقامي', Phone, numbers.length],
            ['log', 'سجل المكالمات', History, null],
            ['reports', 'التقارير', BarChart3, null],
            ...(canManage ? [['buy', 'شراء رقم', Plus, null] as const] : []),
          ] as const).map(([key, label, Icon, count]) => (
            <button
              key={key}
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={cn(
                'h-10 px-4 text-small font-medium border-b-2 -mb-px transition-colors flex items-center gap-2 whitespace-nowrap',
                tab === key ? 'border-primary text-current' : 'border-transparent text-muted-light dark:text-muted-dark hover:text-current',
              )}
            >
              <Icon className="h-4 w-4" />
              {label}
              {count !== null && <span className="text-[11px] px-1.5 rounded-full bg-border-light dark:bg-border-dark tabular-nums">{count}</span>}
            </button>
          ))}
        </div>
      )}

      {tab === 'buy' ? (
        <BuyNumbersPanel />
      ) : numbers.length === 0 ? (
        <NumbersWelcome canManage={canManage} onBuy={() => setTab('buy')} />
      ) : tab === 'log' ? (
        <Card><div className="p-5"><AllCallsLog canUse={canUse} /></div></Card>
      ) : tab === 'reports' ? (
        <Card><div className="p-5"><NumbersReports /></div></Card>
      ) : (
        <Card>
          <div className="p-5">
            <MyNumbers canManage={canManage} onBuy={() => setTab('buy')} />
          </div>
        </Card>
      )}

      {canManage && <InternalPlanModal open={internalOpen} onClose={() => setInternalOpen(false)} />}
      <BalanceAlertModal canTopUp={canManage} onTopUp={(id, auto) => navigate(`/numbers/${id}?topup=${auto ? 'auto' : '1'}`)} />
    </div>
  );
}

const BRIEF = [
  { Icon: Globe2, tone: 'bg-primary/10 text-primary', title: 'رقم في أي دولة', text: 'أرقام محلية وموبايل و800 في أكثر من 200 دولة، فيتصل بك عملاؤك على رقم من بلدهم.' },
  { Icon: PhoneCall, tone: 'bg-success/10 text-success', title: 'مكالمات ورسائل من Qhub', text: 'اتصل وأرسل SMS من المتصفح، وتصل المكالمة الواردة للموظف المسؤول مع تسجيلها وسجلّها.' },
  { Icon: ListTree, tone: 'bg-amber-500/10 text-amber-600', title: 'الرد الآلي (IVR)', text: 'قائمة صوتية ترحّب بالمتصل وتوجّهه للقسم المناسب بضغطة زر، وتستقبل البريد الصوتي خارج أوقات العمل.' },
  { Icon: Bot, tone: 'bg-violet-500/10 text-violet-600', title: 'المساعد الصوتي (AI)', text: 'يرد على المكالمات على مدار الساعة بصوت طبيعي، يفهم طلب المتصل ويجمع بياناته ويلخّص المكالمة، ويحوّلها لموظف عند الحاجة.' },
] as const;

/** What the feature is for — under the page header. */
function NumbersBrief(): JSX.Element {
  return (
    <section className="rounded-card border border-primary/15 bg-gradient-to-l from-primary/[0.06] to-transparent p-5">
      <p className="text-body font-bold">لا تفوّت أي مكالمة من عملائك</p>
      <p className="text-small text-muted-light dark:text-muted-dark mt-1 max-w-3xl">
        كل رقم يرد عليه موظف أو قائمة صوتية أو مساعد ذكي، وكل المكالمات والرسائل تُدار من مكان واحد مع محادثاتك. ولكل رقم رصيده المستقل، فتعرف تكلفة كل خط.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 mt-4">
        {BRIEF.map(({ Icon, tone, title, text }) => (
          <div key={title} className="rounded-xl bg-white dark:bg-surface-dark border border-border-light dark:border-border-dark p-3.5">
            <span className={cn('h-9 w-9 rounded-lg inline-flex items-center justify-center', tone)}><Icon className="h-[18px] w-[18px]" /></span>
            <p className="text-small font-bold mt-2">{title}</p>
            <p className="text-[12.5px] text-muted-light dark:text-muted-dark mt-0.5 leading-relaxed">{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Who answers a number, in words: the menu, the assistant, or the agent (and their department). */
function useRouteLabel(): (n: OwnedNumber) => string {
  const agents = useDataStore((s) => s.agents);
  const departments = useDataStore((s) => s.departments);
  const menus = useIvrStore((s) => s.menus);
  return (n) => {
    if (n.forwardTo) return `تحويل إلى ${ltr(n.forwardTo)}`;
    const names = routeAgentIds(n).map((id) => agents.find((a) => a.id === id)?.name).filter(Boolean) as string[];
    const dept = departments.find((d) => d.id === n.route.departmentId);
    const who = names.length > 2 ? `${names[0]} و${names.length - 1} آخرون` : names.join(' و');
    const person = names.length ? `${who}${dept ? ` · ${dept.name}` : ''}` : dept ? `قسم ${dept.name}` : 'لم يُحدَّد موظف';
    if (n.route.kind === 'ivr') {
      const m = menus.find((x) => x.id === n.route.menuId);
      return `القائمة الصوتية «${m?.name ?? '—'}»${m?.active === false ? ' — متوقفة، وتُحوَّل المكالمات إلى الموظف' : ''}`;
    }
    if (n.route.kind === 'ai') return 'المساعد الصوتي (AI)';
    return person;
  };
}

const StatusBadge = ({ status }: { status: NumberStatus }): JSX.Element => (
  <span className={cn('px-2 py-0.5 rounded-full text-[11.5px] font-semibold whitespace-nowrap', STATUS_TONE[status])}>{STATUS_LABEL[status]}</span>
);

/* ── أرقامي ─────────────────────────────────────────────────────────── */
type NumberView = 'all' | 'active' | 'action' | 'docs' | 'ended';
const NUMBER_VIEWS: [NumberView, string][] = [['all', 'الكل'], ['active', 'مفعّل'], ['action', 'تحتاج إجراء'], ['docs', 'بانتظار المستندات أو الدفع'], ['ended', 'انتهى']];

function MyNumbers({ canManage, onBuy }: { canManage: boolean; onBuy: () => void }): JSX.Element {
  const numbers = useNumbersStore((s) => s.numbers);
  const routeLabel = useRouteLabel();
  const navigate = useNavigate();
  const canUse = usePermission().has('numbers.use');
  const logs = useNumbersStore((s) => s.logs);
  const [q, setQ] = useState('');
  const [view, setView] = useState<NumberView>('all');
  const openPhone = useSoftphoneStore((s) => s.openPhone);
  const [topUpFor, setTopUpFor] = useState<string | null>(null);
  // The number stays known while its dialog closes.
  const [topUpId, setTopUpId] = useState('');
  const openTopUp = (id: string): void => { setTopUpId(id); setTopUpFor(id); };
  const missed = useMemo(() => {
    const since = Date.now() - 7 * 86_400_000;
    const by = new Map<string, number>();
    logs.filter((l) => isMissedIn(l) && +new Date(l.at) >= since).forEach((l) => by.set(l.numberId, (by.get(l.numberId) ?? 0) + 1));
    return by;
  }, [logs]);
  const missedOf = (id: string): number => missed.get(id) ?? 0;
  const missedTotal = numbers.reduce((t, n) => t + missedOf(n.id), 0);
  const needsAction = (n: OwnedNumber): boolean => ['payment_failed', 'pending_docs', 'pending_payment'].includes(n.status) || (isLive(n) && isLowBalance(n));
  const actionCount = numbers.filter(needsAction).length;
  const balanceHint = (n: OwnedNumber): string | undefined => !isLive(n) ? undefined : n.balance < minMinuteUsd(n) ? 'نفد رصيدك. اشحن الرقم لاستئناف المكالمات والرسائل.' : isLowBalance(n) ? 'رصيدك على وشك النفاد. اشحن الرقم لتستمر المكالمات والرسائل.' : undefined;
  const statusHint: Partial<Record<OwnedNumber['status'], string>> = {
    payment_failed: 'تعذّر خصم الاشتراك من بطاقتك. سنعيد المحاولة تلقائيًا، أو يمكنك الدفع الآن.',
    pending_payment: 'تم اعتماد المستندات. ادفع الاشتراك الأول لتفعيل الرقم.',
    pending_docs: 'هذه الدولة تتطلب مستندات. ارفعها لنبدأ المراجعة.',
    in_review: 'المستندات قيد المراجعة، وسنبلغك عند اعتمادها.',
    ended: 'انتهى الاشتراك وتم إلغاء الرقم. يبقى سجل المكالمات والحركات متاحًا.',
  };
  if (numbers.length === 0) {
    return (
      <div className="py-12 text-center">
        <Globe2 className="h-8 w-8 mx-auto text-muted-light dark:text-muted-dark" />
        <p className="text-body font-semibold mt-3">لم تشترِ أي رقم بعد</p>
        {canManage && <Button className="text-white mt-4" onClick={onBuy}><Plus className="h-4 w-4" /> شراء رقم</Button>}
      </div>
    );
  }
  const list = numbers.filter((n) => {
    if (view === 'action' && !needsAction(n)) return false;
    if (view === 'active' && n.status !== 'active') return false;
    if (view === 'docs' && !['pending_docs', 'in_review', 'pending_payment'].includes(n.status)) return false;
    if (view === 'ended' && n.status !== 'ended') return false;
    const digits = q.replace(/\D/g, '');
    return !q.trim() || (digits !== '' && n.e164.includes(digits)) || `${n.label} ${countryOf(n.country)?.nameAr ?? ''}`.includes(q.trim());
  });
  // Search, a status filter, the total balance; missed calls are activity, so they link to the call log.
  const viewCount = (v: NumberView): number => numbers.filter((n) => v === 'all' || (v === 'action' ? needsAction(n) : v === 'active' ? n.status === 'active' : v === 'docs' ? ['pending_docs', 'in_review', 'pending_payment'].includes(n.status) : n.status === 'ended')).length;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 absolute top-1/2 -translate-y-1/2 start-3 text-muted-light" />
          <input aria-label="ابحث في أرقامي" placeholder="ابحث بالرقم أو الاسم أو الدولة" value={q} onChange={(e) => setQ(e.target.value)} className="w-full h-10 rounded-lg border border-border-light dark:border-border-dark bg-transparent ps-9 pe-3 text-small outline-none focus:border-primary" />
        </div>
        <div className="w-full sm:w-56">
          <Select aria-label="الحالة" value={view} onChange={(e) => setView(e.target.value as NumberView)}>
            {NUMBER_VIEWS.map(([k, l]) => <option key={k} value={k}>{k === 'all' ? `الحالة: ${l}` : l} ({viewCount(k)})</option>)}
          </Select>
        </div>
        {(view !== 'all' || q.trim()) && <button type="button" onClick={() => { setView('all'); setQ(''); }} className="text-[12px] font-semibold text-primary hover:underline">مسح الفلاتر</button>}
        {actionCount > 0 && view !== 'action' && (
          <Hint text="أرقام تحتاج دفعًا أو شحنًا أو مستندات. اضغط لعرضها.">
            <button type="button" onClick={() => setView('action')} className="h-8 px-2.5 rounded-lg bg-danger/5 border border-danger/20 text-[12px] font-semibold text-danger inline-flex items-center gap-1.5 hover:bg-danger/10">
              <AlertTriangle className="h-3.5 w-3.5" /> {actionCount} تحتاج إجراء
            </button>
          </Hint>
        )}
        {missedTotal > 0 && (
          <Hint text="مكالمات فائتة خلال آخر 7 أيام. اضغط لعرضها في سجل المكالمات.">
            <button type="button" onClick={() => navigate('/numbers?tab=log&filter=missed')} className="h-8 px-2.5 rounded-lg bg-warning/5 border border-warning/25 text-[12px] font-semibold text-warning inline-flex items-center gap-1.5 hover:bg-warning/10">
              <PhoneMissed className="h-3.5 w-3.5" /> {missedTotal} فائتة
            </button>
          </Hint>
        )}
        <span className="ms-auto inline-flex items-center gap-2 text-small text-muted-light dark:text-muted-dark">
          <Wallet className="h-4 w-4 text-success" /> مجموع الأرصدة
          <b className="tabular-nums text-text-light dark:text-text-dark">{moneyExact(numbers.reduce((t, n) => t + n.balance, 0))}</b>
        </span>
      </div>
      {list.length === 0 ? <p className="text-small text-muted-light dark:text-muted-dark py-8 text-center">لا توجد أرقام مطابقة.</p> : (
    <div className="overflow-x-auto rounded-xl border border-border-light dark:border-border-dark">
      <table className="w-full text-small">
        <thead className="bg-bg-light dark:bg-bg-dark text-muted-light dark:text-muted-dark">
          <tr>
            {([['الرقم'], ['النوع', 1], ['الحالة', 1], ['من يرد', 1], ['رصيد الرقم'], ['التجديد', 1], ['']] as [string, number?][]).map(([h, wide], i) => <th key={i} className={cn('text-start font-medium px-2.5 py-2.5 whitespace-nowrap', wide && 'hidden md:table-cell')}>{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-border-light dark:divide-border-dark">
          {list.map((n) => {
            const c = countryOf(n.country);
            const low = isLive(n) && n.balance < minMinuteUsd(n);
            const lowSoon = isLive(n) && isLowBalance(n);
            return (
              <tr key={n.id} onClick={() => navigate(`/numbers/${n.id}`)} className="cursor-pointer hover:bg-primary/[0.04] transition-colors">
                <td className="px-2.5 py-2">
                  <span className="flex items-center gap-2 sm:gap-3">
                    <span className="h-8 w-8 rounded-lg bg-bg-light dark:bg-bg-dark flex items-center justify-center flex-shrink-0"><Flag code={c?.code} /></span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-0.5 whitespace-nowrap">
                        <Link to={`/numbers/${n.id}`} onClick={(e) => e.stopPropagation()} className="text-body font-bold hover:text-primary"><Ltr>{n.e164}</Ltr></Link>
                        <CopyNumber e164={n.e164} className="hidden sm:inline-flex h-7 w-7" />
                        {missedOf(n.id) > 0 && (
                          <Hint className="inline-flex" text={`مكالمات فائتة خلال آخر 7 أيام: ${missedOf(n.id)}`}><Link to={`/numbers/${n.id}?tab=logs&filter=missed`} onClick={(e) => e.stopPropagation()} className="ms-1 h-5 px-1.5 rounded-full bg-danger/10 text-danger text-[11px] font-bold inline-flex items-center gap-0.5 hover:bg-danger/20"><PhoneMissed className="h-3 w-3" /> {missedOf(n.id)}</Link></Hint>
                        )}
                      </span>
                      <span className="text-[12px] text-muted-light dark:text-muted-dark truncate block max-w-[12rem]" title={n.label}>{n.label}</span>
                      <span className="md:hidden flex items-center gap-2 mt-1">
                        <StatusBadge status={n.status} />
                        {canManage && n.status === 'pending_payment' && (
                          <button type="button" onClick={(e) => { e.stopPropagation(); navigate(`/numbers/${n.id}?pay=1`); }} className="text-[12px] font-bold text-primary hover:underline">ادفع</button>
                        )}
                      </span>
                    </span>
                  </span>
                </td>
                <td className="hidden md:table-cell px-2.5 py-2 whitespace-nowrap">
                  <Hint className="inline-flex items-center gap-1.5" text={`${c?.nameAr ?? ''} · ${TYPE_LABEL[n.type]}`}>
                    {n.type === 'mobile' ? <Smartphone className="h-4 w-4 text-muted-light dark:text-muted-dark" /> : n.type === 'tollfree' ? <Headphones className="h-4 w-4 text-muted-light dark:text-muted-dark" /> : <Phone className="h-4 w-4 text-muted-light dark:text-muted-dark" />}
                    {SHORT_TYPE[n.type]}
                  </Hint>
                </td>
                <td className="hidden md:table-cell px-2.5 py-2">
                  <Hint className="inline-flex cursor-help outline-none" text={statusHint[n.status]}><StatusBadge status={n.status} /></Hint>
                </td>
                <td className="hidden md:table-cell px-2.5 py-2 max-w-[13rem]">
                  <span className="flex items-center gap-1.5 min-w-0" title={routeLabel(n)}>
                    {n.route.kind === 'ai' ? <Bot className="h-4 w-4 text-violet-600 flex-shrink-0" /> : n.route.kind === 'ivr' ? <ListTree className="h-4 w-4 text-amber-600 flex-shrink-0" /> : <Phone className="h-4 w-4 text-primary flex-shrink-0" />}
                    <span className="truncate">{routeLabel(n)}</span>
                  </span>
                </td>
                <td className={cn('px-2.5 py-2 whitespace-nowrap font-semibold tabular-nums', low ? 'text-danger' : lowSoon && 'text-warning')}>
                  <span className="inline-flex items-center gap-1.5">
                    <Hint text={balanceHint(n)}>
                      {(low || lowSoon) && <AlertTriangle className="h-3.5 w-3.5" />}
                      {moneyExact(n.balance)}
                    </Hint>
                  </span>
                </td>
                <td className={cn('hidden md:table-cell px-2.5 py-2 whitespace-nowrap', n.status === 'payment_failed' && 'text-danger')}>
                  {n.status === 'ended' ? <span className="text-muted-light dark:text-muted-dark">انتهى {n.endedAt ? formatDate(n.endedAt) : ''}</span> : n.renewsAt ? <Hint text={n.status === 'payment_failed' ? statusHint.payment_failed : undefined}>{formatDate(n.renewsAt)}</Hint> : '—'}
                </td>
                <td className="ps-0 pe-2 sm:px-2.5 py-2" onClick={(e) => e.stopPropagation()}>
                  <span className="flex items-center justify-end gap-1.5">
                    {canManage && (n.status === 'payment_failed' || n.status === 'pending_payment') && (
                      <button type="button" onClick={() => navigate(`/numbers/${n.id}?pay=1`)} className="h-8 px-3 rounded-full bg-primary text-white text-[12px] font-bold hover:bg-primary/90 whitespace-nowrap">ادفع</button>
                    )}
                    {canUse && <IconAction label={!isLive(n) ? 'الرقم غير مفعّل' : !n.caps.includes('voice') ? 'الرقم لا يدعم المكالمات' : 'اتصال من هذا الرقم'} disabled={!isLive(n) || !n.caps.includes('voice')} onClick={() => openPhone({ numberId: n.id, tab: 'keypad' })}><Phone className="h-4 w-4" /></IconAction>}
                    {canManage && <IconAction label={low ? 'شحن الرصيد (نفد الرصيد)' : lowSoon ? 'شحن الرصيد (على وشك النفاد)' : 'شحن الرصيد'} tone={low ? 'danger' : lowSoon ? 'warning' : undefined} onClick={() => openTopUp(n.id)}><Wallet className="h-4 w-4" /></IconAction>}
                    <IconAction label="إدارة الرقم" onClick={() => navigate(`/numbers/${n.id}`)}><Settings2 className="h-4 w-4" /></IconAction>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
      )}
      <TopUpModal numberId={topUpId} open={!!topUpFor} onClose={() => setTopUpFor(null)} />
    </div>
  );
}

function IconAction({ label, onClick, children, disabled, tone }: { label: string; onClick: () => void; children: React.ReactNode; disabled?: boolean; tone?: 'danger' | 'warning' }): JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={cn('h-8 w-8 rounded-full border inline-flex items-center justify-center transition-colors disabled:opacity-40 disabled:cursor-not-allowed', tone === 'danger' ? 'border-danger/40 bg-danger/10 text-danger hover:bg-danger/20' : tone === 'warning' ? 'border-warning/40 bg-warning/10 text-warning hover:bg-warning/20' : 'border-border-light dark:border-border-dark text-muted-light dark:text-muted-dark hover:text-primary hover:border-primary/40 hover:bg-primary/5')}
    >
      {children}
    </button>
  );
}

const DEMO_CALLERS = ['+12125550188', '+13105550123', '+16465550147', '+12025550174'];

interface RingingCall {
  id: number;
  from: string;
  /** The agent it rings at; null when every agent was busy. */
  agentId: string | null;
  /** Seconds since answered; null while ringing. */
  secs: number | null;
  done?: boolean;
}

/**
 * Calls reaching one of the client's numbers. Each rings at the free agent of the number who has waited
 * longest since their last call; with all of them busy the caller hears ALL_BUSY_MESSAGE and the call ends.
 * A call forwarded to another number just rings there.
 */
function IncomingCall({ n, answerer, onClose }: { n: OwnedNumber; answerer: string; onClose: () => void }): JSX.Element {
  const logIncoming = useNumbersStore((s) => s.logIncoming);
  const pickAgent = useNumbersStore((s) => s.pickAgent);
  const setOnCall = useNumbersStore((s) => s.setOnCall);
  const agents = useDataStore((s) => s.agents);
  const showToast = useUIStore((s) => s.showToast);
  const seq = useRef(0);
  const ring = (): RingingCall => {
    const id = ++seq.current;
    const from = n.country === 'GB' ? '+447911123456' : n.country === 'US' ? DEMO_CALLERS[(id - 1) % DEMO_CALLERS.length] : `+9689123456${id}`;
    if (n.forwardTo) return { id, from, agentId: null, secs: null };
    const agentId = pickAgent(n.id);
    if (!agentId) {
      speak(n.route.noAnswer === 'voicemail' ? NO_ANSWER_VOICEMAIL : ALL_BUSY_MESSAGE);
      logIncoming(n.id, from, null, { allBusy: true });
    }
    return { id, from, agentId, secs: null, done: !agentId };
  };
  const [calls, setCalls] = useState<RingingCall[]>([]);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    setCalls([ring()]);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const live = calls.filter((c) => !c.done);
  const tick = useRef<number>();
  useEffect(() => {
    tick.current = window.setInterval(() => setCalls((cs) => cs.map((c) => (c.secs !== null && !c.done ? { ...c, secs: c.secs + 1 } : c))), 1000);
    return () => {
      window.clearInterval(tick.current);
      stopSpeaking();
    };
  }, []);
  // Whoever is still on a call when the window goes is free again.
  useEffect(() => () => calls.forEach((c) => c.agentId && setOnCall(c.agentId, false)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const patch = (id: number, p: Partial<RingingCall>): void => setCalls((cs) => cs.map((c) => (c.id === id ? { ...c, ...p } : c)));
  const answer = (c: RingingCall): void => {
    if (c.agentId) setOnCall(c.agentId, true);
    patch(c.id, { secs: 0 });
  };
  const finish = (c: RingingCall, answered: boolean): void => {
    if (c.agentId) setOnCall(c.agentId, false);
    logIncoming(n.id, c.from, answered ? Math.max(1, c.secs ?? 1) : null, { agentId: c.agentId ?? undefined });
    showToast(answered ? 'انتهت المكالمة — سُجّلت في «المكالمات والرسائل»' : 'سُجّلت كمكالمة فائتة', answered ? 'success' : 'info');
    patch(c.id, { done: true });
  };
  const nameOf = (id: string | null): string => (id ? agents.find((a) => a.id === id)?.name ?? '—' : answerer);
  const busyLast = calls.length > 0 && calls[calls.length - 1].done && !calls[calls.length - 1].agentId && !n.forwardTo;

  return (
    <Modal open onClose={() => undefined} title={live.length > 1 ? `${live.length} مكالمات واردة` : 'مكالمة واردة'} size="sm">
      <div className="space-y-3">
        <p className="text-small text-muted-light dark:text-muted-dark text-center">على رقمك <Ltr>{n.e164}</Ltr> · {n.label}</p>
        {live.map((c) => (
          <div key={c.id} className="rounded-xl border border-border-light dark:border-border-dark p-3 text-center space-y-2">
            <div className="flex items-center justify-center gap-2">
              <span className="h-9 w-9 rounded-full bg-success/15 text-success flex items-center justify-center"><PhoneIncoming className="h-4 w-4" /></span>
              <p className="font-bold"><Ltr>{c.from}</Ltr></p>
            </div>
            <p className="text-small">{c.secs === null ? (n.route.strategy === 'all' ? 'ترن عند كل المتاحين، وأول من يرد' : 'ترن عند') : 'يرد'}: <b>{nameOf(c.agentId)}</b></p>
            {c.secs === null ? (
              <div className="grid grid-cols-2 gap-2">
                <Button variant="danger" size="sm" onClick={() => finish(c, false)}><PhoneOff className="h-4 w-4" /> رفض</Button>
                <Button variant="success" size="sm" onClick={() => answer(c)}><Phone className="h-4 w-4" /> رد</Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <p className="text-h3 font-extrabold tabular-nums flex-1">{dur(c.secs)}</p>
                <Button variant="danger" size="sm" onClick={() => finish(c, true)}><PhoneOff className="h-4 w-4" /> إنهاء</Button>
              </div>
            )}
          </div>
        ))}
        {busyLast && (
          <div className="rounded-xl border border-warning/40 bg-warning/5 p-3 text-center space-y-1">
            <p className="text-small font-semibold text-warning">جميع الموظفين مشغولون</p>
            <p className="text-[12.5px]">سمع المتصل <Ltr>{calls[calls.length - 1].from}</Ltr>: «{n.route.noAnswer === 'voicemail' ? NO_ANSWER_VOICEMAIL : ALL_BUSY_MESSAGE}»</p>
            <p className="text-[11.5px] text-muted-light dark:text-muted-dark">{n.route.noAnswer === 'voicemail' ? 'ترك رسالة صوتية، وتجدها مكتوبة في «المكالمات والرسائل».' : 'انتهت المكالمة وسُجّلت كفائتة.'}</p>
          </div>
        )}
        {!n.forwardTo && (
          <Button variant="secondary" size="sm" className="w-full" onClick={() => { const c = ring(); setCalls((cs) => [...cs, c]); }}>
            <PhoneIncoming className="h-4 w-4" /> مكالمة أخرى في نفس الوقت
          </Button>
        )}
        {calls.length > 0 && live.length === 0 && <Button className="w-full" onClick={onClose}>إغلاق</Button>}
        <p className="text-[11.5px] text-muted-light dark:text-muted-dark text-center">تجربة — التوزيع {RING_STRATEGY[n.route.strategy ?? 'rotate'].label}: {RING_STRATEGY[n.route.strategy ?? 'rotate'].desc} رُد على المكالمة ثم أضف مكالمة أخرى لترى التوزيع.</p>
      </div>
    </Modal>
  );
}

/* ── شراء رقم ───────────────────────────────────────────────────────── */
/** Searchable country list with flags (a native select can't show flag images). */
/** Country list with flags, the Arab countries first. `allowAll` adds «كل الدول» (value ''). */
function CountryPicker({ value, onChange, allowAll }: { value: string; onChange: (code: string) => void; allowAll?: boolean }): JSX.Element {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const cur = countryOf(value);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent): void => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const term = q.trim().replace(/^\+/, '');
  const list = term
    ? COUNTRIES_ARAB_FIRST.filter((c) => c.nameAr.includes(term) || c.code.toLowerCase() === term.toLowerCase() || c.dial.slice(1).startsWith(term))
    : COUNTRIES_ARAB_FIRST;
  const firstOther = list.findIndex((c) => !isArab(c.code));
  return (
    <div ref={box} className="relative flex flex-col gap-1.5">
      <span className="text-small font-medium text-muted-light dark:text-muted-dark">الدولة</span>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="w-full h-10 px-3 rounded-input border border-border-light dark:border-border-dark bg-surface-light dark:bg-bg-dark text-body flex items-center gap-2.5 text-start focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
      >
        {cur ? <Flag code={cur.code} /> : <Globe2 className="h-4 w-4 text-muted-light dark:text-muted-dark" />}
        <span className="flex-1 truncate">{cur?.nameAr ?? (allowAll ? 'كل الدول' : 'اختر الدولة')}</span>
        <bdi dir="ltr" className="text-small text-muted-light dark:text-muted-dark tabular-nums">{cur?.dial}</bdi>
        <ChevronDown className="h-4 w-4 text-muted-light dark:text-muted-dark" />
      </button>
      {open && (
        <div className="absolute z-30 top-full mt-1 w-full rounded-xl border border-border-light dark:border-border-dark bg-white dark:bg-surface-dark shadow-xl overflow-hidden">
          <div className="p-2 border-b border-border-light dark:border-border-dark">
            <div className="relative">
              <Search className="h-4 w-4 absolute top-1/2 -translate-y-1/2 start-3 text-muted-light dark:text-muted-dark" />
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="ابحث باسم الدولة أو رمزها (مثال: 971)"
                className="w-full h-10 ps-9 pe-3 rounded-input bg-bg-light dark:bg-bg-dark text-body focus:outline-none"
              />
            </div>
          </div>
          <ul role="listbox" className="max-h-72 overflow-y-auto py-1">
            {list.length === 0 && <li className="px-3 py-4 text-small text-center text-muted-light dark:text-muted-dark">لا توجد دولة بهذا الاسم</li>}
            {allowAll && !term && (
              <li>
                <button
                  type="button"
                  role="option"
                  aria-selected={value === ''}
                  onClick={() => { onChange(''); setOpen(false); }}
                  className={cn('w-full px-3 py-2 flex items-center gap-2.5 text-start text-body hover:bg-primary/5', value === '' && 'bg-primary/10 text-primary font-semibold')}
                >
                  <Globe2 className="h-4 w-4 text-muted-light dark:text-muted-dark" />
                  <span className="flex-1">كل الدول</span>
                  {value === '' && <Check className="h-4 w-4" />}
                </button>
              </li>
            )}
            {list.map((c, i) => {
              const off = c.offers.length === 0;
              const heading = i === 0 && isArab(c.code) ? 'الدول العربية' : i === firstOther && firstOther > 0 ? 'دول أخرى' : null;
              return (
                <li key={c.code}>
                  {heading && <p className="px-3 pt-2.5 pb-1 text-[11px] font-bold text-muted-light dark:text-muted-dark">{heading}</p>}
                  <button
                    type="button"
                    role="option"
                    aria-selected={c.code === value}
                    disabled={off}
                    onClick={() => { onChange(c.code); setOpen(false); setQ(''); }}
                    className={cn(
                      'w-full px-3 py-2 flex items-center gap-2.5 text-start text-body',
                      off ? 'opacity-50 cursor-not-allowed' : 'hover:bg-primary/5',
                      c.code === value && 'bg-primary/10 text-primary font-semibold',
                    )}
                  >
                    <Flag code={c.code} />
                    <span className="flex-1 truncate">{c.nameAr}{off ? ' — غير متاح حاليًا' : ''}</span>
                    <bdi dir="ltr" className="text-small text-muted-light dark:text-muted-dark tabular-nums">{c.dial}</bdi>
                    {c.code === value && <Check className="h-4 w-4" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

/** A number on offer in the buy table. */
interface Avail {
  e164: string;
  country: NumberCountry;
  offer: TypeOffer;
}

/**
 * The provider's inventory for the table: one country → 8 numbers of each type it sells; all countries
 * → 2 of each, the Arab countries first.
 */
function availableRows(country: string, type: NumberType | '', contains: string): Avail[] {
  const list = country ? [countryOf(country)].filter((c): c is NumberCountry => !!c) : COUNTRIES_ARAB_FIRST;
  const per = country ? 8 : 2;
  const out: Avail[] = [];
  for (const c of list) {
    for (const offer of c.offers) {
      if (type && offer.type !== type) continue;
      for (const e164 of searchAvailable(c.code, offer.type, contains).slice(0, per)) {
        if (!out.some((r) => r.e164 === e164)) out.push({ e164, country: c, offer });
      }
    }
  }
  return out;
}

const PAGE = 30;
const SHORT_TYPE: Record<NumberType, string> = { local: 'أرضي', mobile: 'موبايل', tollfree: 'مجاني 800' };
/** «+971 50 012 1900»: country code, then the national number in groups of 3–4 for readability. */
function prettyE164(e164: string, dial?: string): string {
  const cc = dial && e164.startsWith(dial) ? dial : e164.slice(0, 4);
  const rest = e164.slice(cc.length);
  const parts = rest.length > 7 ? [rest.slice(0, rest.length - 7), rest.slice(-7, -4), rest.slice(-4)] : [rest.slice(0, rest.length - 4), rest.slice(-4)];
  return [cc, ...parts.filter(Boolean)].join(' ');
}

/** «شراء رقم» — a table of numbers on offer, filtered by country (Arab first), type and digits. */
/** The old /numbers/buy page is now a tab of /numbers. */
export function NumbersBuyPage(): JSX.Element {
  return <Navigate to="/numbers?tab=buy" replace />;
}

/** Popular countries: the hero's flags and the country cards. */
const BUY_FEATURED = ['AE', 'EG', 'KW', 'QA', 'BH', 'JO', 'MA', 'SA', 'OM', 'US', 'GB', 'DE', 'CA'];
const BUY_CSS = `.qn-hero{background:linear-gradient(120deg,#1D4ED8 0%,#2563EB 45%,#3B82F6 100%)}.qn-soft{color:rgba(255,255,255,.85)}.qn-stat{background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.18)}.qn-flag{width:40px;height:28px;border-radius:6px;box-shadow:0 4px 12px rgba(16,24,40,.25);outline:2px solid rgba(255,255,255,.7)}.qn-row{scrollbar-width:thin}.qn-wall{position:absolute;inset-block:0;inset-inline-end:0;width:58%;overflow:hidden;-webkit-mask-image:linear-gradient(to right,#000 30%,transparent 92%);mask-image:linear-gradient(to right,#000 30%,transparent 92%)}.qn-wall-grid{position:absolute;inset-inline-end:-40px;top:50%;width:760px;display:grid;grid-template-columns:repeat(12,1fr);gap:10px;transform:translateY(-50%) rotate(-12deg);opacity:.9}.qn-wall-flag{width:100%;height:auto;aspect-ratio:3/2;border-radius:6px;box-shadow:0 4px 10px rgba(15,23,42,.25);outline:1.5px solid rgba(255,255,255,.55)}@keyframes qnDrift{from{transform:translateY(-50%) rotate(-12deg) translateX(0)}to{transform:translateY(-50%) rotate(-12deg) translateX(-40px)}}.qn-wall-grid{animation:qnDrift 18s ease-in-out infinite alternate}@media (prefers-reduced-motion:reduce){.qn-wall-grid{animation:none}}.qn-flag-md{width:40px;height:28px;border-radius:6px;box-shadow:0 1px 3px rgba(16,24,40,.12)}.qn-flag-sm{width:28px;height:20px;border-radius:4px}.qn-card{transition:transform .25s cubic-bezier(.16,1,.3,1),box-shadow .25s cubic-bezier(.16,1,.3,1),border-color .2s}.qn-card:not(:disabled):hover{transform:translateY(-2px);box-shadow:0 8px 24px rgba(16,24,40,.08);border-color:rgba(37,99,235,.4)}.qn-sel{border-color:#2563EB;background:rgba(37,99,235,.05);box-shadow:0 0 0 3px rgba(37,99,235,.15)}.qn-off{opacity:.55;cursor:not-allowed}.qn-h{font-size:1.3rem;line-height:1.4}.qn-num{font-size:1.3rem}.qn-price{font-size:1.15rem}@media (min-width:1024px){.qn-h{font-size:1.55rem}}@media (prefers-reduced-motion:reduce){.qn-card{transition:none}.qn-card:hover{transform:none}}`;

function BuyNumbersPanel(): JSX.Element {
  const navigate = useNavigate();
  const docs = useNumbersStore((s) => s.docs);
  const owned = useNumbersStore((s) => s.numbers);
  const [stepNo, setStepNo] = useState<1 | 2 | 3>(1);
  const [countryQ, setCountryQ] = useState('');
  const [allCountries, setAllCountries] = useState(false);
  const [country, setCountry] = useState('');
  const [type, setType] = useState<NumberType | ''>('');
  const [caps, setCaps] = useState<Capability[]>([]);
  const [contains, setContains] = useState('');
  const [view, setView] = useState<'cards' | 'table'>('cards');
  const [limit, setLimit] = useState(PAGE);
  const [pick, setPick] = useState<Avail | null>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const digits = contains.replace(/\D/g, '');
  const docsOk = (c: NumberCountry): boolean => c.docs.length === 0 || docs[c.code]?.status === 'approved';
  const cur = country ? countryOf(country) : undefined;
  const rows = useMemo(() => {
    if (!country || !type) return [];
    let list = availableRows(country, type, digits).filter((r) => !owned.some((n) => n.e164 === r.e164));
    if (caps.length) list = list.filter((r) => caps.every((c) => r.offer.caps.includes(c)));
    return list;
  }, [country, type, digits, owned, caps]);
  useEffect(() => setLimit(PAGE), [country, type, digits, caps]);
  const withOffers = NUMBER_COUNTRIES.filter((c) => c.offers.length > 0);
  const featured = BUY_FEATURED.map(countryOf).filter((c): c is NumberCountry => !!c && c.offers.length > 0);
  const minAll = Math.min(...withOffers.flatMap((c) => c.offers.map((o) => o.monthlyUsd)));
  const instantCount = withOffers.filter((c) => c.docs.length === 0).length;
  // Decorative wall of every flag we sell, Arab countries first.
  const wall = useMemo(() => {
    const rest = withOffers.map((c) => c.code).filter((c) => !BUY_FEATURED.includes(c) && FLAGS[c]);
    const out = Array.from({ length: 84 }, (_, i) => rest[i % rest.length]);
    // The Arab flags sit in the middle rows, on the side the fade leaves fully visible.
    const spots = [40, 41, 42, 43, 44, 45, 46, 53, 54, 55, 56, 57, 58];
    BUY_FEATURED.forEach((c, i) => { if (spots[i] !== undefined) out[spots[i]] = c; });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const go = (n: 1 | 2 | 3): void => { setStepNo(n); requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })); };
  const chooseCountry = (code: string): void => {
    if (!code) return;
    const c = countryOf(code);
    setCountry(code); setPick(null); setContains(''); setCaps([]);
    // Keep the type when the new country offers it; otherwise pick it again.
    if (!c?.offers.some((o) => o.type === type)) setType('');
    go(2);
  };
  const chooseType = (tp: NumberType): void => { setType(tp); setPick(null); };
  const choosePick = (r: Avail): void => setPick(r);
  const reached = type ? 3 : country ? 2 : 1;
  const STEPS = ['الدولة', 'نوع الرقم', 'اختيار الرقم'] as const;
  const cq = countryQ.trim();
  const countryList = cq
    ? withOffers.filter((c) => c.nameAr.includes(cq) || c.code.toLowerCase().includes(cq.toLowerCase()) || (c.dial ?? '').includes(cq.replace(/\D/g, '') || '§'))
    : allCountries ? [...featured, ...withOffers.filter((c) => !BUY_FEATURED.includes(c.code))] : featured;
  const chip = (on: boolean, label: ReactNode, onClick: () => void, key: string): JSX.Element => (
    <button key={key} type="button" aria-pressed={on} onClick={onClick} className={cn('h-9 px-3.5 rounded-full border text-small font-medium transition-colors whitespace-nowrap inline-flex items-center gap-1.5', on ? 'bg-primary text-white border-primary' : 'border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark hover:border-primary/40')}>{on && <Check className="h-3.5 w-3.5" />}{label}</button>
  );
  const docsBadge = (c: NumberCountry, short = false): JSX.Element => docsOk(c)
    ? <Hint text={c.docs.length ? `مستنداتك لـ${c.nameAr} معتمدة، فيُفعَّل الرقم فور الدفع.` : 'لا تتطلب مستندات، ويُفعَّل الرقم فور الدفع.'}><span className="text-[11px] px-1.5 py-0.5 rounded-full bg-success/10 text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 whitespace-nowrap cursor-help"><Zap className="h-3 w-3" />{short ? 'فوري' : 'تفعيل فوري'}</span></Hint>
    : <Hint text={`يتطلب: ${c.docs.map((d) => DOC_LABEL[d]).join('، ')}. تُرفع بعد اختيار الرقم، ويُدفع الاشتراك بعد اعتمادها.`}><span className="text-[11px] px-1.5 py-0.5 rounded-full bg-warning/15 text-amber-700 dark:text-amber-300 whitespace-nowrap cursor-help">{docs[c.code]?.status === 'in_review' ? (short ? 'قيد المراجعة' : 'مستنداتك قيد المراجعة') : short ? 'مستندات' : 'يتطلب مستندات'}</span></Hint>;
  const TYPE_ICON: Record<NumberType, typeof Phone> = { local: Phone, mobile: Smartphone, tollfree: Headphones };
  const summary = (
    <div className="flex flex-wrap items-center gap-2 text-small">
      {cur && <button type="button" onClick={() => go(1)} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-border-light dark:border-border-dark hover:border-primary/40"><Flag code={cur.code} className="qn-flag-sm" />{cur.nameAr}<Pencil className="h-3 w-3 text-muted-light dark:text-muted-dark" /></button>}
      {type && <button type="button" onClick={() => go(2)} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-border-light dark:border-border-dark hover:border-primary/40">{TYPE_LABEL[type]}{caps.length > 0 && <span className="text-muted-light dark:text-muted-dark">· {caps.map((c) => CAP_LABEL[c]).join('، ')}</span>}<Pencil className="h-3 w-3 text-muted-light dark:text-muted-dark" /></button>}
    </div>
  );

  return (
    <div className="space-y-4">
      <style>{BUY_CSS}</style>
      <section className="qn-hero relative overflow-hidden rounded-card text-white px-5 py-6 lg:px-7 lg:py-7">
        <div aria-hidden className="qn-wall hidden md:block">
          <div className="qn-wall-grid">
            {wall.map((code, i) => <Flag key={`${code}-${i}`} code={code} className="qn-wall-flag" />)}
          </div>
        </div>
        <div className="relative max-w-xl">
          <p className="qn-h font-extrabold leading-snug">رقم لشركتك في عشرات الدول خلال دقائق</p>
          <p className="text-small mt-1.5 qn-soft">اختر الدولة والرقم المناسب، واستقبل المكالمات والرسائل وردّ عليها من Qhub مباشرة.</p>
          <div className="flex flex-wrap gap-2 mt-4">
            {([[String(withOffers.length), 'دولة'], [String(instantCount), 'بتفعيل فوري'], [moneyExact(minAll), 'يبدأ الرقم شهريًا']] as const).map(([v, t]) => (
              <span key={t} className="qn-stat rounded-xl px-3 py-1.5"><b className="text-body font-extrabold tabular-nums">{v}</b> <span className="text-[12px] qn-soft">{t}</span></span>
            ))}
          </div>
        </div>
      </section>

      <div ref={topRef} className="scroll-mt-24" />
      <nav aria-label="خطوات الشراء" className="rounded-card border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark px-4 py-3.5 lg:px-6">
        <ol className="flex items-center">
          {STEPS.map((t, i) => {
            const n = (i + 1) as 1 | 2 | 3;
            const done = n < stepNo;
            const on = n === stepNo;
            const can = n <= reached && n !== stepNo;
            return (
              <li key={t} className={cn('flex items-center', i < STEPS.length - 1 && 'flex-1')}>
                <button type="button" disabled={!can} aria-current={on ? 'step' : undefined} onClick={() => can && go(n)} className={cn('flex items-center gap-2.5 rounded-full pe-1 transition-colors', can ? 'hover:text-primary' : 'cursor-default')}>
                  <span className={cn('h-8 w-8 rounded-full text-small font-bold inline-flex items-center justify-center flex-shrink-0 transition-colors', done ? 'bg-success text-white' : on ? 'bg-primary text-white ring-4 ring-primary/15' : 'border-2 border-border-light dark:border-border-dark text-muted-light dark:text-muted-dark')}>{done ? <Check className="h-4 w-4" /> : n}</span>
                  <span className={cn('text-small whitespace-nowrap hidden sm:block', on ? 'font-bold' : done ? 'font-semibold' : 'text-muted-light dark:text-muted-dark')}>{t}</span>
                </button>
                {i < STEPS.length - 1 && <span aria-hidden className={cn('flex-1 h-0.5 mx-3 rounded-full', n < stepNo ? 'bg-success' : 'bg-border-light dark:bg-border-dark')} />}
              </li>
            );
          })}
        </ol>
      </nav>

      {stepNo === 1 && (
        <Card className="p-4 lg:p-5 space-y-4">
          <div className="flex items-end justify-between gap-3 flex-wrap">
            <div>
              <p className="text-body font-bold">اختر الدولة</p>
              <p className="text-[12.5px] text-muted-light dark:text-muted-dark">الدولة التي سيتصل منها عملاؤك أو تتصل بهم.</p>
            </div>
            <div className="w-full sm:w-72"><Input aria-label="ابحث عن دولة" placeholder="ابحث باسم الدولة أو رمزها" icon={<Search className="h-4 w-4" />} value={countryQ} onChange={(e) => setCountryQ(e.target.value)} /></div>
          </div>
          {countryList.length === 0 && <p className="text-small text-muted-light dark:text-muted-dark py-6 text-center">لا توجد دولة مطابقة.</p>}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {countryList.map((c) => {
              const min = Math.min(...c.offers.map((o) => o.monthlyUsd));
              const sel = country === c.code;
              return (
                <button key={c.code} type="button" aria-pressed={sel} onClick={() => chooseCountry(c.code)} className={cn('qn-card relative text-start rounded-card border p-3', sel ? 'qn-sel' : 'border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark')}>
                  <span className="flex items-start justify-between gap-2">
                    <span className="flex items-center gap-2 min-w-0"><Flag code={c.code} className="qn-flag-sm flex-shrink-0" /><span className="font-bold text-small truncate">{c.nameAr}</span></span>
                    <span className="flex-shrink-0">{docsBadge(c, true)}</span>
                  </span>
                  <span className="block text-[12px] text-muted-light dark:text-muted-dark mt-2">من {moneyExact(min)} / شهر</span>
                </button>
              );
            })}
          </div>
          {!cq && (
            <div className="text-center">
              <Button size="sm" variant="secondary" onClick={() => setAllCountries((v) => !v)}>{allCountries ? 'عرض الدول الأكثر طلبًا فقط' : `عرض كل الدول (${withOffers.length})`}</Button>
            </div>
          )}
        </Card>
      )}

      {stepNo === 2 && cur && (
        <Card className="p-4 lg:p-5 space-y-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <p className="text-body font-bold">اختر نوع الرقم</p>
              <p className="text-[12.5px] text-muted-light dark:text-muted-dark">الأنواع المتاحة في {cur.nameAr}.</p>
            </div>
            {summary}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {ALL_TYPES.map((tp) => {
              const offer = cur.offers.find((o) => o.type === tp);
              const sel = type === tp;
              const I = TYPE_ICON[tp];
              return (
                <button key={tp} type="button" disabled={!offer} aria-pressed={sel} onClick={() => offer && chooseType(tp)} className={cn('qn-card relative text-start rounded-card border p-4 flex flex-col gap-2', !offer ? 'qn-off border-border-light dark:border-border-dark' : sel ? 'qn-sel' : 'border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark')}>
                  {sel && <Check className="h-4 w-4 text-primary absolute top-3 end-3" />}
                  <span className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center"><I className="h-5 w-5" /></span>
                  <span className="font-bold text-body">{TYPE_LABEL[tp]}</span>
                  <span className="text-[12.5px] text-muted-light dark:text-muted-dark leading-relaxed">{TYPE_HINT[tp]}</span>
                  {offer ? (
                    <>
                      <span className="flex flex-wrap gap-1">{offer.caps.map((c) => <span key={c} className={cn('text-[11px] px-1.5 py-0.5 rounded-full', CHIP_BLUE)}>{CAP_LABEL[c]}</span>)}</span>
                      <span className="mt-auto pt-2 border-t border-border-light dark:border-border-dark"><b className="qn-price font-extrabold tabular-nums">{moneyExact(offer.monthlyUsd)}</b><span className="text-[12px] text-muted-light dark:text-muted-dark"> / شهر</span></span>
                    </>
                  ) : <span className="mt-auto text-[12px] text-muted-light dark:text-muted-dark">غير متاح في {cur.nameAr}</span>}
                </button>
              );
            })}
          </div>
          <div className="rounded-xl border border-border-light dark:border-border-dark bg-bg-light/60 dark:bg-bg-dark/60 px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-1 text-small">
            <span><span className="text-muted-light dark:text-muted-dark">الدقيقة الواردة:</span> <b>{rateMoney(cur.inboundPerMinUsd)}</b></span>
            <span><span className="text-muted-light dark:text-muted-dark">المكالمة الصادرة:</span> <b>حسب الدولة المتصل بها</b></span>
            <span><span className="text-muted-light dark:text-muted-dark">المستندات:</span> <b>{cur.docs.length ? cur.docs.map((d) => DOC_LABEL[d]).join('، ') : 'لا يحتاج'}</b></span>
          </div>
          {type && (
            <div role="group" aria-label="الخدمات" className="flex flex-wrap items-center gap-1.5">
              <span className="text-small text-muted-light dark:text-muted-dark me-1">أحتاج رقمًا يدعم (اختياري)</span>
              {(Object.keys(CAP_LABEL) as Capability[]).map((c) => chip(caps.includes(c), CAP_LABEL[c], () => setCaps((v) => (v.includes(c) ? v.filter((z) => z !== c) : [...v, c])), `c-${c}`))}
            </div>
          )}
          <div className="flex items-center justify-between gap-3 border-t border-border-light dark:border-border-dark pt-4">
            <Button variant="secondary" onClick={() => go(1)}><ArrowRight className="h-4 w-4" /> رجوع</Button>
            <Button className="text-white" disabled={!type} onClick={() => go(3)}>التالي <ArrowLeft className="h-4 w-4" /></Button>
          </div>
        </Card>
      )}

      {stepNo === 3 && cur && type && (
        <Card className="p-4 lg:p-5 space-y-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <p className="text-body font-bold">اختر الرقم</p>
              <p className="text-[12.5px] text-muted-light dark:text-muted-dark"><b className="tabular-nums text-current">{rows.length}</b> {rows.length > 2 && rows.length < 11 ? 'أرقام متاحة' : 'رقمًا متاحًا'}</p>
            </div>
            {summary}
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative w-full sm:w-80">
              <Search className="h-4 w-4 absolute top-1/2 -translate-y-1/2 start-3 text-muted-light pointer-events-none" />
              <input aria-label="ابحث برقم يحتوي على أرقام معيّنة" inputMode="numeric" value={contains} onChange={(e) => setContains(e.target.value)} placeholder="ابحث بأرقام داخل الرقم، مثل 555" className="w-full h-10 rounded-lg border border-border-light dark:border-border-dark bg-transparent ps-9 pe-3 text-small focus:outline-none focus:border-primary" />
            </div>
            <div role="group" aria-label="طريقة العرض" className="inline-flex h-10 items-center rounded-lg border border-border-light dark:border-border-dark p-0.5 ms-auto">
              {([['cards', 'كروت', LayoutGrid], ['table', 'جدول', Rows3]] as const).map(([v, t, I]) => (
                <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={cn('h-8 px-3 rounded-md text-small font-medium inline-flex items-center gap-1.5 transition-colors', view === v ? 'bg-primary text-white' : 'text-muted-light dark:text-muted-dark hover:text-current')} style={view === v ? { color: '#fff' } : undefined}><I className="h-4 w-4" />{t}</button>
              ))}
            </div>
          </div>
          {rows.length === 0 ? (
            <div className="py-10 text-center">
              <Search className="h-7 w-7 mx-auto text-muted-light dark:text-muted-dark" />
              <p className="text-body font-semibold mt-2">لا توجد أرقام مطابقة</p>
              <p className="text-small text-muted-light dark:text-muted-dark mt-1">جرّب أرقامًا أخرى، أو غيّر الخدمات المطلوبة.</p>
            </div>
          ) : view === 'cards' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              {rows.slice(0, limit).map((r) => (
                <button key={r.e164} type="button" onClick={() => choosePick(r)} className="qn-card group text-start rounded-card border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark p-4 flex flex-col gap-3">
                  <span className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 min-w-0">
                      <Flag code={r.country.code} className="h-3.5 w-5 rounded-[3px] flex-shrink-0" />
                      <b className="text-[15px] font-extrabold leading-tight whitespace-nowrap"><Ltr>{prettyE164(r.e164, r.country.dial)}</Ltr></b>
                    </span>
                    <span className="flex items-center gap-1 text-muted-light dark:text-muted-dark" aria-label={r.offer.caps.map((c) => CAP_LABEL[c]).join('، ')}>
                      {r.offer.caps.includes('voice') && <Hint text="مكالمات"><Phone className="h-3.5 w-3.5" /></Hint>}
                      {r.offer.caps.includes('sms') && <Hint text="SMS"><MessageSquare className="h-3.5 w-3.5" /></Hint>}
                      {r.offer.caps.includes('whatsapp') && <Hint text="واتساب"><Send className="h-3.5 w-3.5" /></Hint>}
                    </span>
                  </span>
                  <span className="flex items-center justify-between gap-3 border-t border-border-light dark:border-border-dark pt-3">
                    <span><b className="text-body font-extrabold tabular-nums">{moneyExact(r.offer.monthlyUsd)}</b><span className="text-[12px] text-muted-light dark:text-muted-dark"> / شهر</span></span>
                    <span className="h-8 px-3.5 rounded-lg bg-primary text-white text-small font-semibold inline-flex items-center group-hover:bg-primary-dark transition-colors">اختيار</span>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border-light dark:border-border-dark">
              <table className="w-full text-small">
                <thead className="bg-bg-light dark:bg-bg-dark text-muted-light dark:text-muted-dark text-[12px]">
                  <tr>{['الرقم', 'النوع', 'يدعم', 'التفعيل', 'الاشتراك الشهري', ''].map((h, i) => <th key={i} className={cn('text-start font-semibold px-4 py-3 whitespace-nowrap', (i === 1 || i === 3) && 'hidden md:table-cell')}>{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-border-light dark:divide-border-dark">
                  {rows.slice(0, limit).map((r) => (
                    <tr key={r.e164} onClick={() => choosePick(r)} className="cursor-pointer hover:bg-primary/[0.04] transition-colors">
                      <td className="px-4 py-3 whitespace-nowrap"><span className="flex items-center gap-2.5"><Flag code={r.country.code} className="qn-flag-sm" /><b className="text-body tracking-wide"><Ltr>{prettyE164(r.e164, r.country.dial)}</Ltr></b></span></td>
                      <td className="hidden md:table-cell px-4 py-3 whitespace-nowrap">{TYPE_LABEL[r.offer.type]}</td>
                      <td className="px-4 py-3"><span className="flex flex-wrap gap-1">{r.offer.caps.map((c) => <span key={c} className={cn('text-[11px] px-1.5 py-0.5 rounded-full whitespace-nowrap', CHIP_BLUE)}>{CAP_LABEL[c]}</span>)}</span></td>
                      <td className="hidden md:table-cell px-4 py-3 whitespace-nowrap">{docsBadge(r.country)}</td>
                      <td className="px-4 py-3 whitespace-nowrap"><b className="tabular-nums">{moneyExact(r.offer.monthlyUsd)}</b><span className="text-[12px] text-muted-light dark:text-muted-dark"> / شهر</span></td>
                      <td className="px-4 py-3 whitespace-nowrap text-end"><Button size="sm" className="text-white" onClick={(e) => { e.stopPropagation(); choosePick(r); }}>اختيار</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="flex items-center justify-between gap-3 flex-wrap border-t border-border-light dark:border-border-dark pt-4">
            <Button variant="secondary" onClick={() => go(2)}><ArrowRight className="h-4 w-4" /> رجوع</Button>
            <span className="text-small text-muted-light dark:text-muted-dark">يعرض {Math.min(limit, rows.length)} من {rows.length}</span>
            {rows.length > limit ? <Button size="sm" variant="secondary" onClick={() => setLimit((l) => l + PAGE)}>عرض المزيد</Button> : <span />}
          </div>
        </Card>
      )}

      {pick && (
        <BuyReview
          pick={pick}
          onBack={() => setPick(null)}
          onBought={(id, needsDocs) => navigate(`/numbers/${id}${needsDocs ? '?docs=1' : ''}`)}
        />
      )}
    </div>
  );
}

/** What an amount is worth in talk time: outgoing calls inside the number's own country. */
function minutesText(usd: number, e164: string): string {
  return `≈ ${Math.floor(usd / rateTo(e164).callUsd).toLocaleString('en-US')} دقيقة`;
}
const MinutesHint = ({ e164 }: { e164: string }): JSX.Element => (
  <p className="text-[12px] text-muted-light dark:text-muted-dark">الدقائق تقريبية، لمكالمات صادرة داخل {destOf(e164)?.nameAr ?? 'دولة الرقم'}. تختلف حسب الدولة المتصل بها.</p>
);

/** «رصيد البداية»: a number's calls draw on its own balance, so one bought without any can't call yet. */
function StartBalancePicker({ e164, value, onChange }: { e164: string; value: number; onChange: (usd: number) => void }): JSX.Element {
  return (
    <div>
      <p className="font-bold">رصيد البداية</p>
      <p className="text-[12px] text-muted-light dark:text-muted-dark mt-0.5">المكالمات والرسائل تُخصم من رصيد الرقم، لا من الاشتراك الشهري.</p>
      <div role="radiogroup" aria-label="رصيد البداية" className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2.5">
        {[0, ...NUMBERS_TOPUP.packs.slice(0, 3)].map((usd) => (
          <button
            key={usd}
            type="button"
            role="radio"
            aria-checked={value === usd}
            onClick={() => onChange(usd)}
            className={cn('min-h-[3.25rem] rounded-xl border-2 font-bold tabular-nums transition-colors', value === usd ? 'border-primary bg-primary/5 text-primary' : 'border-border-light dark:border-border-dark hover:border-primary/40')}
          >
            {usd ? moneyExact(usd) : 'بدون رصيد'}
            {usd > 0 && <span className="block text-[11.5px] font-medium text-muted-light dark:text-muted-dark mt-0.5">{minutesText(usd, e164)}</span>}
          </button>
        ))}
      </div>
      <div className="mt-2">{value === 0 ? <p className="text-[12px] font-medium text-warning">لن تعمل المكالمات والرسائل قبل شحن الرصيد.</p> : <MinutesHint e164={e164} />}</div>
    </div>
  );
}
const START_BALANCE = NUMBERS_TOPUP.packs[0];

const TotalRow = ({ usd }: { usd: number }): JSX.Element => (
  <div className="flex justify-between gap-3 rounded-xl bg-bg-light dark:bg-bg-dark p-3 text-body font-bold">
    <span>الإجمالي الآن</span>
    <span className="tabular-nums">{moneyExact(usd)}</span>
  </div>
);

/** Documents approved: pay the first month (and a starting balance) to switch the reserved number on. */
function ActivateModal({ n, open, onClose }: { n: OwnedNumber; open: boolean; onClose: () => void }): JSX.Element {
  const activatePaid = useNumbersStore((s) => s.activatePaid);
  const pay = usePay();
  const [start, setStart] = useState(START_BALANCE);
  const total = n.monthlyUsd + start;
  const go = (): void => {
    onClose();
    pay({ kind: 'pay', usd: total, balanceUsd: start, numberId: n.id, e164: n.e164 }, () => activatePaid(n.id, start), 'تم تفعيل الرقم');
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="تفعيل الرقم"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>إلغاء</Button>
          <Button className="text-white" onClick={go}>ادفع {moneyExact(total)}</Button>
        </>
      }
    >
      <div className="space-y-4 text-small">
        <div className="rounded-card border border-border-light dark:border-border-dark divide-y divide-border-light dark:divide-border-dark">
          <Row k="الرقم" v={<Ltr>{n.e164}</Ltr>} />
          <Row k="الاشتراك الأول" v={moneyExact(n.monthlyUsd)} />
        </div>
        <StartBalancePicker e164={n.e164} value={start} onChange={setStart} />
        <TotalRow usd={total} />
      </div>
    </Modal>
  );
}

/** Confirm a number from the table, then pay (or reserve while documents are reviewed). Who answers it and recording are set later in the number's settings. */
function BuyReview({ pick, onBack, onBought }: { pick: Avail; onBack: () => void; onBought: (id: string, needsDocs: boolean) => void }): JSX.Element {
  const buy = useNumbersStore((s) => s.buy);
  const docs = useNumbersStore((s) => s.docs);
  const showToast = useUIStore((s) => s.showToast);
  const pay = usePay();
  const record = false;
  const c = pick?.country;
  const offer = pick?.offer;
  const docState = c ? docs[c.code]?.status ?? 'none' : 'none';
  const needsDocs = !!c && c.docs.length > 0 && docState !== 'approved';
  const voice = !!offer?.caps.includes('voice');
  const [start, setStart] = useState(START_BALANCE);
  useEffect(() => setStart(START_BALANCE), [pick]);
  const total = (offer?.monthlyUsd ?? 0) + start;
  const doBuy = (): void => {
    if (!pick || !c || !offer) return;
    // Answered by the default department's agent until changed in the number's settings.
    const route = routeFor(defaultAnswer(), voice);
    onBack();
    // Documents first: nothing is bought or charged until they're approved and the first month is paid.
    if (needsDocs) {
      const res = buy(c.code, offer.type, pick.e164, { paid: false, route, record });
      if (res.error || !res.id) return showToast(res.error ?? 'تعذّر إضافة الرقم', 'error');
      showToast(docState === 'in_review' ? 'تمت إضافة الرقم، وهو بانتظار اعتماد المستندات' : 'تمت إضافة الرقم. ارفع المستندات لاعتماده', 'success');
      return onBought(res.id, docState !== 'in_review');
    }
    pay(
      { kind: 'buy', usd: total, balanceUsd: start, country: c.code, type: offer.type, e164: pick.e164, route, record },
      () => {
        const res = buy(c.code, offer.type, pick.e164, { paid: true, route, record, balanceUsd: start });
        if (res.error || !res.id) showToast(res.error ?? 'تعذّر الشراء', 'error');
        else onBought(res.id, false);
      },
      `تم شراء ${ltr(pick.e164)} وتفعيله`,
    );
  };
  return (
    <Modal
      open
      onClose={onBack}
      title="المراجعة والدفع"
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onBack}>إلغاء</Button>
          <Button className="text-white" onClick={doBuy}>{needsDocs ? (docState === 'in_review' ? 'متابعة' : 'متابعة لرفع المستندات') : `انتقل للدفع · ${moneyExact(total)}`}</Button>
        </>
      }
    >
      {c && offer && (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] gap-4 text-small">
          <div className="space-y-4">
            <div className="rounded-card border border-border-light dark:border-border-dark divide-y divide-border-light dark:divide-border-dark">
              <Row k="الرقم" v={<span className="inline-flex items-center gap-2"><Flag code={c.code} /><b className="text-body tracking-wide"><Ltr>{prettyE164(pick.e164, c.dial)}</Ltr></b></span>} />
              <Row k="الدولة والنوع" v={`${c.nameAr} · ${TYPE_LABEL[offer.type]}`} />
              <Row k="يدعم" v={offer.caps.map((x) => CAP_LABEL[x]).join('، ')} />
              <Row k="الاشتراك الشهري" v={`${moneyExact(offer.monthlyUsd)} / شهر`} />
              <Row k="التجديد" v="شهريًا من بطاقتك" />
            </div>
            {c.docs.length > 0 && (
              <div className={cn('rounded-xl border p-3 flex items-start gap-2', docState === 'approved' ? 'border-success/30 bg-success/5' : 'border-warning/40 bg-warning/5')}>
                <ShieldCheck className={cn('h-4 w-4 mt-0.5 flex-shrink-0', docState === 'approved' ? 'text-success' : 'text-warning')} />
                <span>
                  {docState === 'approved'
                    ? `مستنداتك لـ${c.nameAr} معتمدة، ويُفعَّل الرقم فور الدفع.`
                    : docState === 'in_review'
                      ? `مستنداتك لـ${c.nameAr} قيد المراجعة، ويُدفع الاشتراك بعد اعتمادها.`
                      : `تتطلب ${c.nameAr}: ${c.docs.map((d) => DOC_LABEL[d]).join('، ')}. لا يُخصم أي مبلغ الآن، ويُدفع الاشتراك بعد اعتماد المستندات.`}
                </span>
              </div>
            )}
          </div>
          <div className="space-y-3">
            {!needsDocs ? (
              <>
                <StartBalancePicker e164={pick.e164} value={start} onChange={setStart} />
                <TotalRow usd={total} />
                <p className="text-[12px] text-muted-light dark:text-muted-dark">يُدفع الآن من بطاقتك المحفوظة، أو عبر Paymob إن لم توجد بطاقة. رصيد البداية يُدفع مرة واحدة، والاشتراك الشهري وحده يتجدد.</p>
              </>
            ) : (
              <div className="rounded-xl border border-border-light dark:border-border-dark p-3 space-y-1.5">
                <p className="font-semibold">الخطوات التالية</p>
                <ol className="list-decimal ps-5 space-y-1 text-muted-light dark:text-muted-dark">
                  <li>رفع المستندات</li>
                  <li>مراجعتها واعتمادها</li>
                  <li>دفع الاشتراك الأول</li>
                  <li>تفعيل الرقم</li>
                </ol>
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

const Row = ({ k, v }: { k: string; v: React.ReactNode }): JSX.Element => (
  <div className="flex justify-between gap-3 p-3">
    <span className="text-muted-light dark:text-muted-dark">{k}</span>
    <span className="font-semibold text-end">{v}</span>
  </div>
);

/* ── إعدادات الرقم ──────────────────────────────────────────────────── */
/** «تسجيل المكالمات» with what it costs once it's on. */
function RecordToggle({ checked, onChange, wide }: { checked: boolean; onChange: (v: boolean) => void; wide?: boolean }): JSX.Element {
  return (
    <div className="rounded-xl border border-border-light dark:border-border-dark">
      <label className="flex items-center justify-between gap-3 p-3 cursor-pointer">
        <span>
          <span className="block text-body font-semibold">تسجيل المكالمات</span>
          <span className="block text-[12px] text-muted-light dark:text-muted-dark">تسجيل كل مكالمة يتم الرد عليها، الواردة والصادرة</span>
        </span>
        <Switch label="تسجيل المكالمات" checked={checked} onChange={onChange} />
      </label>
      {checked && (
        <ul className={cn('border-t border-border-light dark:border-border-dark px-3 py-2.5 grid grid-cols-1 gap-x-8 gap-y-1.5 text-[12px] text-muted-light dark:text-muted-dark list-disc ps-7', wide && 'lg:grid-cols-2')}>
          <li>تكلفة التسجيل <b className="text-text-light dark:text-text-dark">{rateMoney(RECORDING.perMinUsd)} / دقيقة</b> من مدة كل مكالمة مسجّلة.</li>
          <li>تُخصم من رصيد الرقم بعد كل مكالمة مع تكلفة المكالمة: المجموع = تكلفة المكالمة + تكلفة التسجيل.</li>
          <li>المكالمة التي لم يرد عليها أحد لا تُسجَّل ولا تُحتسب. إذا ردّت القائمة الصوتية أو المساعد أولًا، تُحتسب دقائقهما.</li>
          <li>يُحفظ التسجيل {RECORDING.retentionDays} يومًا، ثم يُحذف تلقائيًا.</li>
          <li>يسمع الطرف الآخر في بداية المكالمة: «هذه المكالمة مسجّلة لأغراض الجودة».</li>
        </ul>
      )}
    </div>
  );
}

/** A number's settings, on its own page. */
/** Tells the page whether a tab holds unsaved edits (none once the tab is gone). */
function useReportDirty(dirty: boolean, onDirty: (dirty: boolean) => void): void {
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);
}

function NumberSettingsForm({ n, onDirty, onReleased }: { n: OwnedNumber; onDirty: (dirty: boolean) => void; /** The number is going away: nothing left to warn about. */ onReleased: () => void }): JSX.Element {
  const update = useNumbersStore((s) => s.update);
  const release = useNumbersStore((s) => s.release);
  const showToast = useUIStore((s) => s.showToast);
  const navigate = useNavigate();
  const { confirm } = useConfirm();
  const voice = n.caps.includes('voice');
  const [label, setLabel] = useState(n.label);
  const [forward, setForward] = useState(n.forwardTo ?? '');
  const [record, setRecord] = useState(!!n.record);
  const dirty = label !== n.label || forward !== (n.forwardTo ?? '') || record !== !!n.record;
  useReportDirty(dirty, onDirty);
  const reset = (): void => {
    setLabel(n.label);
    setForward(n.forwardTo ?? '');
    setRecord(!!n.record);
  };

  const save = (): void => {
    if (forward && !/^\+\d{8,15}$/.test(forward.replace(/\s/g, ''))) return showToast(`يجب أن يكون رقم التحويل بالصيغة الدولية، مثل ${ltr('+9689xxxxxxx')}`, 'error');
    const name = label.trim() || n.label;
    const to = forward.replace(/\s/g, '');
    // What is saved is what the fields show, so the form reads as saved.
    setLabel(name);
    setForward(to);
    update(n.id, { label: name, forwardTo: to || undefined, record });
    showToast('تم حفظ إعدادات الرقم', 'success');
  };
  const doRelease = async (): Promise<void> => {
    const ok = await confirm({
      title: 'حذف الرقم؟',
      message: `سيتوقف ${ltr(n.e164)} فورًا ويُلغى نهائيًا، ولا يمكن استرجاعه. لا يُسترد المتبقي من الاشتراك ولا رصيد الرقم.`,
      variant: 'danger',
      confirmText: 'نعم، احذف الرقم',
      cancelText: 'تراجع',
    });
    if (!ok) return;
    onReleased();
    release(n.id);
    showToast('تم حذف الرقم', 'success');
    navigate('/numbers');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-6 gap-y-4">
      <Input label="اسم الرقم" value={label} onChange={(e) => setLabel(e.target.value)} />
      <Input label="تحويل المكالمات إلى رقم آخر (اختياري)" value={forward} dir="ltr" placeholder="+9689xxxxxxx" onChange={(e) => setForward(e.target.value)} tip="إذا حددت رقمًا، تُحوَّل كل المكالمات الواردة إليه بدل مسار المكالمة، وتُحسب دقائق التحويل من رصيد الرقم كمكالمة واردة وصادرة معًا." />
      {voice && <div className="lg:col-span-2"><RecordToggle wide checked={record} onChange={setRecord} /></div>}
      <div className="lg:col-span-2 sticky bottom-3 z-20"><SaveBar dirty={dirty} onSave={save} onReset={reset} /></div>
      <div className="lg:col-span-2 flex items-center justify-between gap-3 flex-wrap">
        <p className="text-[12px] text-muted-light dark:text-muted-dark">حذف الرقم يلغيه نهائيًا.</p>
        <Button variant="ghost" className="text-danger" onClick={() => void doRelease()}>حذف الرقم</Button>
      </div>
    </div>
  );
}

/* ── مسار المكالمة ──────────────────────────────────────────────────── */
type FirstAnswer = 'agent' | 'ivr' | 'ai';
const FIRST: { key: FirstAnswer; title: string; text: string; Icon: typeof Phone; tone: string }[] = [
  { key: 'agent', title: 'الموظفون مباشرة', text: 'ترن المكالمة عند فريقك فورًا.', Icon: Users, tone: 'bg-primary/10 text-primary' },
  { key: 'ivr', title: 'الرد الآلي (IVR)', text: 'قائمة صوتية توجّه المتصل بضغطة زر.', Icon: ListTree, tone: 'bg-amber-500/10 text-amber-600' },
  { key: 'ai', title: 'المساعد الصوتي', text: 'يرد بصوت طبيعي ويحوّل عند الحاجة.', Icon: Bot, tone: 'bg-violet-500/10 text-violet-600' },
];

function FlowStep({ no, title, desc, children }: { no: number; title: string; desc: string; children: React.ReactNode }): JSX.Element {
  return (
    <section className="relative ps-11">
      <span className="absolute start-0 top-0 h-8 w-8 rounded-full bg-primary text-white text-small font-bold flex items-center justify-center" style={{ color: '#fff' }}>{no}</span>
      <span className="absolute start-[15px] top-9 bottom-[-20px] w-px bg-border-light dark:bg-border-dark" aria-hidden />
      <h3 className="text-body font-bold leading-8">{title}</h3>
      <p className="text-[12px] text-muted-light dark:text-muted-dark -mt-1 mb-3">{desc}</p>
      {children}
    </section>
  );
}

/**
 * «مسار المكالمة»: what happens to a call on this number, step by step — who picks it up first (the team,
 * the voice menu or the assistant), which agents ring and how, and what the caller gets when nobody answers.
 */
function CallFlowTab({ n, canManage, canUse, onDirty, onTry, onVoicemails, first }: {
  n: OwnedNumber; canManage: boolean; canUse: boolean; onDirty: (dirty: boolean) => void; onTry?: () => void; onVoicemails: () => void; first?: FirstAnswer;
}): JSX.Element {
  const update = useNumbersStore((s) => s.update);
  const showToast = useUIStore((s) => s.showToast);
  const voice = n.caps.includes('voice');
  const current: FirstAnswer = n.route.kind === 'ivr' || n.route.kind === 'ai' ? n.route.kind : 'agent';
  const [view, setView] = useState<FirstAnswer>(first ?? current);
  const [teamDirty, setTeamDirty] = useState(false);
  const [aiDirty, setAiDirty] = useState(false);
  useReportDirty(teamDirty || aiDirty, onDirty);
  const toAgents = (): void => {
    update(n.id, { route: { ...n.route, kind: 'agent', menuId: undefined } });
    showToast('ترن المكالمات الآن عند الموظفين مباشرة', 'success');
  };
  return (
    <div className="space-y-6">
      {n.forwardTo && (
        <Notice tone="info" text={`كل المكالمات تُحوَّل الآن إلى ${ltr(n.forwardTo)}، فلا يعمل المسار أدناه. ألغِ التحويل من «الإعدادات» ليعمل.`} />
      )}
      {voice && (
        <FlowStep no={1} title="من يستقبل المكالمة أولًا" desc="اختر واحدًا. الرد الآلي والمساعد الصوتي يحوّلان المتصل للموظفين في الخطوة التالية.">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {FIRST.map(({ key, title, text, Icon, tone }) => {
              const on = current === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setView(key)}
                  aria-pressed={view === key}
                  className={cn('text-start rounded-xl border p-3 transition-colors', view === key ? 'border-primary ring-1 ring-primary bg-primary/[0.03]' : 'border-border-light dark:border-border-dark hover:border-primary/40')}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={cn('h-8 w-8 rounded-lg inline-flex items-center justify-center', tone)}><Icon className="h-4 w-4" /></span>
                    {on && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-success/10 text-success">يعمل الآن</span>}
                  </div>
                  <p className="text-small font-bold mt-2">{title}</p>
                  <p className="text-[11.5px] text-muted-light dark:text-muted-dark mt-0.5">{text}</p>
                </button>
              );
            })}
          </div>
          <div className="mt-4">
            {view === 'agent' && (current === 'agent'
              ? <p className="text-[12.5px] text-muted-light dark:text-muted-dark">المكالمات ترن عند الموظفين مباشرة، حسب الخطوة التالية.</p>
              : canManage && (
                <div className="rounded-xl border border-border-light dark:border-border-dark p-3 flex items-center justify-between gap-3 flex-wrap">
                  <p className="text-[12.5px]">يرد الآن {current === 'ivr' ? 'الرد الآلي' : 'المساعد الصوتي'}. اجعل المكالمات ترن عند الموظفين مباشرة بدلًا منه؟</p>
                  <Button size="sm" variant="secondary" onClick={toAgents}>الموظفون مباشرة</Button>
                </div>
              ))}
            {view === 'ivr' && <NumberIvrTab n={n} canManage={canManage} onVoicemails={onVoicemails} />}
            {view === 'ai' && <NumberAiTab key={n.id} n={n} canManage={canManage} canUse={canUse} onDirty={setAiDirty} />}
          </div>
        </FlowStep>
      )}
      <FlowTeamForm n={n} canManage={canManage} onDirty={setTeamDirty} no={voice ? 2 : 1} />
      {onTry && (
        <div className="ps-11 flex items-center gap-3 flex-wrap">
          <Button size="sm" variant="secondary" disabled={teamDirty || aiDirty} onClick={onTry}><PhoneIncoming className="h-4 w-4" /> جرّب مكالمة واردة</Button>
          <span className="text-[12px] text-muted-light dark:text-muted-dark">{teamDirty || aiDirty ? 'احفظ التعديلات أولًا لتجرّبها.' : 'شاهد ما يحدث عندما يتصل عميل بهذا الرقم.'}</span>
        </div>
      )}
    </div>
  );
}

const RING_SECS = [10, 15, 20, 30, 45];

/** Steps 2 and 3 of the call flow: the agents and how a call picks one, then what happens when nobody answers. */
function FlowTeamForm({ n, canManage, onDirty, no }: { n: OwnedNumber; canManage: boolean; onDirty: (dirty: boolean) => void; no: number }): JSX.Element {
  const update = useNumbersStore((s) => s.update);
  const showToast = useUIStore((s) => s.showToast);
  const was = answerFromRoute(n);
  const wasStrategy = n.route.strategy ?? 'rotate';
  const wasRing = n.route.ringSec ?? 20;
  const wasNoAnswer = n.route.noAnswer ?? 'message';
  const [answer, setAnswer] = useState<AnswerState>(was);
  const [strategy, setStrategy] = useState<RingStrategy>(wasStrategy);
  const [ringSec, setRingSec] = useState(wasRing);
  const [noAnswer, setNoAnswer] = useState(wasNoAnswer);
  const dirty =
    answer.departmentId !== was.departmentId || [...answer.agentIds].sort().join() !== [...was.agentIds].sort().join()
    || strategy !== wasStrategy || ringSec !== wasRing || noAnswer !== wasNoAnswer;
  useReportDirty(dirty, onDirty);
  const reset = (): void => { setAnswer(was); setStrategy(wasStrategy); setRingSec(wasRing); setNoAnswer(wasNoAnswer); };
  const save = (): void => {
    if (answer.agentIds.length === 0) return showToast('اختر موظفًا واحدًا على الأقل من القسم', 'error');
    update(n.id, { route: { ...n.route, id: answer.agentIds[0], agentIds: answer.agentIds, departmentId: answer.departmentId || undefined, strategy, ringSec, noAnswer } });
    showToast('تم حفظ مسار المكالمة', 'success');
  };
  const voice = n.caps.includes('voice');
  return (
    <>
      <FlowStep no={no} title="الموظفون" desc="من ترن عندهم المكالمة، وكيف تُوزَّع بينهم.">
        <fieldset disabled={!canManage} className="space-y-4">
          <AnswerSettings value={answer} onChange={setAnswer} />
          {answer.agentIds.length > 1 && (
            <div>
              <p className="text-small font-medium text-muted-light dark:text-muted-dark mb-1.5">طريقة التوزيع</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(Object.keys(RING_STRATEGY) as RingStrategy[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setStrategy(k)}
                    aria-pressed={strategy === k}
                    className={cn('text-start rounded-xl border p-2.5', strategy === k ? 'border-primary bg-primary/[0.04] ring-1 ring-primary' : 'border-border-light dark:border-border-dark hover:border-primary/40')}
                  >
                    <p className="text-small font-bold">{RING_STRATEGY[k].label}</p>
                    <p className="text-[11.5px] text-muted-light dark:text-muted-dark mt-0.5">{RING_STRATEGY[k].desc}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
          {voice && (
            <div className="max-w-xs">
              <Select label="مدة الرنين قبل الانتقال" value={String(ringSec)} onChange={(e) => setRingSec(Number(e.target.value))}>
                {RING_SECS.map((v) => <option key={v} value={v}>{v} ثانية</option>)}
              </Select>
            </div>
          )}
        </fieldset>
      </FlowStep>
      {voice && (
        <FlowStep no={no + 1} title="إذا لم يرد أحد" desc="عندما يكون كل الموظفين مشغولين أو لا يرد أحد خلال مدة الرنين.">
          <fieldset disabled={!canManage} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {([
              ['message', 'رسالة اعتذار', ALL_BUSY_MESSAGE, MessageSquare],
              ['voicemail', 'بريد صوتي', `${NO_ANSWER_VOICEMAIL} تصلك الرسالة مكتوبة في «المكالمات والرسائل».`, Voicemail],
            ] as const).map(([k, title, text, Icon]) => (
              <button
                key={k}
                type="button"
                onClick={() => setNoAnswer(k)}
                aria-pressed={noAnswer === k}
                className={cn('text-start rounded-xl border p-3', noAnswer === k ? 'border-primary bg-primary/[0.04] ring-1 ring-primary' : 'border-border-light dark:border-border-dark hover:border-primary/40')}
              >
                <p className="text-small font-bold inline-flex items-center gap-1.5"><Icon className="h-4 w-4 text-primary" /> {title}</p>
                <p className="text-[11.5px] text-muted-light dark:text-muted-dark mt-1">«{text}»</p>
              </button>
            ))}
          </fieldset>
        </FlowStep>
      )}
      {canManage && <div className={cn('ps-11', dirty && 'sticky bottom-3 z-20')}><SaveBar dirty={dirty} onSave={save} onReset={reset} /></div>}
    </>
  );
}

/* ── اتصال أو رسالة ─────────────────────────────────────────────────── */
/** Call or text from one number; its own balance pays. */
function Dialer({
  numberId,
  initialTo,
  initialMode,
  onClose,
}: {
  numberId: string;
  initialTo?: string;
  initialMode?: 'call' | 'sms';
  onClose: () => void;
}): JSX.Element {
  const fromNum = useNumbersStore((s) => s.numbers.find((n) => n.id === numberId && isLive(n)));
  const balance = fromNum?.balance ?? 0;
  const setBalanceAlert = useNumbersStore((s) => s.setBalanceAlert);
  const logCall = useNumbersStore((s) => s.logCall);
  const sendSms = useNumbersStore((s) => s.sendSms);
  const showToast = useUIStore((s) => s.showToast);
  const [mode, setMode] = useState<'call' | 'sms'>(initialMode === 'sms' && fromNum?.caps.includes('sms') ? 'sms' : 'call');
  const [to, setTo] = useState(initialTo ?? '');
  const [text, setText] = useState('');
  const [secs, setSecs] = useState<number | null>(null);
  const timer = useRef<number>();
  const toClean = to.replace(/[^\d+]/g, '');
  const valid = /^\+\d{8,15}$/.test(toClean);
  const dest = valid ? destOf(toClean) : null;
  const rate = rateTo(toClean);
  const international = !!dest && !!fromNum && dest.code !== fromNum.country;
  const parts = smsParts(text);
  const live = secs !== null ? Math.max(1, Math.ceil(secs / 60)) * (rate.callUsd + (fromNum?.record ? RECORDING.perMinUsd : 0)) : 0;

  const end = (): void => {
    window.clearInterval(timer.current);
    if (secs === null || !fromNum) return;
    const err = logCall(fromNum.id, toClean, Math.max(1, secs));
    setSecs(null);
    showToast(err ?? `انتهت المكالمة — ${dur(secs)}`, err ? 'error' : 'success');
  };
  useEffect(() => () => window.clearInterval(timer.current), []);
  // Stop the call when the balance can't cover the next minute.
  useEffect(() => {
    if (secs !== null && secs > 0 && secs % 60 === 0 && balance - live < rate.callUsd) {
      end();
      if (fromNum) setBalanceAlert({ numberId: fromNum.id, kind: 'call_cut' });
    }
  }, [secs]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = (): void => {
    if (!valid || !fromNum) return;
    if (balance < rate.callUsd) return setBalanceAlert({ numberId: fromNum.id, kind: 'call_blocked' });
    setSecs(0);
    timer.current = window.setInterval(() => setSecs((x) => (x === null ? null : x + 1)), 1000);
  };

  return (
    <Modal open onClose={() => (secs === null ? onClose() : undefined)} title={mode === 'call' ? 'اتصال' : 'رسالة SMS'} size="md">
      <div className="space-y-4">
        <div className="inline-flex p-1 rounded-full bg-bg-light dark:bg-bg-dark border border-border-light dark:border-border-dark">
          {([['call', 'مكالمة', Phone], ['sms', 'رسالة SMS', MessageSquare]] as const).map(([k, l, Icon]) => (
            <button
              key={k}
              type="button"
              disabled={secs !== null || (k === 'sms' && !fromNum?.caps.includes('sms'))}
              onClick={() => setMode(k)}
              className={cn('px-4 h-9 rounded-full text-small font-semibold inline-flex items-center gap-1.5', mode === k ? 'bg-primary text-white' : 'text-muted-light dark:text-muted-dark')}
              style={mode === k ? { color: '#fff' } : undefined}
            >
              <Icon className="h-4 w-4" /> {l}
            </button>
          ))}
        </div>
        {fromNum && (
          <div className="rounded-xl border border-border-light dark:border-border-dark px-3 py-2.5 flex items-center justify-between gap-3 text-small">
            <span className="inline-flex items-center gap-2"><Flag code={fromNum.country} /> من <b><Ltr>{fromNum.e164}</Ltr></b></span>
            <span className="text-muted-light dark:text-muted-dark">رصيد الرقم <b className="tabular-nums text-text-light dark:text-text-dark">{moneyExact(fromNum.balance)}</b></span>
          </div>
        )}
        <Input label="إلى" value={to} dir="ltr" disabled={secs !== null} placeholder="+9689xxxxxxx" onChange={(e) => setTo(e.target.value)} />
        {valid ? (
          <div className="rounded-xl bg-primary/5 border border-primary/20 p-3 text-small flex items-center justify-between gap-3 flex-wrap">
            <span className="inline-flex items-center gap-2">
              <Flag code={dest?.code} />
              {dest ? dest.nameAr : 'دولة أخرى'} · {!international ? 'داخل الدولة' : mode === 'call' ? 'مكالمة دولية' : 'رسالة دولية'}
            </span>
            <span className="font-bold text-primary">
              {mode === 'call' ? `تكلفة الدقيقة ${rateMoney(rate.callUsd)}${fromNum?.record ? ` + تسجيل ${rateMoney(RECORDING.perMinUsd)}` : ''}` : `تكلفة الرسالة ${rateMoney(rate.smsUsd)}`}
            </span>
          </div>
        ) : (
          <p className="text-[12px] text-muted-light dark:text-muted-dark -mt-2">اكتب الرقم بالصيغة الدولية وتظهر لك تكلفة {mode === 'call' ? 'الدقيقة' : 'الرسالة'} لهذه المكالمة.</p>
        )}

        {mode === 'call' ? (
          secs === null ? (
            <Button className="text-white w-full" disabled={!valid || !fromNum} onClick={start}><PhoneCall className="h-4 w-4" /> اتصال</Button>
          ) : (
            <div className="rounded-xl border border-success/30 bg-success/5 p-4 text-center space-y-2">
              <p className="text-small text-success font-semibold inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-success animate-pulse" /> المكالمة جارية</p>
              <p className="text-[32px] font-extrabold tabular-nums">{dur(secs)}</p>
              <p className="text-small text-muted-light dark:text-muted-dark">التكلفة حتى الآن ≈ {rateMoney(live)} (تُحسب بالدقيقة)</p>
              <Button variant="danger" className="w-full" onClick={end}><PhoneOff className="h-4 w-4" /> إنهاء المكالمة</Button>
            </div>
          )
        ) : (
          <>
            <Textarea label="نص الرسالة" value={text} rows={4} onChange={(e) => setText(e.target.value)} />
            <p className="text-[12px] text-muted-light dark:text-muted-dark -mt-2">
              {text.length} حرف · {parts} {parts === 1 ? 'جزء' : 'أجزاء'}{valid ? ` · التكلفة ${rateMoney(parts * rate.smsUsd)}` : ''}
            </p>
            <Button
              className="text-white w-full"
              disabled={!valid || !text.trim() || !fromNum}
              onClick={() => {
                if (!fromNum) return;
                const err = sendSms(fromNum.id, toClean, text);
                if (err === 'رصيد الرقم غير كافٍ') return setBalanceAlert({ numberId: fromNum.id, kind: 'call_blocked' });
                if (err) return showToast(err, 'error');
                showToast('تم إرسال الرسالة', 'success');
                setText('');
              }}
            >
              <MessageSquare className="h-4 w-4" /> إرسال
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}

/* ── مركز الاتصال ───────────────────────────────────────────────────── */
type PhoneTab = 'keypad' | 'log';
type CallFilter = 'all' | 'out' | 'in' | 'missed' | 'cancelled';
const CALL_FILTERS: [CallFilter, string][] = [['all', 'الكل'], ['out', 'صادرة'], ['in', 'واردة'], ['missed', 'لم يُرد عليها'], ['cancelled', 'ملغاة']];
const PAD = [['1', ''], ['2', 'ABC'], ['3', 'DEF'], ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'], ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ'], ['*', ''], ['0', '+'], ['#', '']] as const;
/** Demo: the other side picks up after this long; hanging up before then is a cancelled call. */
const RING_MS = 3500;

/**
 * «اتصال» on a number: a keypad to dial from it, and its call history (outgoing, incoming, not
 * answered, cancelled). The number's own balance pays.
 */
function PhonePanel({ numberId, initialTo, tab, onTab }: { numberId: string; initialTo?: string; tab: PhoneTab; onTab: (t: PhoneTab) => void }): JSX.Element {
  const fromNum = useNumbersStore((s) => s.numbers.find((n) => n.id === numberId));
  const allLogs = useNumbersStore((s) => s.logs);
  const logCall = useNumbersStore((s) => s.logCall);
  const logUnconnected = useNumbersStore((s) => s.logUnconnected);
  const setBalanceAlert = useNumbersStore((s) => s.setBalanceAlert);
  const nameOf = useContactName();
  const showToast = useUIStore((s) => s.showToast);
  const setTab = onTab;
  const setBusy = useSoftphoneStore((s) => s.setBusy);
  const [filter, setFilter] = useState<CallFilter>('all');
  const [to, setTo] = useState(initialTo ?? '');
  useEffect(() => { if (initialTo) setTo(initialTo); }, [initialTo]);
  const [phase, setPhase] = useState<'idle' | 'ringing' | 'live'>('idle');
  const [secs, setSecs] = useState(0);
  const timer = useRef<number>();
  const ring = useRef<number>();
  const balance = fromNum?.balance ?? 0;
  const toClean = to.replace(/[^\d+]/g, '');
  const valid = /^\+\d{8,15}$/.test(toClean);
  const dest = valid ? destOf(toClean) : null;
  const rate = rateTo(toClean);
  const perMin = rate.callUsd + (fromNum?.record ? RECORDING.perMinUsd : 0);
  const live = phase === 'live' ? Math.max(1, Math.ceil(secs / 60)) * perMin : 0;
  const calls = useMemo(() => allLogs.filter((l) => l.numberId === numberId && l.kind.startsWith('call')), [allLogs, numberId]);
  const list = calls.filter((l) =>
    filter === 'all' ? true
      : filter === 'missed' ? l.status === 'missed'
        : filter === 'cancelled' ? l.status === 'cancelled'
          : l.kind === (filter === 'out' ? 'call_out' : 'call_in') && l.status === 'completed');
  const stop = (): void => { window.clearInterval(timer.current); window.clearTimeout(ring.current); };
  useEffect(() => stop, []);

  const end = (): void => {
    stop();
    if (!fromNum) return;
    if (phase === 'ringing') {
      logUnconnected(fromNum.id, toClean, 'cancelled');
      showToast('أُلغيت المكالمة قبل الرد — بدون تكلفة', 'info');
    } else if (phase === 'live') {
      const err = logCall(fromNum.id, toClean, Math.max(1, secs));
      showToast(err ?? `انتهت المكالمة — ${dur(secs)}`, err ? 'error' : 'success');
    }
    setPhase('idle');
    setSecs(0);
  };
  // Stop the call when the balance can't cover the next minute.
  useEffect(() => {
    if (phase === 'live' && secs > 0 && secs % 60 === 0 && balance - live < perMin) {
      end();
      if (fromNum) setBalanceAlert({ numberId: fromNum.id, kind: 'call_cut' });
    }
  }, [secs]); // eslint-disable-line react-hooks/exhaustive-deps

  const call = (): void => {
    if (!valid || !fromNum) return;
    if (!isLive(fromNum)) return showToast('الرقم غير مفعّل', 'error');
    if (balance < rate.callUsd) return setBalanceAlert({ numberId: fromNum.id, kind: 'call_blocked' });
    setPhase('ringing');
    setSecs(0);
    ring.current = window.setTimeout(() => {
      setPhase('live');
      timer.current = window.setInterval(() => setSecs((x) => x + 1), 1000);
    }, RING_MS);
  };
  const press = (k: string): void => { if (phase === 'idle') setTo((x) => (k === '0' && x === '' ? '+' : x + k)); };
  const busy = phase !== 'idle';
  useEffect(() => { setBusy(busy); return () => setBusy(false); }, [busy, setBusy]);

  return (
      <div className="space-y-4">

        {tab === 'keypad' ? (
          <div className="space-y-3">
            {!busy && <CustomerSearch onPick={(e164) => setTo(e164)} />}
            <div className="text-center">
              <input
                value={to}
                dir="ltr"
                aria-label="الرقم"
                placeholder="+9689xxxxxxx"
                disabled={busy}
                onChange={(e) => setTo(e.target.value)}
                className="w-full bg-transparent text-center text-[26px] font-bold tabular-nums tracking-wide outline-none placeholder:text-muted-light/50"
              />
              {valid && nameOf(toClean) && <p className="text-small font-bold -mt-1">{nameOf(toClean)}</p>}
              <p className={cn('text-[12px] h-5', valid ? 'text-primary font-semibold' : 'text-muted-light dark:text-muted-dark')}>
                {busy
                  ? phase === 'ringing' ? 'جارٍ الاتصال…' : `المكالمة جارية · ${dur(secs)} · ≈ ${rateMoney(live)}`
                  : valid ? <span className="inline-flex items-center gap-1.5"><Flag code={dest?.code} /> {dest ? dest.nameAr : 'دولة أخرى'} · {rateMoney(perMin)} للدقيقة</span> : 'اكتب الرقم بالصيغة الدولية'}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2.5 px-4" dir="ltr">
              {PAD.map(([k, sub]) => (
                <button
                  key={k}
                  type="button"
                  disabled={busy}
                  onClick={() => press(k)}
                  className="h-14 rounded-2xl bg-bg-light dark:bg-bg-dark hover:bg-border-light dark:hover:bg-border-dark disabled:opacity-40 flex flex-col items-center justify-center"
                >
                  <span className="text-[22px] font-semibold leading-none" dir="ltr">{k}</span>
                  {sub && <span className="text-[9px] tracking-widest text-muted-light dark:text-muted-dark mt-0.5" dir="ltr">{sub}</span>}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 items-center px-4" dir="ltr">
              <span />
              {busy ? (
                <button type="button" onClick={end} aria-label="إنهاء المكالمة" className="mx-auto h-14 w-14 rounded-full bg-danger text-white flex items-center justify-center shadow-lg hover:opacity-90">
                  <PhoneOff className="h-6 w-6" />
                </button>
              ) : (
                <button type="button" onClick={call} disabled={!valid} aria-label="اتصال" className="mx-auto h-14 w-14 rounded-full bg-success text-white flex items-center justify-center shadow-lg hover:opacity-90 disabled:opacity-40">
                  <Phone className="h-6 w-6" />
                </button>
              )}
              <button type="button" disabled={busy || !to} onClick={() => setTo((x) => x.slice(0, -1))} aria-label="حذف رقم" className="mx-auto h-10 w-10 rounded-full text-muted-light dark:text-muted-dark hover:bg-bg-light dark:hover:bg-bg-dark disabled:opacity-30 flex items-center justify-center">
                <Delete className="h-5 w-5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {CALL_FILTERS.map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilter(k)}
                  className={cn('rounded-full border px-3 py-1 text-[12px] font-semibold', filter === k ? 'border-primary bg-primary/10 text-primary' : 'border-border-light dark:border-border-dark text-muted-light dark:text-muted-dark')}
                >
                  {l}
                </button>
              ))}
            </div>
            {list.length === 0 ? (
              <p className="text-small text-muted-light dark:text-muted-dark py-8 text-center">لا توجد مكالمات هنا.</p>
            ) : (
              <div className="max-h-80 overflow-y-auto rounded-xl border border-border-light dark:border-border-dark divide-y divide-border-light dark:divide-border-dark">
                {list.map((l) => {
                  const bad = l.status === 'missed';
                  const Icon = l.status === 'missed' ? PhoneMissed : l.status === 'cancelled' ? PhoneOff : l.kind === 'call_out' ? ArrowUpRight : ArrowDownLeft;
                  return (
                    <div key={l.id} className="flex items-center gap-3 px-3 py-2.5">
                      <Icon className={cn('h-4 w-4 flex-shrink-0', bad ? 'text-danger' : l.status === 'cancelled' ? 'text-muted-light' : l.kind === 'call_out' ? 'text-primary' : 'text-success')} />
                      <div className="min-w-0 flex-1">
                        <p className="text-small font-semibold">{nameOf(l.peer) ? <>{nameOf(l.peer)} <span className="font-normal text-muted-light dark:text-muted-dark"><Ltr>{l.peer}</Ltr></span></> : <Ltr>{l.peer}</Ltr>}</p>
                        <p className={cn('text-[11.5px]', bad ? 'text-danger' : 'text-muted-light dark:text-muted-dark')}>
                          {l.ai ? 'رد المساعد الصوتي' : callStatusLabel(l) ?? LOG_KIND[l.kind].label}{l.durationSec ? ` · ${dur(l.durationSec)}` : ''} · {when(l.at)}
                        </p>
                      </div>
                      {!l.test && (
                        <button
                          type="button"
                          aria-label={`اتصال بـ ${l.peer}`}
                          disabled={busy}
                          onClick={() => { setTo(l.peer); setTab('keypad'); }}
                          className="h-8 w-8 rounded-full bg-success/10 text-success hover:bg-success/20 disabled:opacity-40 flex items-center justify-center"
                        >
                          <Phone className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
  );
}

/* ── شحن الرصيد ─────────────────────────────────────────────────────── */
/** Top up one number's balance. */
function TopUpModal({ numberId, open, onClose }: { numberId: string; open: boolean; onClose: () => void }): JSX.Element {
  const topUp = useNumbersStore((s) => s.topUp);
  const num = useNumbersStore((s) => s.numbers.find((n) => n.id === numberId));
  const showToast = useUIStore((s) => s.showToast);
  const card = usePaymentMethodsStore((s) => s.cards.find((c) => c.isDefault) ?? s.cards[0] ?? null);
  const c = clientCurrency();
  const [pick, setPick] = useState<number | 'custom' | null>(null);
  const [custom, setCustom] = useState('');
  useEffect(() => {
    if (open) {
      setPick(null);
      setCustom('');
    }
  }, [open]);
  // The exact amount that is charged and added (1.925, not 1.93).
  const min = Math.round(exactLocal(NUMBERS_TOPUP.minUsd, c) * 1000) / 1000;
  const max = Math.round(exactLocal(NUMBERS_TOPUP.maxUsd, c) * 1000) / 1000;
  const n = Number(custom);
  const customErr = pick === 'custom' && custom !== '' && (!Number.isFinite(n) || n < min || n > max);
  const usd = pick === 'custom' ? (Number.isFinite(n) && n >= min && n <= max ? n / c.rate : null) : pick;

  const payFlow = usePay();
  const pay = (): void => {
    if (usd === null) return showToast(`يجب أن يكون المبلغ بين ${formatMoney(min, c.code)} و ${formatMoney(max, c.code)}`, 'error');
    const amount = Math.round(usd * 10000) / 10000;
    onClose();
    payFlow({ kind: 'topup', usd: amount, numberId, e164: num?.e164 ?? '' }, () => topUp(numberId, amount, `شحن رصيد — ${card ? cardLabel(card) : 'بطاقة'}`), 'تم شحن رصيد الرقم');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`شحن رصيد الرقم ${ltr(num?.e164 ?? '')}`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>إلغاء</Button>
          <Button className="text-white" disabled={usd === null} onClick={pay}>ادفع {usd !== null ? moneyExact(usd) : ''}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {NUMBERS_TOPUP.packs.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={pick === p}
              onClick={() => setPick(p)}
              className={cn('rounded-card border-2 px-3 py-4 text-center transition-all hover:-translate-y-0.5', pick === p ? 'border-primary bg-primary/5' : 'border-border-light dark:border-border-dark hover:border-primary/40')}
            >
              <span className="block text-h3 font-extrabold tabular-nums">{moneyExact(p)}</span>
              <span className="block text-[11.5px] font-medium text-muted-light dark:text-muted-dark mt-0.5">{minutesText(p, num?.e164 ?? '')}</span>
            </button>
          ))}
        </div>
        <MinutesHint e164={num?.e164 ?? ''} />
        <div className={cn('rounded-card border-2', pick === 'custom' ? 'border-primary bg-primary/5' : 'border-dashed border-border-light dark:border-border-dark')}>
          <button type="button" onClick={() => setPick('custom')} className="w-full flex items-center gap-3 px-4 py-3 text-start">
            <Pencil className="h-4 w-4 text-primary" />
            <span>
              <span className="block text-body font-bold">مبلغ آخر</span>
              <span className="block text-small text-muted-light dark:text-muted-dark">من {formatMoney(min, c.code)} إلى {formatMoney(max, c.code)}</span>
            </span>
          </button>
          {pick === 'custom' && (
            <div className="px-4 pb-4">
              <Input autoFocus dir="ltr" inputMode="decimal" aria-label="المبلغ" value={custom} placeholder={`${min} – ${max}`} onChange={(e) => setCustom(e.target.value.replace(/[^\d.]/g, ''))} />
              {customErr && <p className="text-[12px] text-danger mt-1">يجب أن يكون المبلغ بين {formatMoney(min, c.code)} و {formatMoney(max, c.code)}</p>}
            </div>
          )}
        </div>
        <p className="text-[12px] text-muted-light dark:text-muted-dark">الرصيد لهذا الرقم فقط: مكالماته ورسائله وتسجيلاته ودقائق المساعد الصوتي عليه. يُدفع من بطاقتك المحفوظة، أو عبر Paymob إن لم توجد بطاقة.</p>
      </div>
    </Modal>
  );
}

/** «الشحن التلقائي»: on or off, and how much, saved without topping up. Enabled on an empty balance it charges once right away. */
function AutoTopUpModal({ n, open, onClose }: { n: OwnedNumber; open: boolean; onClose: () => void }): JSX.Element {
  const setAuto = useNumbersStore((s) => s.setAutoRecharge);
  const topUp = useNumbersStore((s) => s.topUp);
  const showToast = useUIStore((s) => s.showToast);
  const card = usePaymentMethodsStore((s) => s.cards.find((c) => c.isDefault) ?? s.cards[0] ?? null);
  const cardOk = !!card && cardChargeOk(card.expiry);
  const [on, setOn] = useState(true);
  const [amount, setAmount] = useState(n.autoRecharge.amountUsd);
  useEffect(() => {
    if (!open) return;
    // Opened to switch it on, or to change it while it is on.
    setOn(true);
    setAmount(n.autoRecharge.amountUsd);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const chargeNow = on && isLive(n) && n.balance < minMinuteUsd(n);
  const save = (): void => {
    setAuto(n.id, { on, amountUsd: amount });
    if (chargeNow && card) topUp(n.id, amount, `شحن تلقائي — ${cardLabel(card)}`);
    showToast(!on ? 'تم إيقاف الشحن التلقائي' : chargeNow ? `تم تفعيل الشحن التلقائي وشحن ${moneyExact(amount)}` : 'تم حفظ الشحن التلقائي', 'success');
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="الشحن التلقائي"
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>إلغاء</Button>
          <Button className="text-white" disabled={on && !cardOk} onClick={save}>{chargeNow ? `فعّل وادفع ${moneyExact(amount)} الآن` : 'حفظ'}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-body font-semibold">اشحن رصيد الرقم تلقائيًا</p>
            <p className="text-[12px] text-muted-light dark:text-muted-dark mt-0.5">عند نفاد الرصيد، لتستمر المكالمات دون توقف.</p>
          </div>
          <Switch label="الشحن التلقائي" checked={on} onChange={setOn} />
        </div>
        {on && (
          <div>
            <p className="text-small font-semibold mb-2">المبلغ في كل مرة</p>
            <div role="radiogroup" aria-label="المبلغ في كل مرة" className="grid grid-cols-2 gap-2">
              {NUMBERS_TOPUP.packs.map((p) => (
                <button key={p} type="button" role="radio" aria-checked={amount === p} onClick={() => setAmount(p)} className={cn('min-h-[3.25rem] rounded-xl border-2 font-bold tabular-nums transition-colors', amount === p ? 'border-primary bg-primary/5 text-primary' : 'border-border-light dark:border-border-dark hover:border-primary/40')}>
                  {moneyExact(p)}
                  <span className="block text-[11.5px] font-medium text-muted-light dark:text-muted-dark mt-0.5">{minutesText(p, n.e164)}</span>
                </button>
              ))}
            </div>
            <p className={cn('text-[12px] mt-3', cardOk ? 'text-muted-light dark:text-muted-dark' : 'font-semibold text-danger')}>
              {cardOk && card ? <>يُخصم من بطاقتك <bdi dir="ltr">{cardLabel(card)}</bdi>.</> : 'لا توجد بطاقة صالحة. أضف بطاقة من الإعدادات ثم فعّل الشحن التلقائي.'}
            </p>
            {chargeNow && cardOk && <p className="text-[12px] font-semibold text-warning mt-1">نفد رصيد الرقم، لذلك يُشحن {moneyExact(amount)} فور التفعيل.</p>}
          </div>
        )}
      </div>
    </Modal>
  );
}

/* ── السجل وحركات الرصيد ────────────────────────────────────────────── */
const LOG_KIND = {
  call_out: { label: 'مكالمة صادرة', Icon: ArrowUpRight, tone: 'text-primary' },
  call_in: { label: 'مكالمة واردة', Icon: ArrowDownLeft, tone: 'text-success' },
  sms_out: { label: 'SMS صادرة', Icon: MessageSquare, tone: 'text-primary' },
  sms_in: { label: 'SMS واردة', Icon: MessageSquare, tone: 'text-success' },
} as const;

/** «لم يُرد» / «ملغاة» wording for a call that didn't connect; null for a normal one. */
function callStatusLabel(l: CommLog): string | null {
  if (l.status === 'cancelled') return 'مكالمة ملغاة';
  if (l.status === 'missed') return l.kind === 'call_out' ? 'صادرة — لم يُرد' : 'مكالمة فائتة';
  return null;
}

const mmss = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

/** Play / download a recorded call. Kept {RECORDING.retentionDays} days, then gone. */
function RecordingCell({ log, canDownload }: { log: CommLog; canDownload: boolean }): JSX.Element {
  const audio = useRef<HTMLAudioElement | null>(null);
  const url = useRef<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  useEffect(
    () => () => {
      audio.current?.pause();
      if (url.current) URL.revokeObjectURL(url.current);
    },
    [],
  );
  if ((!log.recording && !log.voicemail) || !log.durationSec) return <span className="text-muted-light dark:text-muted-dark">—</span>;
  if (Date.now() - new Date(log.at).getTime() > RECORDING.retentionDays * 86_400_000) {
    return <span className="text-[12px] text-muted-light dark:text-muted-dark">انتهت مدة الحفظ</span>;
  }
  const total = log.durationSec;
  const src = (): string => {
    if (!url.current) url.current = URL.createObjectURL(demoRecordingWav(total, log.id.length + total));
    return url.current;
  };
  const toggle = (): void => {
    if (!audio.current) {
      const a = new Audio(src());
      a.ontimeupdate = () => setPos(a.currentTime);
      a.onended = () => { setPlaying(false); setPos(0); };
      audio.current = a;
    }
    if (playing) audio.current.pause();
    else void audio.current.play();
    setPlaying(!playing);
  };
  const download = (): void => {
    const a = document.createElement('a');
    a.href = src();
    a.download = `${log.voicemail ? 'voicemail' : 'call'}-${log.peer.replace('+', '')}-${log.at.slice(0, 10)}.wav`;
    a.click();
  };
  return (
    <span className="inline-flex items-center gap-2">
      <IconAction label={playing ? 'إيقاف مؤقت' : 'تشغيل التسجيل'} onClick={toggle}>
        {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
      </IconAction>
      <span className="w-20">
        <span className="block h-1 rounded-full bg-border-light dark:bg-border-dark overflow-hidden" dir="ltr">
          <span className="block h-full bg-primary" style={{ width: `${(pos / total) * 100}%` }} />
        </span>
        <span className="block text-[11px] text-muted-light dark:text-muted-dark tabular-nums mt-1" dir="ltr">{mmss(pos)} / {mmss(total)}</span>
      </span>
      {canDownload && (
        <IconAction label="تنزيل التسجيل" onClick={download}><Download className="h-4 w-4" /></IconAction>
      )}
    </span>
  );
}

type LogFilter = 'all' | 'call' | 'missed' | 'ai' | 'sms' | 'voicemail';
const LOG_FILTERS: [LogFilter, string][] = [['all', 'الكل'], ['call', 'المكالمات'], ['missed', 'المكالمات الفائتة'], ['ai', 'المساعد الصوتي'], ['voicemail', 'البريد الصوتي'], ['sms', 'الرسائل']];
/** A customer called and nobody answered (not a call of ours that went unanswered). */
const isMissedIn = (l: CommLog): boolean => l.kind === 'call_in' && l.status === 'missed';
const dayStart = (d: Date, add = 0): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + add);

/** The texts between a number and one phone, with the reply box under them. */
function SmsThread({ numberId, peer, canUse, onClose }: { numberId: string; peer: string; canUse: boolean; onClose: () => void }): JSX.Element {
  const all = useNumbersStore((s) => s.logs);
  const own = useNumbersStore((s) => s.numbers.find((n) => n.id === numberId));
  const sendSms = useNumbersStore((s) => s.sendSms);
  const setBalanceAlert = useNumbersStore((s) => s.setBalanceAlert);
  const showToast = useUIStore((s) => s.showToast);
  const [text, setText] = useState('');
  const nameOf = useContactName();
  const end = useRef<HTMLDivElement>(null);
  const list = useMemo(
    () => all.filter((l) => l.numberId === numberId && l.peer === peer && l.kind.startsWith('sms')).sort((a, b) => a.at.localeCompare(b.at)),
    [all, numberId, peer],
  );
  // Braces matter: newer browsers return a promise from scrollIntoView, which React would take for a cleanup.
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [list.length]);
  const canSend = canUse && (!!own && isLive(own)) && own.caps.includes('sms');
  const parts = smsParts(text);
  const send = (): void => {
    const err = sendSms(numberId, peer, text);
    if (err === 'رصيد الرقم غير كافٍ') return setBalanceAlert({ numberId, kind: 'call_blocked' });
    if (err) return showToast(err, 'error');
    setText('');
  };
  return (
    <Modal open onClose={onClose} title="محادثة SMS" size="md">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap text-small">
          <span className="inline-flex items-center gap-2 font-bold"><Flag code={destOf(peer)?.code} />{nameOf(peer)} <Ltr>{peer}</Ltr></span>
          <span className="text-muted-light dark:text-muted-dark">رصيد الرقم <b className="tabular-nums text-text-light dark:text-text-dark">{moneyExact(own?.balance ?? 0)}</b></span>
        </div>
        <div className="max-h-72 overflow-y-auto space-y-2.5 rounded-xl bg-bg-light dark:bg-bg-dark p-3">
          {list.length === 0 && <p className="text-small text-muted-light dark:text-muted-dark py-6 text-center">لا توجد رسائل مع هذا الرقم بعد.</p>}
          {list.map((l) => {
            const out = l.kind === 'sms_out';
            return (
              <div key={l.id} className={cn('flex', out ? 'justify-start' : 'justify-end')}>
                <div className={cn('max-w-[85%] rounded-2xl px-3.5 py-2', out ? 'bg-primary/10' : 'bg-white dark:bg-surface-dark border border-border-light dark:border-border-dark')}>
                  <p dir="auto" className="text-small leading-relaxed whitespace-pre-wrap break-words">{l.text ?? 'نص هذه الرسالة غير محفوظ.'}</p>
                  <p className="text-[11px] text-muted-light dark:text-muted-dark mt-1">{out ? 'صادرة' : 'واردة'} · {when(l.at)}{l.costUsd ? ` · ${rateMoney(l.costUsd)}` : ''}</p>
                </div>
              </div>
            );
          })}
          <div ref={end} />
        </div>
        {canSend ? (
          <div>
            <Textarea aria-label="نص الرسالة" placeholder="اكتب ردك…" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
            <div className="flex items-center justify-between gap-3 mt-2">
              <span className="text-[12px] text-muted-light dark:text-muted-dark">{text.trim() ? `${parts} ${parts === 1 ? 'جزء' : 'أجزاء'} · التكلفة ${rateMoney(parts * rateTo(peer).smsUsd)}` : `تكلفة الرسالة ${rateMoney(rateTo(peer).smsUsd)}`}</span>
              <Button className="text-white" disabled={!text.trim()} onClick={send}><Send className="h-4 w-4 rtl:-scale-x-100" /> إرسال</Button>
            </div>
          </div>
        ) : (
          <p className="text-[12px] text-muted-light dark:text-muted-dark">{!canUse ? 'ليس لديك صلاحية لإرسال الرسائل.' : !(own && isLive(own)) ? 'الرقم غير مفعّل، فلا يمكن الرد الآن.' : 'هذا الرقم لا يدعم الرسائل.'}</p>
        )}
      </div>
    </Modal>
  );
}

/** One number's calls, texts and voicemails: a list, not a table, so nothing is cut off on a narrow screen. */
function Logs({ numberId, kind, onKind, canUse, canManage, onCall }: { numberId: string; kind: LogFilter; onKind: (k: LogFilter) => void; canUse: boolean; canManage: boolean; onCall: (to: string) => void }): JSX.Element {
  const allLogs = useNumbersStore((s) => s.logs);
  const own = useNumbersStore((s) => s.numbers.find((n) => n.id === numberId));
  const logs = useMemo(() => allLogs.filter((l) => l.numberId === numberId).sort((a, b) => b.at.localeCompare(a.at)), [allLogs, numberId]);
  const sms = !!own?.caps.includes('sms');
  const live = (!!own && isLive(own));
  const departments = useDataStore((s) => s.departments);
  const staff = useDataStore((s) => s.agents);
  const agentName = (id: string): string => staff.find((a) => a.id === id)?.name ?? '—';
  const [details, setDetails] = useState<string | null>(null);
  const [vm, setVm] = useState<CommLog | null>(null);
  const [thread, setThread] = useState<string | null>(null);
  const link = 'text-[12px] font-semibold text-primary hover:underline';
  const nameOf = useContactName();
  const showToast = useUIStore((s) => s.showToast);
  const [q, setQ] = useState('');
  const [range, setRange] = useState<{ from: Date; to: Date } | null>(null);
  const list = logs.filter((l) => {
    if (kind === 'missed' ? !isMissedIn(l) : kind === 'voicemail' ? !l.voicemail : kind === 'ai' ? !l.ai : kind !== 'all' && !l.kind.startsWith(kind)) return false;
    const at = new Date(l.at);
    if (range && (at < dayStart(range.from) || at >= dayStart(range.to, 1))) return false;
    const digits = q.replace(/\D/g, '');
    return !q.trim() || (digits !== '' && l.peer.includes(digits)) || !!nameOf(l.peer)?.includes(q.trim());
  });
  const filtered = kind !== 'all' || !!range || !!q.trim();
  const clear = (): void => { onKind('all'); setRange(null); setQ(''); };
  const exportLogs = (): void => {
    const cols = ['التاريخ', 'النوع', 'الحالة', 'الاسم', 'الرقم', 'المدة', `التكلفة (${clientCurrency().code})`, 'نص الرسالة'] as const;
    downloadCsv(`calls-${own?.e164.replace('+', '') ?? ''}.csv`, list.map((l) => {
      const cells = [when(l.at), l.voicemail ? 'بريد صوتي' : LOG_KIND[l.kind].label, callStatusLabel(l) ?? '', nameOf(l.peer) ?? '', l.peer, l.durationSec ? dur(l.durationSec) : '', exactLocal(l.costUsd).toFixed(4), l.text ?? ''];
      // A message is written by someone outside: it must not run as a formula in Excel.
      return Object.fromEntries(cols.map((c, i) => [c, /^[=@\-\t]/.test(cells[i]) || (i !== 4 && cells[i].startsWith('+')) ? `'${cells[i]}` : cells[i]]));
    }), cols.map((c) => ({ key: c, label: c })));
    showToast(`تم تصدير ${list.length} سجل`, 'success');
  };
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <div className="w-full sm:w-56"><Input aria-label="ابحث في السجل" placeholder="ابحث بالاسم أو الرقم" icon={<Search className="h-4 w-4" />} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="w-44"><Select aria-label="النوع" value={kind} onChange={(e) => onKind(e.target.value as LogFilter)}>{LOG_FILTERS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</Select></div>
        <DateRangePicker
          from={range?.from ?? dayStart(new Date(), -29)}
          to={range?.to ?? dayStart(new Date())}
          showAllPeriods
          activePreset={range ? undefined : 'allPeriods'}
          onChangeRange={(from, to, preset) => setRange(preset === 'allPeriods' ? null : { from, to })}
        />
        {filtered && <button type="button" onClick={clear} className={link}>مسح الفلاتر</button>}
        {canManage && <Button size="sm" variant="secondary" className="ms-auto" disabled={list.length === 0} onClick={exportLogs}><Download className="h-4 w-4" /> تصدير</Button>}
      </div>
      {list.length === 0 ? (
        <p className="text-small text-muted-light dark:text-muted-dark py-8 text-center">{filtered && logs.length > 0 ? 'لا توجد نتائج بهذه الفلاتر.' : 'لا يوجد سجل بعد.'}</p>
      ) : (
        <ul className="rounded-xl border border-border-light dark:border-border-dark divide-y divide-border-light dark:divide-border-dark">
          {list.map((l) => {
            const k = LOG_KIND[l.kind];
            const isSms = l.kind.startsWith('sms');
            const [Icon, label, tone] = l.ai
              ? [Bot, l.test ? 'تجربة المساعد الصوتي' : 'رد المساعد الصوتي', 'text-violet-600 dark:text-violet-400 bg-violet-500/10'] as const
              : l.voicemail
                ? [VoicemailIcon, 'بريد صوتي', 'text-amber-600 dark:text-amber-400 bg-amber-500/10'] as const
                : l.status === 'missed'
                  ? [PhoneMissed, callStatusLabel(l) ?? k.label, 'text-danger bg-danger/10'] as const
                  : l.status === 'cancelled'
                    ? [PhoneOff, callStatusLabel(l) ?? k.label, 'text-muted-light dark:text-muted-dark bg-bg-light dark:bg-bg-dark'] as const
                    : [k.Icon, k.label, k.tone === 'text-success' ? 'text-success bg-success/10' : 'text-primary bg-primary/10'] as const;
            const playable = (l.recording || l.voicemail) && l.durationSec;
            return (
              <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-3 sm:px-4 py-3 text-small">
                <div className="flex items-start gap-3 min-w-0 flex-1 basis-64">
                  <span className={cn('h-9 w-9 rounded-full flex items-center justify-center flex-shrink-0', tone)}><Icon className="h-4 w-4" /></span>
                  <div className="min-w-0">
                    <p className="flex items-center gap-x-2 gap-y-0.5 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 font-bold"><Flag code={destOf(l.peer)?.code} />{nameOf(l.peer) ? <>{nameOf(l.peer)} <span className="font-normal text-muted-light dark:text-muted-dark"><Ltr>{l.peer}</Ltr></span></> : <Ltr>{l.peer}</Ltr>}</span>
                      <span className={cn('text-[12px] font-semibold !bg-transparent', tone)}>{label}</span>
                    </p>
                    {isSms && <p dir="auto" className="mt-1 leading-relaxed line-clamp-2 break-words">{l.text ?? 'نص هذه الرسالة غير محفوظ.'}</p>}
                    {l.ivr && <p className="flex items-center gap-1 text-[12px] text-muted-light dark:text-muted-dark mt-0.5"><ListTree className="h-3 w-3 flex-shrink-0" /> {l.ivr.path}</p>}
                    {l.allBusy && <p className="text-[12px] text-warning mt-0.5">جميع الموظفين مشغولون — سمع المتصل رسالة معاودة الاتصال</p>}
                    {l.agentId && !l.allBusy && <p className="text-[12px] text-muted-light dark:text-muted-dark mt-0.5">{l.status === 'completed' ? 'رد' : 'رنّت عند'}: {agentName(l.agentId)}</p>}
                    <p className="text-[12px] text-muted-light dark:text-muted-dark mt-0.5">
                      {[when(l.at), l.durationSec ? `المدة ${dur(l.durationSec)}` : '', l.costUsd ? `${rateMoney(l.costUsd)}${l.status === 'missed' && l.ivr ? ' (دقائق القائمة الصوتية)' : ''}` : ''].filter(Boolean).join(' · ')}
                      {(l.recording || l.ai) && ` (شامل ${[l.ai && `المساعد ${rateMoney(l.ai.costUsd)}`, l.recording && `التسجيل ${rateMoney(l.recording.costUsd)}`].filter(Boolean).join(' + ')})`}
                    </p>
                    {l.ai && <button type="button" onClick={() => setDetails(l.id)} className={link}>الملخص والتفاصيل</button>}
                    {l.voicemail && !l.ai && <button type="button" onClick={() => setVm(l)} className={link}>{l.voicemail.transcript ? 'نص الرسالة' : 'التفاصيل'}</button>}
                    {isSms && <button type="button" onClick={() => setThread(l.peer)} className={link}>عرض المحادثة</button>}
                  </div>
                </div>
                {playable ? <RecordingCell log={l} canDownload={canManage} /> : null}
                {canUse && !l.test && (
                  <span className="inline-flex items-center gap-2">
                    <IconAction label={live ? 'اتصال' : 'الرقم غير مفعّل'} disabled={!live} onClick={() => onCall(l.peer)}><Phone className="h-4 w-4" /></IconAction>
                    <IconAction label={!live ? 'الرقم غير مفعّل' : sms ? 'رسالة' : 'الرقم لا يدعم الرسائل'} disabled={!live || !sms} onClick={() => setThread(l.peer)}><MessageSquare className="h-4 w-4" /></IconAction>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {thread && <SmsThread numberId={numberId} peer={thread} canUse={canUse} onClose={() => setThread(null)} />}
      <CallDetailsModal logId={details} onClose={() => setDetails(null)} canDownload={canManage} />
      <Modal open={!!vm} onClose={() => setVm(null)} title="رسالة البريد الصوتي" size="md">
        {vm?.voicemail && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap text-small">
              <span className="inline-flex items-center gap-2"><Flag code={destOf(vm.peer)?.code} />{nameOf(vm.peer)} <Ltr>{vm.peer}</Ltr></span>
              <span className="text-muted-light dark:text-muted-dark">{when(vm.at)}</span>
            </div>
            <RecordingCell log={vm} canDownload={canManage} />
            {vm.voicemail.transcript ? (
              <div className="rounded-xl bg-bg-light dark:bg-bg-dark p-3">
                <p className="text-[12px] font-semibold text-muted-light dark:text-muted-dark">النص (تحويل تلقائي)</p>
                <p className="text-small mt-1 leading-relaxed">{vm.voicemail.transcript}</p>
              </div>
            ) : (
              <p className="text-[12px] text-muted-light dark:text-muted-dark">تحويل الرسالة لنص غير مفعّل في هذه القائمة.</p>
            )}
            <p className="text-[12px] text-muted-light dark:text-muted-dark">
              وصلت إلى قسم {departments.find((d) => d.id === vm.voicemail!.departmentId)?.name ?? '—'}{vm.ivr ? ` · ${vm.ivr.path}` : ''}
            </p>
            {canUse && live && (
              <div className="flex gap-2">
                <Button size="sm" className="text-white" onClick={() => { setVm(null); onCall(vm.peer); }}><Phone className="h-4 w-4" /> معاودة الاتصال</Button>
                {sms && (
                  <Button size="sm" variant="secondary" onClick={() => { setVm(null); setThread(vm.peer); }}><MessageSquare className="h-4 w-4" /> رسالة</Button>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

const TX_LABEL = { topup: 'شحن', rental: 'الاشتراك الشهري', call: 'مكالمة', sms: 'رسالة' } as const;

/** One number's balance history: top-ups and what its calls and texts cost. */
const TX_PAGE = 10;

function TxList({ numberId }: { numberId: string }): JSX.Element {
  const all = useNumbersStore((s) => s.tx);
  const tx = useMemo(() => all.filter((t) => t.numberId === numberId).sort((a, b) => b.at.localeCompare(a.at)), [all, numberId]);
  const [page, setPage] = useState(0);
  if (tx.length === 0) return <p className="text-small text-muted-light dark:text-muted-dark py-8 text-center">لا توجد حركات على رصيد هذا الرقم بعد.</p>;
  const rows = tx.slice(page * TX_PAGE, page * TX_PAGE + TX_PAGE);
  return (
    <div className="rounded-xl border border-border-light dark:border-border-dark overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-small">
          <thead className="bg-bg-light dark:bg-bg-dark text-muted-light dark:text-muted-dark">
            <tr>
              {['المبلغ', 'النوع', 'البيان', 'الوقت'].map((h) => <th key={h} className="text-start font-medium px-3 py-2.5 whitespace-nowrap">{h}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-light dark:divide-border-dark">
            {rows.map((t) => (
              <tr key={t.id}>
                <td className={cn('px-3 py-2.5 whitespace-nowrap font-semibold tabular-nums', t.usd >= 0 ? 'text-success' : 'text-danger')}>
                  {t.usd >= 0 ? '+' : '−'}{rateMoney(Math.abs(t.usd))}
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap font-medium">{TX_LABEL[t.kind]}</td>
                <td className="px-3 py-2.5">
                  {isolatePhones(t.note)}
                  {t.split && (
                    <span className="block text-[11px] text-muted-light dark:text-muted-dark">
                      {splitText(t.split)}
                    </span>
                  )}
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap text-muted-light dark:text-muted-dark">{when(t.at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={tx.length} pageSize={TX_PAGE} onPage={setPage} />
    </div>
  );
}

/* ── المساعد الصوتي ─────────────────────────────────────────────────── */

function splitText(sp: { callUsd: number; aiUsd?: number; recordingUsd?: number }): string {
  return [
    `المكالمة ${rateMoney(sp.callUsd)}`,
    sp.aiUsd ? `المساعد الصوتي ${rateMoney(sp.aiUsd)}` : '',
    sp.recordingUsd ? `التسجيل ${rateMoney(sp.recordingUsd)}` : '',
  ].filter(Boolean).join(' + ');
}

/** Who answers a number's calls: a person (department → agent) unless the voice menu or the AI assistant is on. */
type Answerer = 'agent' | 'ai' | 'ivr';
interface AnswerState {
  mode: Answerer;
  departmentId: string;
  /** The agents calls are spread over (at least one). */
  agentIds: string[];
  menuId: string;
}

/** A new number: a person answers — the first department that has staff, and its first agent. */
function defaultAnswer(): AnswerState {
  const { departments, agents } = useDataStore.getState();
  const humans = agents.filter((a) => !a.isAi);
  const dept = departments.find((d) => humans.some((a) => a.departments.includes(d.id))) ?? departments[0];
  const agent = humans.find((a) => dept && a.departments.includes(dept.id)) ?? humans[0];
  return { mode: 'agent', departmentId: dept?.id ?? '', agentIds: agent ? [agent.id] : [], menuId: '' };
}

/** The picker's state for a number that already has a route. */
function answerFromRoute(n: OwnedNumber): AnswerState {
  const { departments, agents } = useDataStore.getState();
  const base = defaultAnswer();
  const saved = routeAgentIds(n).map((id) => agents.find((a) => a.id === id && !a.isAi)).filter((a): a is NonNullable<typeof a> => !!a);
  const first = saved[0];
  // The agents' own department when the saved one doesn't hold them (older numbers, or they moved).
  const savedDept = n.route.departmentId;
  const departmentId = (savedDept && (!first || first.departments.includes(savedDept)) ? savedDept : undefined) ?? departments.find((d) => first?.departments.includes(d.id))?.id ?? savedDept ?? base.departmentId;
  const inDept = saved.filter((a) => a.departments.includes(departmentId)).map((a) => a.id);
  const fallback = agents.find((a) => !a.isAi && a.departments.includes(departmentId))?.id;
  return {
    mode: n.route.kind === 'ai' || n.route.kind === 'ivr' ? n.route.kind : 'agent',
    departmentId,
    agentIds: inDept.length ? inDept : fallback ? [fallback] : base.agentIds,
    menuId: n.route.menuId ?? '',
  };
}

/** The route a number gets from the picker. */
function routeFor(a: AnswerState, voice: boolean): OwnedNumber['route'] {
  const who = { id: a.agentIds[0], agentIds: a.agentIds, departmentId: a.departmentId || undefined };
  if (!voice || a.mode === 'agent') return { kind: 'agent', ...who };
  return a.mode === 'ai' ? { kind: 'ai', ...who } : { kind: 'ivr', ...who, menuId: a.menuId };
}

/**
 * «من يرد على المكالمات والرسائل»: the department, then one of its agents. With voice, the voice menu or
 * the AI assistant can answer first instead (one at a time); the agent is then their backup.
 */
function AnswerSettings({ value, onChange }: { value: AnswerState; onChange: (v: AnswerState) => void; voice?: boolean }): JSX.Element {
  const departments = useDataStore((s) => s.departments);
  const allAgents = useDataStore((s) => s.agents);
  const agents = allAgents.filter((a) => !a.isAi && a.departments.includes(value.departmentId));
  const set = (patch: Partial<AnswerState>): void => onChange({ ...value, ...patch });
  const pickDept = (id: string): void => {
    const first = allAgents.find((a) => !a.isAi && a.departments.includes(id));
    set({ departmentId: id, agentIds: first ? [first.id] : [] });
  };
  const toggle = (id: string): void => {
    const on = value.agentIds.includes(id);
    if (on && value.agentIds.length === 1) return; // at least one agent
    set({ agentIds: on ? value.agentIds.filter((x) => x !== id) : [...value.agentIds, id] });
  };
  const STATUS_DOT = { online: 'bg-success', busy: 'bg-amber-500', offline: 'bg-muted-light/50' } as const;
  const STATUS_WORD = { online: 'متاح', busy: 'مشغول', offline: 'غير متصل' } as const;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Select label="القسم" value={value.departmentId} onChange={(e) => pickDept(e.target.value)}>
          {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
      </div>
      <div>
        <p className="text-small font-medium text-muted-light dark:text-muted-dark mb-1.5">الموظفون المسؤولون</p>
        {agents.length === 0 ? (
          <p className="text-[12px] text-muted-light dark:text-muted-dark">لا يوجد موظفون في هذا القسم.</p>
        ) : (
          <div className="flex flex-wrap gap-2" role="group" aria-label="الموظفون المسؤولون">
            {agents.map((a) => {
              const on = value.agentIds.includes(a.id);
              return (
                <button
                  key={a.id}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => toggle(a.id)}
                  title={on && value.agentIds.length === 1 ? 'اختر موظفًا واحدًا على الأقل' : STATUS_WORD[a.status]}
                  className={cn(
                    'h-9 ps-2 pe-3 rounded-full border inline-flex items-center gap-2 text-small transition-colors',
                    on ? 'border-primary bg-primary/10 text-primary font-semibold' : 'border-border-light dark:border-border-dark hover:border-primary/40',
                  )}
                >
                  <span className={cn('h-5 w-5 rounded-full border inline-flex items-center justify-center flex-shrink-0', on ? 'bg-primary border-primary text-white' : 'border-border-light dark:border-border-dark')}>
                    {on && <Check className="h-3 w-3" />}
                  </span>
                  {a.name}
                  <span className={cn('h-2 w-2 rounded-full', STATUS_DOT[a.status])} aria-label={STATUS_WORD[a.status]} />
                </button>
              );
            })}
          </div>
        )}
        <p className="text-[11.5px] text-muted-light dark:text-muted-dark mt-2">يستلم هؤلاء أيضًا ما يحوّله الرد الآلي أو المساعد الصوتي، والرسائل الواردة على الرقم.</p>
      </div>
    </div>
  );
}

type CallPhase = 'idle' | 'connecting' | 'listening' | 'speaking' | 'ended';
const PHASE_LABEL: Record<CallPhase, string> = {
  idle: 'جاهز للاتصال',
  connecting: 'جارٍ الاتصال…',
  listening: 'المساعد يستمع إليك',
  speaking: 'المساعد يتحدث',
  ended: 'انتهت المكالمة',
};

/**
 * A call with the AI voice assistant. Demo: plays a scripted conversation; on staging it is a live
 * voice session (microphone ↔ voice agent), and the result arrives from the provider after the call.
 */
function AiCallPanel({
  numberId,
  billTo,
  caller,
  name,
  autoStart,
  onLogged,
  settings,
}: {
  /** The assistant's settings for this call (the number's own); defaults when unset. */
  settings?: VoiceAgentSettings;
  numberId: string | null;
  /** A browser test (no number): the number whose balance pays the assistant minutes. */
  billTo?: string;
  caller: string;
  name: string;
  autoStart?: boolean;
  onLogged?: (logId: string) => void;
}): JSX.Element {
  const logAiCall = useNumbersStore((s) => s.logAiCall);
  const defaults = useNumbersStore((s) => s.voiceAgent);
  const owner = useNumbersStore((s) => s.numbers.find((n) => n.id === (numberId ?? billTo)));
  const va = settings ?? owner?.voiceAgent ?? defaults;
  const greeting = va.greeting;
  const [phase, setPhase] = useState<CallPhase>('idle');
  const [shown, setShown] = useState(0);
  const [secs, setSecs] = useState(0);
  const [logId, setLogId] = useState<string | null>(null);
  const [scenario] = useState(() => Math.floor(Math.random() * VOICE_SCENARIOS.length));
  const timers = useRef<number[]>([]);
  const tick = useRef<number>();
  const lines = useMemo(() => {
    const l = VOICE_SCENARIOS[scenario].lines;
    return [{ who: 'agent' as const, text: greeting }, ...l.slice(1)];
  }, [scenario, greeting]);
  const clear = (): void => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    window.clearInterval(tick.current);
    stopSpeaking();
  };
  useEffect(() => clear, []);
  const finish = (elapsed: number): void => {
    clear();
    setPhase('ended');
    const id = logAiCall(numberId, caller, name, Math.max(20, elapsed * 9), scenario, billTo);
    setLogId(id);
    onLogged?.(id);
  };
  const start = (): void => {
    setPhase('connecting');
    setShown(0);
    setSecs(0);
    setLogId(null);
    let t = 1200;
    timers.current.push(window.setTimeout(() => {
      tick.current = window.setInterval(() => setSecs((x) => x + 1), 1000);
    }, t));
    lines.forEach((ln, i) => {
      timers.current.push(window.setTimeout(() => {
        setShown(i + 1);
        setPhase(ln.who === 'agent' ? 'speaking' : 'listening');
        if (ln.who === 'agent') speak(ln.text, va.voice);
      }, t));
      // Roughly the time it takes to say the line, so the voice and the transcript keep pace.
      t += 1200 + ln.text.length * (ln.who === 'agent' ? 75 : 45);
    });
    timers.current.push(window.setTimeout(() => setSecs((x) => { finish(x); return x; }), t + 600));
  };
  useEffect(() => {
    if (autoStart) start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const live = phase === 'connecting' || phase === 'listening' || phase === 'speaking';
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <span className={cn('inline-flex items-center gap-2 text-small font-semibold px-3 py-1 rounded-full', live ? 'bg-success/10 text-success' : 'bg-bg-light dark:bg-bg-dark text-muted-light dark:text-muted-dark')}>
          <span className={cn('h-2 w-2 rounded-full', live ? 'bg-success animate-pulse' : 'bg-muted-light')} />
          {PHASE_LABEL[phase]}
        </span>
        <span className="text-small tabular-nums text-muted-light dark:text-muted-dark" dir="ltr">{dur(secs)}</span>
      </div>
      <div className="rounded-xl border border-border-light dark:border-border-dark bg-bg-light/50 dark:bg-bg-dark/50 p-3 h-64 overflow-y-auto space-y-2">
        {shown === 0 ? (
          <p className="text-small text-muted-light dark:text-muted-dark text-center pt-24">سيظهر نص المكالمة هنا أثناء الحديث.</p>
        ) : (
          lines.slice(0, shown).map((ln, i) => (
            <div key={i} className={cn('max-w-[85%] rounded-xl px-3 py-2 text-small', ln.who === 'agent' ? 'bg-violet-500/10 me-auto' : 'bg-white dark:bg-surface-dark border border-border-light dark:border-border-dark ms-auto')}>
              <span className="block text-[11px] font-semibold text-muted-light dark:text-muted-dark mb-0.5">{ln.who === 'agent' ? 'المساعد الصوتي (AI)' : name || 'المتصل'}</span>
              {ln.text}
            </div>
          ))
        )}
      </div>
      {phase === 'idle' && (
        <Button className="text-white w-full" onClick={start}><Phone className="h-4 w-4" /> بدء المكالمة</Button>
      )}
      {live && (
        <Button variant="danger" className="w-full" onClick={() => finish(secs)}><PhoneOff className="h-4 w-4" /> إنهاء المكالمة</Button>
      )}
      {phase === 'ended' && logId && <CallResult logId={logId} />}
      {phase === 'ended' && (
        <Button variant="secondary" className="w-full" onClick={start}>مكالمة جديدة</Button>
      )}
    </div>
  );
}

/** The summary and fields the assistant collected, with «فتح في المحادثات». */
function CallResult({ logId, canDownload = true }: { logId: string; canDownload?: boolean }): JSX.Element | null {
  const log = useNumbersStore((s) => s.logs.find((l) => l.id === logId));
  const link = useNumbersStore((s) => s.linkConversation);
  const channels = useDataStore((s) => s.channels);
  const addIncoming = useDataStore((s) => s.addIncomingConversation);
  const setSelectedId = useInboxStore((s) => s.setSelectedId);
  const navigate = useNavigate();
  if (!log?.ai) return null;
  const ai = log.ai;
  const open = (): void => {
    let id = ai.conversationId;
    if (!id) {
      const ch = channels.find((c) => c.type === 'whatsapp') ?? channels[0];
      if (!ch) return;
      const lines = [
        '📞 مكالمة صوتية (AI)',
        `الملخص: ${ai.summary}`,
        ...Object.entries(ai.fields).map(([k, v]) => `${VOICE_FIELD_LABEL[k as VoiceField]}: ${k === 'urgency' ? URGENCY_LABEL[v as keyof typeof URGENCY_LABEL] : v}`),
      ];
      id = addIncoming({ channelId: ch.id, phone: log.peer, name: ai.fields.caller_name && ai.fields.caller_name !== '—' ? ai.fields.caller_name : undefined, initialMessage: lines.join('\n') });
      link(log.id, id);
    }
    setSelectedId(id);
    navigate('/inbox');
  };
  return (
    <div className="rounded-xl border border-violet-500/30 bg-violet-500/5 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="font-bold inline-flex items-center gap-1.5"><Bot className="h-4 w-4 text-violet-600" /> نتيجة المكالمة</p>
        {ai.fields.urgency && (
          <span className={cn('text-[11.5px] font-semibold px-2 py-0.5 rounded-full', ai.fields.urgency === 'high' ? 'bg-danger/10 text-danger' : ai.fields.urgency === 'medium' ? 'bg-warning/15 text-warning' : 'bg-success/10 text-success')}>
            الأهمية: {URGENCY_LABEL[ai.fields.urgency]}
          </span>
        )}
      </div>
      <p className="text-small">{ai.summary}</p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-small">
        {Object.entries(ai.fields).filter(([k]) => k !== 'urgency').map(([k, v]) => (
          <div key={k}>
            <dt className="text-[12px] text-muted-light dark:text-muted-dark">{VOICE_FIELD_LABEL[k as VoiceField]}</dt>
            <dd className="font-medium">{k === 'caller_phone' ? <Ltr>{v}</Ltr> : v}</dd>
          </div>
        ))}
        <div>
          <dt className="text-[12px] text-muted-light dark:text-muted-dark">المدة</dt>
          <dd className="font-medium tabular-nums">{dur(log.durationSec)}</dd>
        </div>
        <div>
          <dt className="text-[12px] text-muted-light dark:text-muted-dark">التكلفة</dt>
          <dd className="font-medium">{rateMoney(log.costUsd)}</dd>
        </div>
      </dl>
      {log.recording && (
        <div className="flex items-center gap-2 text-small">
          <span className="text-muted-light dark:text-muted-dark">تسجيل المكالمة:</span>
          <RecordingCell log={log} canDownload={canDownload} />
        </div>
      )}
      <Button variant="secondary" size="sm" onClick={open}><MessageSquare className="h-4 w-4" /> فتح في المحادثات</Button>
    </div>
  );
}

function CallDetailsModal({ logId, onClose, canDownload }: { logId: string | null; onClose: () => void; canDownload: boolean }): JSX.Element {
  const log = useNumbersStore((s) => s.logs.find((l) => l.id === logId));
  return (
    <Modal open={!!log?.ai} onClose={onClose} title="مكالمة صوتية (AI)">
      {log?.ai && (
        <div className="space-y-4">
          <p className="text-small text-muted-light dark:text-muted-dark">
            <Ltr>{log.peer}</Ltr> · {when(log.at)}
          </p>
          <CallResult logId={log.id} canDownload={canDownload} />
          <div>
            <p className="text-small font-semibold mb-2 inline-flex items-center gap-1.5"><FileText className="h-4 w-4" /> نص المكالمة</p>
            <div className="rounded-xl border border-border-light dark:border-border-dark p-3 max-h-64 overflow-y-auto space-y-2">
              {log.ai.transcript.map((ln, i) => (
                <p key={i} className="text-small">
                  <b className={ln.who === 'agent' ? 'text-violet-600 dark:text-violet-400' : ''}>{ln.who === 'agent' ? 'المساعد' : 'المتصل'}:</b> {ln.text}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

/** «جرّب مكالمة واردة» on a number the assistant answers. */
function AiCallModal({ numberId, onClose }: { numberId: string; onClose: () => void }): JSX.Element {
  const n = useNumbersStore((s) => s.numbers.find((x) => x.id === numberId));
  const [from] = useState(() => (n?.country === 'GB' ? '+447700900611' : n?.country === 'US' ? '+12125550188' : '+96891234567'));
  return (
    <Modal open onClose={onClose} title="مكالمة واردة — يرد المساعد الصوتي">
      <p className="text-small text-muted-light dark:text-muted-dark mb-3">
        من <Ltr>{from}</Ltr> على رقمك <Ltr>{n?.e164 ?? ''}</Ltr> · {n?.label}
      </p>
      <AiCallPanel numberId={numberId} caller={from} name="" autoStart />
    </Modal>
  );
}

/** «المساعد الصوتي» tab: how it answers, a browser test call, and the calls it handled. */
/**
 * What the admin allows for the voice assistant. The demo can show the other states with
 * `?ai=plan|off|suspended` in the address; the real value comes from the backend.
 */
const AI_PARTS = [['reply', 'التعليمات'], ['voice', 'الصوت'], ['data', 'البيانات والتحويل']] as const;

function NumberAiTab({ n, canManage, canUse, onDirty }: { n: OwnedNumber; canManage: boolean; canUse: boolean; onDirty: (dirty: boolean) => void }): JSX.Element {
  const defaults = useNumbersStore((s) => s.voiceAgent);
  const update = useNumbersStore((s) => s.update);
  const settings = n.voiceAgent ?? defaults;
  const showToast = useUIStore((s) => s.showToast);
  const [form, setForm] = useState(settings);
  const [part, setPart] = useState<(typeof AI_PARTS)[number][0]>('reply');
  const dirty = JSON.stringify(form) !== JSON.stringify(settings);
  useReportDirty(dirty, onDirty);
  const articleCount = useKnowledgeStore((s) => s.articles.length);
  const allIntegrations = useIntegrationStore((s) => s.integrations);
  const integrations = useMemo(() => allIntegrations.filter((i) => i.status !== 'disconnected'), [allIntegrations]);
  const [caller, setCaller] = useState('+96891234567');
  const [name, setName] = useState('');
  const [testKey, setTestKey] = useState(0);
  const callerOk = /^\+\d{8,15}$/.test(caller.replace(/\s/g, ''));
  const toggle = (k: VoiceField): void =>
    setForm((f) => ({ ...f, collect: f.collect.includes(k) ? f.collect.filter((x) => x !== k) : [...f.collect, k] }));
  const navigate = useNavigate();
  const sample = useVoiceSample();
  const availability = voiceAvailability();
  const on = n.route.kind === 'ai';
  const setDialect = (dialect: VoiceDialect): void =>
    setForm((f) => ({ ...f, dialect, voice: voicesFor(dialect).some((v) => v.id === f.voice) ? f.voice : defaultVoice(dialect) }));
  const setOn = (v: boolean): void => {
    const keep = { id: n.route.id, departmentId: n.route.departmentId };
    if (v) {
      update(n.id, { route: { kind: 'ai', ...keep }, voiceAgent: n.voiceAgent ?? form, forwardTo: undefined });
      showToast(n.route.kind === 'ivr' ? 'تم تفعيل المساعد الصوتي، وأُوقف الرد الآلي على هذا الرقم' : n.forwardTo ? 'تم تفعيل المساعد الصوتي، وأُلغي تحويل المكالمات' : 'تم تفعيل المساعد الصوتي على هذا الرقم', 'success');
    } else {
      update(n.id, { route: { kind: 'agent', ...keep } });
      showToast('تم إيقاف المساعد الصوتي، وتُحوَّل المكالمات إلى الموظف المسؤول', 'success');
    }
  };

  if (availability !== 'available') {
    const b = VOICE_BLOCKED[availability];
    return (
      <div className="rounded-card border border-border-light dark:border-border-dark p-8 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-violet-500/10 text-violet-600">
          {availability === 'plan' ? <Lock className="h-5 w-5" /> : <Bot className="h-5 w-5" />}
        </div>
        <p className="text-body font-bold">{b.title}</p>
        <p className="mx-auto mt-1 max-w-md text-small text-muted-light dark:text-muted-dark">{b.text}</p>
        {availability === 'plan' && (
          <Button className="mt-4 text-white" onClick={() => navigate('/subscribe')}>ترقية الباقة</Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <FeatureSwitch
        tone="violet"
        icon={<Bot className="h-5 w-5" />}
        title="المساعد الصوتي على هذا الرقم"
        desc={`يرحّب بالمتصل ويفهم طلبه ويجمع بياناته، ثم يلخّص المكالمة. ${rateMoney(VOICE_AI.perMinUsd)} للدقيقة من رصيد الرقم، إضافة إلى دقيقة الخط. أقصى مدة ${VOICE_AI.maxCallMinutes} دقائق، ثم تُحوَّل المكالمة إلى الموظف المسؤول.`}
        checked={on}
        disabled={!canManage}
        onChange={setOn}
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <section className="rounded-card border border-border-light dark:border-border-dark p-4 lg:p-5 space-y-4">
          <h3 className="text-body font-bold">إعدادات المساعد</h3>
          <SectionPills label="أقسام إعدادات المساعد" value={part} onChange={setPart} items={AI_PARTS} />
          {part === 'reply' && (
            <>
          <div className="rounded-lg bg-bg-light dark:bg-bg-dark px-3 py-2 text-small">
            <p className="flex items-center gap-1.5 font-medium"><Info className="h-3.5 w-3.5 text-muted-light dark:text-muted-dark" /> رسالة الإفصاح</p>
            <p className="mt-0.5">«{VOICE_AI.disclosure}»</p>
            <p className="mt-0.5 text-[11.5px] text-muted-light dark:text-muted-dark">تُقال تلقائيًا في أول كل مكالمة قبل رسالة الترحيب، ولا يمكن تعديلها.</p>
          </div>
          <Textarea label="رسالة الترحيب" rows={2} value={form.greeting} disabled={!canManage} onChange={(e) => setForm({ ...form, greeting: e.target.value })} />
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <p className="text-small font-medium">تعليمات المساعد</p>
              {canManage && (
                <select
                  aria-label="استخدم قالبًا جاهزًا"
                  value=""
                  onChange={(e) => {
                    const t = VOICE_PROMPT_TEMPLATES.find((x) => x.id === e.target.value);
                    if (t) setForm({ ...form, instructions: t.text });
                  }}
                  className="text-[12px] font-semibold text-primary bg-transparent border-0 focus:ring-0 cursor-pointer py-0 pe-6"
                >
                  <option value="">استخدم قالبًا جاهزًا</option>
                  {VOICE_PROMPT_TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                </select>
              )}
            </div>
            <Textarea
              rows={6}
              value={form.instructions}
              disabled={!canManage}
              maxLength={VOICE_AI.maxInstructions}
              placeholder="مثال: أنت موظف خدمة عملاء لمتجر «X». ساعد المتصل في متابعة طلبه ومواعيد التوصيل. لا تذكر أسعارًا غير موجودة في مصادر المعرفة. إذا كان المتصل غاضبًا حوّله لموظف."
              onChange={(e) => setForm({ ...form, instructions: e.target.value })}
            />
            <p className="text-[12px] text-muted-light dark:text-muted-dark mt-1 flex justify-between gap-2">
              <span>صِف دور المساعد، وما يجيب عنه، وما لا يقوله، ومتى يحوّل المكالمة.</span>
              <span className="tabular-nums" dir="ltr">{form.instructions.length}/{VOICE_AI.maxInstructions}</span>
            </p>
          </div>
          <div>
            <p className="text-small font-medium mb-2">مصادر المعرفة</p>
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-small">
                <input type="checkbox" className="h-4 w-4 accent-primary" checked={form.useKnowledgeBase} disabled={!canManage} onChange={(e) => setForm({ ...form, useKnowledgeBase: e.target.checked })} />
                قاعدة المعرفة
                <span className="text-[12px] text-muted-light dark:text-muted-dark">({articleCount} مقالة)</span>
              </label>
              {integrations.map((i) => (
                <label key={i.id} className="flex items-center gap-2 text-small">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-primary"
                    checked={form.sources.includes(i.id)}
                    disabled={!canManage}
                    onChange={() => setForm((f) => ({ ...f, sources: f.sources.includes(i.id) ? f.sources.filter((x) => x !== i.id) : [...f.sources, i.id] }))}
                  />
                  {i.name}
                  <span className="text-[12px] text-muted-light dark:text-muted-dark">مصدر بيانات</span>
                </label>
              ))}
              {integrations.length === 0 && (
                <p className="text-[12px] text-muted-light dark:text-muted-dark">
                  اربط متجرك أو نظامك من <Link to="/integrations" className="text-primary font-semibold hover:underline">مصادر البيانات</Link> ليجيب المساعد عن الطلبات والعملاء.
                </p>
              )}
            </div>
          </div>
            </>
          )}
          {part === 'voice' && (
            <>
          <div>
            <p className="text-small font-medium mb-1.5">اللهجة</p>
            <div className="flex flex-wrap gap-1.5">
              {VOICE_AI.dialects.map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={!canManage}
                  onClick={() => setDialect(d)}
                  className={cn('rounded-full border px-3 py-1 text-small font-medium', form.dialect === d ? 'border-primary bg-primary/10 text-primary' : 'border-border-light dark:border-border-dark hover:border-primary/40')}
                >
                  {DIALECT_LABEL[d]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-small font-medium mb-1.5">الصوت</p>
            <div className="grid grid-cols-2 gap-2">
              {voicesFor(form.dialect).map((v) => {
                const on = form.voice === v.id;
                return (
                  <div
                    key={v.id}
                    role="radio"
                    aria-checked={on}
                    tabIndex={0}
                    onClick={() => canManage && setForm({ ...form, voice: v.id })}
                    onKeyDown={(e) => { if (canManage && (e.key === 'Enter' || e.key === ' ')) setForm({ ...form, voice: v.id }); }}
                    className={cn('flex items-center gap-2.5 rounded-xl border p-2.5', canManage && 'cursor-pointer', on ? 'border-primary bg-primary/5 ring-1 ring-primary/30' : 'border-border-light dark:border-border-dark hover:border-primary/40')}
                  >
                    <button
                      type="button"
                      aria-label={sample.playing === v.id ? 'إيقاف العيّنة' : `استمع إلى ${v.name}`}
                      onClick={(e) => { e.stopPropagation(); sample.play(v.id, form.greeting || 'أهلًا بك، كيف أقدر أساعدك اليوم؟'); }}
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
            <p className="text-[12px] text-muted-light dark:text-muted-dark mt-1">اضغط ▶ لسماع رسالة الترحيب بالصوت.</p>
          </div>
            </>
          )}
          {part === 'data' && (
            <>
          <div>
            <p className="text-small font-medium mb-2">البيانات التي يجمعها من المتصل</p>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(VOICE_FIELD_LABEL) as VoiceField[]).map((k) => (
                <label key={k} className="flex items-center gap-2 text-small">
                  <input type="checkbox" className="h-4 w-4 accent-primary" checked={form.collect.includes(k)} disabled={!canManage} onChange={() => toggle(k)} />
                  {VOICE_FIELD_LABEL[k]}
                </label>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-small font-medium">التحويل للموظف الاحتياطي</p>
            <label className="flex items-center justify-between gap-3 text-small cursor-pointer">
              عندما يطلب المتصل التحدث إلى موظف
              <Switch label="عندما يطلب المتصل التحدث إلى موظف" checked={form.transferOnRequest} disabled={!canManage} onChange={(transferOnRequest) => setForm({ ...form, transferOnRequest })} />
            </label>
            <label className="flex items-center justify-between gap-3 text-small cursor-pointer">
              عندما تكون أهمية الطلب عالية
              <Switch label="عندما تكون أهمية الطلب عالية" checked={form.transferUrgent} disabled={!canManage} onChange={(transferUrgent) => setForm({ ...form, transferUrgent })} />
            </label>
          </div>
            </>
          )}
          {canManage && (
            <div className="sticky bottom-3 z-20">
              <SaveBar dirty={dirty} onReset={() => setForm(settings)} onSave={() => { update(n.id, { voiceAgent: form }); showToast('تم حفظ إعدادات المساعد الصوتي لهذا الرقم', 'success'); }} />
            </div>
          )}
        </section>

        <section className="rounded-card border border-border-light dark:border-border-dark p-4 lg:p-5 space-y-4">
          <div>
            <h3 className="text-body font-bold">تجربة الاتصال</h3>
            <p className="text-small text-muted-light dark:text-muted-dark mt-0.5">تحدّث مع المساعد بإعداداته الحالية، وتظهر المكالمة بعدها في «المكالمات والرسائل».</p>
          </div>
          {canUse ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Input label="رقم المتصل" dir="ltr" value={caller} onChange={(e) => setCaller(e.target.value)} />
                <Input label="اسم المتصل (اختياري)" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <p className="text-[12px] text-muted-light dark:text-muted-dark -mt-2">
                {callerOk ? `رقم تجريبي يُسجَّل كرقم المتصل، ولن يُتصل به فعليًا. تُخصم دقائق المساعد فقط من رصيد ${ltr(n.e164)}.` : 'أدخل رقم هاتف صحيح'}
              </p>
              {callerOk && <AiCallPanel key={testKey} numberId={null} billTo={n.id} settings={form} caller={caller.replace(/\s/g, '')} name={name.trim()} onLogged={() => undefined} />}
              {!callerOk && <Button disabled className="w-full" onClick={() => setTestKey((k) => k + 1)}>بدء المكالمة</Button>}
            </>
          ) : (
            <p className="text-small text-muted-light dark:text-muted-dark">ليس لديك صلاحية لتجربة الاتصال.</p>
          )}
        </section>
      </div>
    </div>
  );
}

/** «رصيد الاتصالات نفد» — opens when the balance can't cover one minute, a call is refused, or a call is cut. */
function BalanceAlertModal({ canTopUp, onTopUp }: { canTopUp: boolean; onTopUp: (numberId: string, auto: boolean) => void }): JSX.Element {
  const alert = useNumbersStore((s) => s.balanceAlert);
  const close = useNumbersStore((s) => s.setBalanceAlert);
  const num = useNumbersStore((s) => s.numbers.find((n) => n.id === alert?.numberId));
  const reason = alert?.kind ?? null;
  const balance = num?.balance ?? 0;
  const autoOn = !!num?.autoRecharge.on;
  const lead =
    reason === 'call_blocked'
      ? 'لا يمكن إتمام العملية: رصيدك لا يكفي.'
      : reason === 'call_cut'
        ? 'انتهت المكالمة لنفاد الرصيد.'
        : 'رصيدك لم يعد يكفي لدقيقة اتصال واحدة.';
  const go = (auto: boolean): void => {
    close(null);
    if (alert) onTopUp(alert.numberId, auto);
  };
  return (
    <Modal
      open={!!reason}
      onClose={() => close(null)}
      title={`نفد رصيد الرقم ${ltr(num?.e164 ?? '')}`}
      size="md"
      footer={
        canTopUp ? (
          <>
            <Button variant="secondary" onClick={() => close(null)}>لاحقًا</Button>
            {!autoOn && <Button variant="secondary" onClick={() => go(true)}>فعّل الشحن التلقائي</Button>}
            <Button className="text-white" onClick={() => go(false)}><Plus className="h-4 w-4" /> اشحن الرصيد</Button>
          </>
        ) : (
          <Button variant="secondary" onClick={() => close(null)}>حسنًا</Button>
        )
      }
    >
      <div className="space-y-3">
        <div className="flex items-center gap-3 rounded-xl bg-danger/10 p-3">
          <Wallet className="h-5 w-5 text-danger flex-shrink-0" />
          <div>
            <p className="text-small font-semibold">{lead}</p>
            <p className="text-[12px] text-muted-light dark:text-muted-dark">الرصيد الحالي: <b className="tabular-nums">{moneyExact(Math.max(0, balance))}</b></p>
          </div>
        </div>
        <ul className="list-disc ps-5 space-y-1 text-small text-muted-light dark:text-muted-dark">
          <li>لن تتمكن من إجراء مكالمات أو إرسال رسائل من هذا الرقم.</li>
          <li>تتوقف المكالمات الواردة وردود المساعد الصوتي إلى أن تشحن الرصيد.</li>
          <li>أرقامك الأخرى لا تتأثر، فلكل رقم رصيده.</li>
          <li>يبقى الرقم مفعّلًا، لأن اشتراكه الشهري يُدفع من بطاقتك.</li>
        </ul>
        {!canTopUp && <p className="text-[12px] text-muted-light dark:text-muted-dark">تواصل مع مسؤول الحساب لشحن الرصيد.</p>}
      </div>
    </Modal>
  );
}

/* ── صفحة الرقم ─────────────────────────────────────────────────────── */
type DetailTab = 'flow' | 'logs' | 'billing' | 'settings';

/** One number: its status, balance and top-up, call / SMS, settings, and its own calls and balance history. */
export function NumberDetailPage(): JSX.Element {
  const { id } = useParams<{ id: string }>();
  const n = useNumbersStore((s) => s.numbers.find((x) => x.id === id));
  const allTx = useNumbersStore((s) => s.tx);
  const allLogs = useNumbersStore((s) => s.logs);
  const { has } = usePermission();
  const canManage = has('numbers.manage');
  const canUse = has('numbers.use');
  const navigate = useNavigate();
  const menus = useIvrStore((s) => s.menus);
  const routeLabel = useRouteLabel();
  const pay = usePay();
  const activatePaid = useNumbersStore((s) => s.activatePaid);
  const [params, setParams] = useSearchParams();
  // The tab lives in the address, so a refresh or a notification's link lands on it.
  const asked = params.get('tab');
  // Settings, voice menu and assistant open only once the number works; an ended number keeps its history.
  const liveNow = !!n && isLive(n);
  // Old links: «الرد الآلي» / «المساعد الصوتي» are now inside «مسار المكالمة», «حركات الرصيد» inside «الرصيد والفوترة».
  const firstView = asked === 'ivr' || asked === 'ai' ? asked : undefined;
  const asked0: DetailTab = asked === 'tx' ? 'billing' : firstView ? 'flow' : asked === 'logs' || asked === 'billing' || asked === 'settings' || asked === 'flow' ? asked : canManage ? 'flow' : 'logs';
  const tab: DetailTab = liveNow || asked0 === 'logs' || asked0 === 'billing' ? (asked0 === 'flow' || asked0 === 'settings') && !canManage ? 'logs' : asked0 : 'logs';
  const [dirty, setDirty] = useState(false);
  const { leave, allow } = useUnsavedGuard(dirty);
  // On a phone the tab strip scrolls: keep the open tab in view.
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = strip.current;
    const on = box?.querySelector('[aria-selected="true"]');
    if (!box || !on) return;
    const [b, t] = [box.getBoundingClientRect(), on.getBoundingClientRect()];
    box.scrollLeft += t.left + t.width / 2 - (b.left + b.width / 2);
  }, [tab]);
  const setTab = async (t: DetailTab): Promise<void> => {
    if (t === tab || (dirty && !(await leave()))) return;
    allow();
    setParams({ tab: t }, { replace: true });
  };
  const [logFilter, setLogFilter] = useState<LogFilter>(() => LOG_FILTERS.find(([k]) => k === params.get('filter'))?.[0] ?? 'all');
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [autoOpen, setAutoOpen] = useState(false);
  const [activateOpen, setActivateOpen] = useState(() => params.get('pay') === '1' && n?.status === 'pending_payment' && canManage);
  const [docsFor, setDocsFor] = useState<string | null>(() => (params.get('docs') && n?.status === 'pending_docs' && canManage ? n.country : null));
  const [dial, setDial] = useState(false);
  const openPhone = useSoftphoneStore((s) => s.openPhone);
  const [incoming, setIncoming] = useState(false);
  // One-shot links (top up / upload documents) act once, then leave the address.
  const topupLink = params.get('topup');
  useEffect(() => {
    if (topupLink && canManage) (topupLink === 'auto' ? setAutoOpen : setTopUpOpen)(true);
    if (!topupLink && !params.get('docs') && !params.get('filter') && !params.get('pay')) return;
    const next = new URLSearchParams(params);
    ['topup', 'docs', 'filter', 'pay'].forEach((k) => next.delete(k));
    setParams(next, { replace: true });
  }, [topupLink]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!n) {
    return (
      <div className="p-4 lg:p-6 page-fade">
        <Card className="p-10 text-center max-w-md mx-auto">
          <p className="text-body font-semibold">هذا الرقم غير موجود</p>
          <Button className="text-white mt-4" onClick={() => navigate('/numbers')}>العودة إلى الأرقام</Button>
        </Card>
      </div>
    );
  }

  const c = countryOf(n.country);
  const active = isLive(n);
  const pending = n.status === 'pending_docs' || n.status === 'in_review' || n.status === 'pending_payment';
  const ended = n.status === 'ended';
  const sms = n.caps.includes('sms');
  const low = n.balance < minMinuteUsd(n);
  const lowSoon = isLowBalance(n);
  const numTx = allTx.filter((t) => t.numberId === n.id);
  const charged = numTx.filter((t) => t.kind === 'topup').reduce((a, t) => a + t.usd, 0);
  const spent = -numTx.filter((t) => t.kind === 'call' || t.kind === 'sms').reduce((a, t) => a + t.usd, 0);
  const leftPct = charged > 0 ? Math.max(0, Math.min(100, Math.round((n.balance / charged) * 100))) : 0;
  const menu = n.route.kind === 'ivr' ? menus.find((m) => m.id === n.route.menuId && m.active) : undefined;
  const voiceCap = n.caps.includes('voice');
  const tabs: [DetailTab, string, typeof Phone][] = pending ? [] : ended ? [['logs', 'المكالمات والرسائل', History], ['billing', 'الرصيد والفوترة', Wallet]] : [
    ...(canManage ? [['flow', 'مسار المكالمة', Workflow] as [DetailTab, string, typeof Phone]] : []),
    ['logs', 'المكالمات والرسائل', History],
    ['billing', 'الرصيد والفوترة', Wallet],
    ...(canManage ? [['settings', 'الإعدادات', Settings2] as [DetailTab, string, typeof Phone]] : []),
  ];

  const failed = n.status === 'payment_failed';
  const H = 3_600_000;
  const renewLeft = n.renewsAt ? +new Date(n.renewsAt) - Date.now() : Infinity;
  // Manual renewal: open in the last 5 days before the date; with auto-renew on it's the card charge 48 h before.
  const canRenewNow = active && !failed && !n.autoRenew && renewLeft <= RENEWAL.noticeDays[0] * 24 * H;
  const payRenewal = (): void => {
    pay({ kind: 'pay', usd: n.monthlyUsd, numberId: n.id, e164: n.e164, renewal: true }, () => activatePaid(n.id), `تم تجديد ${ltr(n.e164)} لشهر آخر`);
  };

  const balanceCard = (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="font-bold inline-flex items-center gap-2"><Wallet className={cn('h-4 w-4', low ? 'text-danger' : lowSoon ? 'text-warning' : 'text-success')} /> رصيد الرقم</p>
        {canManage && (
          <button type="button" onClick={() => setTopUpOpen(true)} className="h-8 px-3 rounded-full bg-primary/10 text-primary text-small font-bold inline-flex items-center gap-1 hover:bg-primary/15 transition-colors">
            <Plus className="h-3.5 w-3.5" /> شحن
          </button>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 mt-4">
        <p className="text-body font-bold">المتاح</p>
        <p className={cn('text-[1.5rem] leading-tight font-extrabold tabular-nums', low ? 'text-danger' : lowSoon ? 'text-warning' : 'text-success')}>{moneyExact(n.balance)}</p>
      </div>
      <div className="mt-3 h-2 rounded-full bg-border-light dark:bg-border-dark overflow-hidden" title={`المتاح ${leftPct}%`}>
        <div className={cn('h-full rounded-full', low ? 'bg-danger' : lowSoon ? 'bg-warning' : 'bg-success')} style={{ width: `${leftPct}%` }} />
      </div>
      <dl className="hidden">
        {([['إجمالي الشحن', charged], ['المستهلك', spent]] as const).map(([k, usd]) => (
          <div key={k} className="flex justify-between gap-2">
            <dt className="text-muted-light dark:text-muted-dark">{k}</dt>
            <dd className="tabular-nums font-semibold">{moneyExact(usd)}</dd>
          </div>
        ))}
      </dl>
      {(low || lowSoon) && (
        <p className={cn('text-[12px] font-semibold mt-3', low ? 'text-danger' : 'text-warning')}>
          {low ? 'نفد رصيدك، وتوقفت المكالمات والرسائل.' : 'رصيدك على وشك النفاد. اشحن الرقم لتستمر المكالمات والرسائل.'}
        </p>
      )}
      <p className="text-[11.5px] mt-3 text-muted-light dark:text-muted-dark">{n.autoRecharge.on ? `الشحن التلقائي مفعّل: ${moneyExact(n.autoRecharge.amountUsd)} عند النفاد` : 'الشحن التلقائي غير مفعّل'}</p>
    </Card>
  );

  // Everything about the monthly fee is in this one card: the amount, its state, and the way to pay when it is due.
  const feeCard = (
    <Card className={cn('p-5', failed && '!border-danger/40')}>
      <div className="flex items-center justify-between gap-2">
        <p className="font-bold inline-flex items-center gap-2"><CalendarClock className={cn('h-4 w-4', failed ? 'text-danger' : 'text-primary')} /> الاشتراك الشهري</p>
        {failed && <span className="text-[11.5px] font-semibold px-2 py-0.5 rounded-full bg-danger/10 text-danger">فشل الدفع</span>}
      </div>
      <p className={cn('text-h2 font-extrabold tabular-nums mt-3', ended && 'text-muted-light dark:text-muted-dark')}>{moneyExact(n.monthlyUsd)}<span className="text-small font-medium text-muted-light dark:text-muted-dark"> / شهر</span></p>
      <p className="text-[11.5px] text-muted-light dark:text-muted-dark mt-1">
        {ended
          ? `انتهى الاشتراك${n.endedAt ? ` في ${formatDate(n.endedAt)}` : ''} لتعذّر الدفع.`
          : failed
            ? `تعذّر الخصم من بطاقتك. المحاولة التالية ${n.retryAt ? `${formatDate(n.retryAt)} ${formatTime(n.retryAt)}` : 'بعد 24 ساعة'}.`
            : n.status === 'pending_payment'
              ? 'تم اعتماد المستندات. ادفع الاشتراك الأول لتفعيل الرقم.'
              : pending
                ? 'تُدفع بعد اعتماد المستندات · من بطاقتك'
                : !n.renewsAt
                  ? 'من بطاقتك'
                  : n.autoRenew
                    ? ''
                    : `ينتهي ${formatDate(n.renewsAt)} · التجديد التلقائي متوقف`}
      </p>
      {canManage && failed && <Button className="w-full text-white mt-4" onClick={payRenewal}>ادفع الآن</Button>}
      {canManage && canRenewNow && <Button className="w-full text-white mt-4" onClick={payRenewal}>جدّد الآن — {moneyExact(n.monthlyUsd)}</Button>}
      {canManage && n.status === 'pending_payment' && <Button className="w-full text-white mt-4" onClick={() => setActivateOpen(true)}>ادفع وفعّل الرقم</Button>}
    </Card>
  );

  const update = useNumbersStore.getState().update;
  // «الرصيد والفوترة»: what was charged and spent, auto top-up, the monthly fee and its renewal, then every movement.
  const billing = (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-border-light dark:border-border-dark p-4">
          <p className="font-bold inline-flex items-center gap-2"><Wallet className="h-4 w-4 text-success" /> رصيد المكالمات والرسائل</p>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
            {([['المتاح', n.balance], ['إجمالي الشحن', charged], ['المستهلك', spent]] as const).map(([k, usd]) => (
              <div key={k} className="rounded-lg bg-bg-light dark:bg-bg-dark py-2">
                <dt className="text-[11.5px] text-muted-light dark:text-muted-dark">{k}</dt>
                <dd className="tabular-nums font-bold mt-0.5">{moneyExact(usd)}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 pt-3 border-t border-border-light dark:border-border-dark flex items-center justify-between gap-3 text-[12px]">
            <span className="text-muted-light dark:text-muted-dark">{n.autoRecharge.on ? `عند نفاد الرصيد يُشحن ${moneyExact(n.autoRecharge.amountUsd)} تلقائيًا من بطاقتك` : 'الشحن التلقائي غير مفعّل'}</span>
            {canManage && !ended && <button type="button" onClick={() => setAutoOpen(true)} className="font-bold text-primary hover:underline flex-shrink-0">{n.autoRecharge.on ? 'تعديل' : 'تفعيل'}</button>}
          </div>
          {canManage && !ended && <Button size="sm" className="text-white mt-3 w-full" onClick={() => setTopUpOpen(true)}><Plus className="h-4 w-4" /> شحن الرصيد</Button>}
        </div>
        <div className="space-y-3">
          {feeCard}
          {canManage && active && (
            <label className="flex items-center justify-between gap-3 rounded-xl border border-border-light dark:border-border-dark p-3 cursor-pointer">
              <span>
                <span className="block text-small font-semibold">تجديد تلقائي</span>
                <span className="block text-[11.5px] text-muted-light dark:text-muted-dark">يُخصم {moneyExact(n.monthlyUsd)} من بطاقتك قبل موعد التجديد بـ {RENEWAL.chargeHoursBefore} ساعة. إن تعذّر الخصم، تُعاد المحاولة بعد {RENEWAL.retryAfterHours} ساعة، ثم ينتهي الاشتراك.</span>
              </span>
              <Switch label="تجديد تلقائي" checked={n.autoRenew} onChange={(v) => { update(n.id, { autoRenew: v }); }} />
            </label>
          )}
        </div>
      </div>
      <div>
        <p className="font-bold mb-2">حركات الرصيد</p>
        <TxList numberId={n.id} />
      </div>
    </div>
  );

  return (
    <div className="p-4 lg:p-6 page-fade space-y-5">
      <Link to="/numbers" className="text-small text-muted-light dark:text-muted-dark hover:text-current inline-flex items-center gap-1">
        <ArrowRight className="h-4 w-4" /> الأرقام والاتصالات
      </Link>

      {/* The number and its tabs on one side; its money (balance, monthly fee) on the other. */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] xl:grid-rows-[auto_1fr] gap-5 items-start">
        <div className="min-w-0">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="flex items-center gap-4 min-w-0">
                <span className="h-14 w-14 rounded-xl bg-bg-light dark:bg-bg-dark flex items-center justify-center flex-shrink-0"><Flag code={c?.code} className="h-6 w-9" /></span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-h1 font-bold"><Ltr>{n.e164}</Ltr></h1>
                    <CopyNumber e164={n.e164} className="-mx-1" />
                    <StatusBadge status={n.status} />
                  </div>
                  <p className="text-small text-muted-light dark:text-muted-dark mt-0.5">{n.label} · {c?.nameAr} · {TYPE_LABEL[n.type]}</p>
                </div>
              </div>
              {active && canUse && (
                <div className="flex items-center gap-2 flex-wrap">
                  <Button className="text-white !bg-success hover:!bg-success/90" onClick={() => openPhone({ numberId: n.id, tab: 'keypad' })}><PhoneCall className="h-4 w-4" /> اتصال</Button>
                  {sms && <Button variant="secondary" onClick={() => setDial(true)}><MessageSquare className="h-4 w-4" /> رسالة</Button>}
                </div>
              )}
            </div>

            <div className="rounded-xl bg-bg-light dark:bg-bg-dark px-4 py-3 text-small flex items-center justify-between gap-x-4 gap-y-2 flex-wrap">
              <span className="inline-flex items-center gap-2 flex-wrap">
                {n.route.kind === 'ai' ? <Bot className="h-4 w-4 text-violet-600" /> : n.route.kind === 'ivr' ? <ListTree className="h-4 w-4 text-amber-600" /> : <Phone className="h-4 w-4 text-primary" />}
                <span className="text-muted-light dark:text-muted-dark">يرد على المكالمات:</span>
                <b>{routeLabel(n)}</b>
                {(n.route.kind === 'ai' || n.route.kind === 'ivr') && !n.forwardTo && (
                  <span className="text-muted-light dark:text-muted-dark">· الاحتياطي: {routeLabel({ ...n, route: { ...n.route, kind: 'agent' } })}</span>
                )}
              </span>
              <span className="inline-flex flex-wrap gap-1.5">
                {n.caps.map((cap) => <span key={cap} className={cn('text-[11.5px] px-2 py-0.5 rounded-full', CHIP_BLUE)}>{CAP_LABEL[cap]}</span>)}
                {n.record && <span className="text-[11.5px] px-2 py-0.5 rounded-full bg-danger/10 text-red-700 dark:bg-danger/25 dark:text-red-300 inline-flex items-center gap-1"><Mic className="h-3 w-3" /> التسجيل مفعّل</span>}
              </span>
            </div>

            {n.status === 'pending_docs' && (
              <Notice tone="warning" text={`ارفع مستندات ${c?.nameAr ?? ''} لاعتماد الرقم. تتاح إعدادات الرقم بعد الاعتماد ودفع الاشتراك.`}>
                {canManage && <Button size="sm" className="text-white" onClick={() => setDocsFor(n.country)}><FileUp className="h-4 w-4" /> ارفع المستندات</Button>}
              </Notice>
            )}
            {n.status === 'in_review' && <Notice tone="info" text="المستندات قيد المراجعة (من يوم إلى 3 أيام عمل). تتاح إعدادات الرقم بعد الاعتماد ودفع الاشتراك." />}
            {n.status === 'pending_payment' && (
              <Notice tone="info" text="تم اعتماد المستندات. ادفع الاشتراك الأول لتفعيل الرقم.">
                {canManage && <Button size="sm" className="text-white" onClick={() => setActivateOpen(true)}>ادفع</Button>}
              </Notice>
            )}
            {failed && (
              <Notice tone="danger" text={`تعذّر خصم الاشتراك من بطاقتك. سنعيد المحاولة${n.retryAt ? ` ${`${formatDate(n.retryAt)} ${formatTime(n.retryAt)}`}` : ' بعد 24 ساعة'}، وإن تعذّر الدفع ينتهي الاشتراك ويتوقف الرقم.`}>
                {canManage && <Button size="sm" className="text-white" onClick={payRenewal}>ادفع الآن</Button>}
              </Notice>
            )}
            {ended && (
              <Notice tone="danger" text="انتهى اشتراك هذا الرقم لتعذّر الدفع. يبقى سجل المكالمات والحركات متاحًا هنا.">
                {canManage && <Button size="sm" variant="secondary" onClick={() => navigate('/numbers?tab=buy')}>شراء رقم</Button>}
              </Notice>
            )}
          </Card>
        </div>

        <aside className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-1 gap-5 items-start xl:col-start-2 xl:row-start-1 xl:row-span-2">
          {!pending && balanceCard}
          {(pending || failed || ended) && feeCard}
        </aside>

        {tabs.length > 0 && <div className="min-w-0">
          <Card>
            <div className="px-5 pt-5 pb-3">
              <div ref={strip} role="tablist" aria-label="أقسام الرقم" className="inline-flex max-w-full overflow-x-auto scrollbar-thin p-1 rounded-full bg-bg-light dark:bg-bg-dark border border-border-light dark:border-border-dark">
                {tabs.map(([key, label, Icon]) => (
                  <button
                    key={key}
                    role="tab"
                    aria-selected={tab === key}
                    onClick={() => void setTab(key)}
                    className={cn('px-4 h-9 flex-shrink-0 whitespace-nowrap rounded-full text-small font-semibold transition-colors inline-flex items-center gap-1.5', tab === key ? 'bg-primary text-white shadow-sm' : 'text-muted-light dark:text-muted-dark hover:text-current')}
                    style={tab === key ? { color: '#fff' } : undefined}
                  >
                    <Icon className="h-4 w-4" />
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="px-5 pb-5">
              {tab === 'flow' && canManage && <CallFlowTab key={n.id} n={n} canManage={canManage} canUse={canUse} first={firstView} onDirty={setDirty} onTry={active && voiceCap ? () => setIncoming(true) : undefined} onVoicemails={() => { setLogFilter('voicemail'); void setTab('logs'); }} />}
              {tab === 'settings' && canManage && <NumberSettingsForm key={n.id} n={n} onDirty={setDirty} onReleased={allow} />}
              {tab === 'logs' && <Logs numberId={n.id} kind={logFilter} onKind={setLogFilter} canUse={canUse} canManage={canManage} onCall={(to) => openPhone({ numberId: n.id, to, tab: 'keypad' })} />}
              {tab === 'billing' && billing}
            </div>
          </Card>
        </div>}
      </div>

      <TopUpModal numberId={n.id} open={topUpOpen} onClose={() => setTopUpOpen(false)} />
      <AutoTopUpModal n={n} open={autoOpen} onClose={() => setAutoOpen(false)} />
      <ActivateModal n={n} open={activateOpen} onClose={() => setActivateOpen(false)} />
      <BalanceAlertModal
        canTopUp={canManage}
        onTopUp={(nid, auto) => {
          if (nid !== n.id) return navigate(`/numbers/${nid}?topup=${auto ? 'auto' : '1'}`);
          (auto ? setAutoOpen : setTopUpOpen)(true);
        }}
      />
      {dial && <Dialer numberId={n.id} initialMode="sms" onClose={() => setDial(false)} />}
      <DocsModal country={docsFor} onClose={() => setDocsFor(null)} />
      {incoming && (n.route.kind === 'ai' && !n.forwardTo
        ? <AiCallModal numberId={n.id} onClose={() => setIncoming(false)} />
        : menu && !n.forwardTo
          ? (
            <Modal open onClose={() => setIncoming(false)} title={`مكالمة واردة على ${ltr(n.e164)}`} size="sm">
              <IvrSimulator menu={menu} />
              <p className="text-[12px] text-muted-light dark:text-muted-dark text-center mt-3">أنت المتصل: اضغط «اتصال» واختر من القائمة.</p>
            </Modal>
          )
          : <IncomingCall n={n} answerer={routeLabel({ ...n, route: { ...n.route, kind: 'agent' } })} onClose={() => setIncoming(false)} />)}
    </div>
  );
}

const NOTICE_TONE = {
  warning: 'border-warning/40 bg-warning/5 text-warning',
  info: 'border-primary/25 bg-primary/5 text-primary',
  danger: 'border-danger/30 bg-danger/5 text-danger',
} as const;

function Notice({ tone, text, children }: { tone: keyof typeof NOTICE_TONE; text: string; children?: React.ReactNode }): JSX.Element {
  return (
    <div className={cn('rounded-xl border px-4 py-3 flex items-center justify-between gap-3 flex-wrap', NOTICE_TONE[tone])}>
      <span className="text-small font-medium inline-flex items-center gap-2"><Info className="h-4 w-4 flex-shrink-0" /> {text}</span>
      {children}
    </div>
  );
}


/* ── سجل كل الأرقام والتقارير ───────────────────────────────────────── */
const ALL_PAGE = 15;

/** Who handled a log: the assistant, the voice menu, an agent, or nobody. */
function useHandledBy(): (l: CommLog) => string {
  const staff = useDataStore((s) => s.agents);
  return (l) => {
    if (l.ai) return 'المساعد الصوتي';
    if (l.voicemail) return 'بريد صوتي';
    if (l.allBusy) return 'الكل مشغول';
    if (l.agentId) return staff.find((a) => a.id === l.agentId)?.name ?? '—';
    if (l.ivr) return 'الرد الآلي';
    return '—';
  };
}

/** «سجل المكالمات»: calls and texts of every number in one list, with the number and the person who handled each. */
/** «الرقم» filter in the call log: a dropdown that shows each number's flag (a native select can't). */
function NumberFilter({ numbers, value, onChange }: { numbers: OwnedNumber[]; value: string; onChange: (id: string) => void }): JSX.Element {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent): void => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  const cur = numbers.find((n) => n.id === value);
  const item = (id: string, body: ReactNode): JSX.Element => (
    <button key={id || 'all'} type="button" role="option" aria-selected={value === id} onClick={() => { onChange(id); setOpen(false); }} className={cn('w-full flex items-center gap-2.5 px-3 py-2 text-small text-start hover:bg-bg-light dark:hover:bg-bg-dark', value === id && 'bg-primary/5 font-semibold')}>
      {body}
      {value === id && <Check className="h-4 w-4 text-primary ms-auto flex-shrink-0" />}
    </button>
  );
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-label="الرقم" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="w-full h-10 rounded-lg border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark px-3 flex items-center gap-2 text-small text-start hover:border-primary/40">
        {cur ? <><Flag code={cur.country} /><span className="truncate">{cur.label}</span></> : <span className="truncate">الرقم: كل الأرقام</span>}
        <ChevronDown className={cn('h-4 w-4 ms-auto flex-shrink-0 text-muted-light transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div role="listbox" className="absolute z-50 top-full mt-1 start-0 w-[22rem] max-w-[90vw] max-h-80 overflow-y-auto rounded-lg border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark shadow-card-hover py-1">
          {item('', <><Globe2 className="h-4 w-4 text-muted-light flex-shrink-0" /><span>كل الأرقام</span></>)}
          {numbers.map((n) => item(n.id, (
            <>
              <Flag code={n.country} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{n.label}</span>
                <span className="block text-[12px] text-muted-light dark:text-muted-dark"><Ltr>{n.e164}</Ltr></span>
              </span>
            </>
          )))}
        </div>
      )}
    </div>
  );
}

function AllCallsLog({ canUse }: { canUse: boolean }): JSX.Element {
  const numbers = useNumbersStore((s) => s.numbers);
  const allLogs = useNumbersStore((s) => s.logs);
  const openPhone = useSoftphoneStore((s) => s.openPhone);
  const nameOf = useContactName();
  const handledBy = useHandledBy();
  const navigate = useNavigate();
  const [num, setNum] = useState('');
  const [params] = useSearchParams();
  const [kind, setKind] = useState<LogFilter>(() => LOG_FILTERS.find(([k]) => k === params.get('filter'))?.[0] ?? 'all');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const list = useMemo(() => allLogs
    .filter((l) => !l.test && (!num || l.numberId === num))
    .filter((l) => (kind === 'missed' ? isMissedIn(l) : kind === 'voicemail' ? !!l.voicemail : kind === 'ai' ? !!l.ai : kind === 'all' || l.kind.startsWith(kind)))
    .filter((l) => { const d = q.replace(/\D/g, ''); return !q.trim() || (d !== '' && l.peer.includes(d)) || !!nameOf(l.peer)?.includes(q.trim()); })
    .sort((a, b) => b.at.localeCompare(a.at)), [allLogs, num, kind, q, nameOf]);
  useEffect(() => setPage(1), [num, kind, q]);
  const rows = list.slice((page - 1) * ALL_PAGE, page * ALL_PAGE);
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 absolute top-1/2 -translate-y-1/2 start-3 text-muted-light" />
          <input aria-label="ابحث في السجل" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالرقم أو الاسم" className="w-full h-10 rounded-lg border border-border-light dark:border-border-dark bg-transparent ps-9 pe-3 text-small outline-none focus:border-primary" />
        </div>
        <div className="w-full sm:w-56">
          <NumberFilter numbers={numbers} value={num} onChange={setNum} />
        </div>
        <div className="w-full sm:w-48">
          <Select aria-label="النوع" value={kind} onChange={(e) => setKind(e.target.value as LogFilter)}>
            {LOG_FILTERS.map(([k, l]) => <option key={k} value={k}>{k === 'all' ? `النوع: ${l}` : l}</option>)}
          </Select>
        </div>
        {(num || kind !== 'all' || q.trim()) && <button type="button" onClick={() => { setNum(''); setKind('all'); setQ(''); }} className="text-[12px] font-semibold text-primary hover:underline">مسح الفلاتر</button>}
      </div>
      {list.length === 0 ? (
        <p className="text-small text-muted-light dark:text-muted-dark py-10 text-center">لا توجد مكالمات أو رسائل هنا.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border-light dark:border-border-dark">
          <table className="w-full text-small">
            <thead className="bg-bg-light dark:bg-bg-dark text-muted-light dark:text-muted-dark text-[12px]">
              <tr>{['الطرف الآخر', 'النوع', 'على رقم', 'المستلِم', 'المدة', 'الوقت', ''].map((h) => <th key={h} className="text-start font-semibold px-3 py-2.5 whitespace-nowrap">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-border-light dark:divide-border-dark">
              {rows.map((l) => {
                const k = LOG_KIND[l.kind];
                const bad = l.status === 'missed';
                const Icon = l.voicemail ? Voicemail : bad && l.kind.startsWith('call') ? PhoneMissed : k.Icon;
                const n = numbers.find((x) => x.id === l.numberId);
                return (
                  <tr key={l.id} className="hover:bg-bg-light/60 dark:hover:bg-bg-dark/60">
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="flex items-center gap-2.5">
                        {nameOf(l.peer) ? <Avatar name={nameOf(l.peer)!} size="sm" /> : <span className="h-8 w-8 rounded-full bg-bg-light dark:bg-bg-dark text-muted-light dark:text-muted-dark flex items-center justify-center flex-shrink-0"><UserRound className="h-4 w-4" /></span>}
                        <span className="min-w-0">
                          <span className="block font-semibold"><Ltr>{l.peer}</Ltr></span>
                          {nameOf(l.peer) && <span className="block text-[12px] text-muted-light dark:text-muted-dark">{nameOf(l.peer)}</span>}
                        </span>
                      </span>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span className={cn('inline-flex items-center gap-1.5 font-semibold', bad ? 'text-danger' : k.tone)}><Icon className="h-4 w-4" /> {l.voicemail ? 'بريد صوتي' : callStatusLabel(l) ?? k.label}</span>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {n ? <button type="button" onClick={() => navigate(`/numbers/${n.id}?tab=logs`)} className="inline-flex items-center gap-1.5 hover:text-primary"><Flag code={n.country} /> {n.label}</button> : '—'}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{l.kind.startsWith('call') ? handledBy(l) : '—'}</td>
                    <td className="px-3 py-2.5 tabular-nums">{l.durationSec ? dur(l.durationSec) : '—'}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-muted-light dark:text-muted-dark">{when(l.at)}</td>
                    <td className="px-3 py-2.5">
                      {canUse && n && isLive(n) && n.caps.includes('voice') && (
                        <button type="button" onClick={() => openPhone({ numberId: n.id, to: l.peer, tab: 'keypad' })} aria-label={`اتصال بـ ${l.peer}`} title="معاودة الاتصال" className="h-8 w-8 rounded-full bg-success/10 text-success hover:bg-success/20 inline-flex items-center justify-center"><Phone className="h-4 w-4" /></button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} total={list.length} pageSize={ALL_PAGE} onPage={setPage} />
    </div>
  );
}

/** «التقارير»: calls across all numbers — answered, missed, time on calls, cost — then per agent and per number. */
function NumbersReports(): JSX.Element {
  const numbers = useNumbersStore((s) => s.numbers);
  const allLogs = useNumbersStore((s) => s.logs);
  const staff = useDataStore((s) => s.agents);
  const [days, setDays] = useState(30);
  const since = Date.now() - days * 86_400_000;
  const logs = allLogs.filter((l) => !l.test && +new Date(l.at) >= since);
  const calls = logs.filter((l) => l.kind.startsWith('call'));
  const inbound = calls.filter((l) => l.kind === 'call_in');
  const answeredIn = inbound.filter((l) => l.status === 'completed');
  const missed = inbound.filter((l) => l.status === 'missed');
  const talk = calls.reduce((a, l) => a + (l.status === 'completed' ? l.durationSec ?? 0 : 0), 0);
  const answeredCalls = calls.filter((l) => l.status === 'completed').length;
  const cost = logs.reduce((a, l) => a + l.costUsd, 0);
  const rate = inbound.length ? Math.round((answeredIn.length / inbound.length) * 100) : 0;
  const kpis: { k: string; v: string; sub: string; Icon: typeof PhoneCall; tone: 'primary' | 'success' | 'warning' | 'danger' }[] = [
    { k: 'المكالمات', v: String(calls.length), sub: `${inbound.length} واردة · ${calls.length - inbound.length} صادرة`, Icon: PhoneCall, tone: 'primary' },
    { k: 'نسبة الرد', v: `${rate}%`, sub: `${answeredIn.length} من ${inbound.length} واردة`, Icon: PhoneIncoming, tone: rate >= 80 ? 'success' : 'warning' },
    { k: 'الفائتة', v: String(missed.length), sub: `${missed.filter((l) => l.voicemail).length} تركت بريدًا صوتيًا`, Icon: PhoneMissed, tone: missed.length ? 'danger' : 'success' },
    { k: 'متوسط المكالمة', v: answeredCalls ? dur(Math.round(talk / answeredCalls)) : '—', sub: `إجمالي ${dur(talk)}`, Icon: History, tone: 'primary' },
    { k: 'التكلفة', v: moneyExact(cost), sub: 'مكالمات ورسائل وتسجيل', Icon: Wallet, tone: 'primary' },
  ];
  const toneCls = { primary: 'bg-primary/10 text-primary', success: 'bg-success/10 text-success', warning: 'bg-warning/10 text-warning', danger: 'bg-danger/10 text-danger' };
  // Older calls have no agent on them: a person-answered call counts for the number's first agent.
  const agentOf = (l: CommLog): string | undefined => l.agentId ?? (l.ai || l.ivr || l.allBusy ? undefined : numbers.find((x) => x.id === l.numberId)?.route.id);
  const byAgent = staff.filter((a) => !a.isAi).map((a) => {
    const mine = inbound.filter((l) => agentOf(l) === a.id);
    const ok = mine.filter((l) => l.status === 'completed');
    return { a, rang: mine.length, answered: ok.length, missed: mine.length - ok.length, avg: ok.length ? Math.round(ok.reduce((x, l) => x + (l.durationSec ?? 0), 0) / ok.length) : 0 };
  }).filter((r) => r.rang > 0).sort((x, y) => y.answered - x.answered);
  const byNumber = numbers.map((n) => {
    const mine = calls.filter((l) => l.numberId === n.id);
    const inn = mine.filter((l) => l.kind === 'call_in');
    return { n, calls: mine.length, missed: inn.filter((l) => l.status === 'missed').length, ai: mine.filter((l) => l.ai).length, cost: logs.filter((l) => l.numberId === n.id).reduce((a, l) => a + l.costUsd, 0) };
  }).filter((r) => r.calls > 0 || isLive(r.n));
  const th = 'text-start font-semibold px-3 py-2.5 whitespace-nowrap';
  const td = 'px-3 py-2.5 whitespace-nowrap tabular-nums';
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-small text-muted-light dark:text-muted-dark">أداء كل الأرقام والفريق في المكالمات.</p>
        <div className="inline-flex p-1 rounded-full bg-bg-light dark:bg-bg-dark border border-border-light dark:border-border-dark">
          {[7, 30, 90].map((d) => (
            <button key={d} type="button" onClick={() => setDays(d)} className={cn('h-8 px-3 rounded-full text-[12px] font-semibold', days === d ? 'bg-primary text-white' : 'text-muted-light dark:text-muted-dark')} style={days === d ? { color: '#fff' } : undefined}>آخر {d} يومًا</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {kpis.map(({ k, v, sub, Icon, tone }) => (
          <div key={k} className="rounded-xl border border-border-light dark:border-border-dark p-4 flex items-start gap-3">
            <span className={cn('h-10 w-10 rounded-lg flex items-center justify-center flex-shrink-0', toneCls[tone])}><Icon className="h-5 w-5" /></span>
            <div className="min-w-0">
              <p className="text-[12px] text-muted-light dark:text-muted-dark">{k}</p>
              <p className="text-[22px] leading-7 font-extrabold tabular-nums text-text-light dark:text-text-dark">{v}</p>
              <p className="text-[11.5px] text-muted-light dark:text-muted-dark mt-0.5 truncate">{sub}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div>
          <p className="font-bold mb-2">الموظفون</p>
          <div className="overflow-x-auto rounded-xl border border-border-light dark:border-border-dark">
            <table className="w-full text-small">
              <thead className="bg-bg-light dark:bg-bg-dark text-muted-light dark:text-muted-dark text-[12px]"><tr><th className={th}>الموظف</th><th className={th}>وردت إليه</th><th className={th}>ردّ</th><th className={th}>لم يرد</th><th className={th}>متوسط المكالمة</th></tr></thead>
              <tbody className="divide-y divide-border-light dark:divide-border-dark">
                {byAgent.length === 0 ? <tr><td colSpan={5} className="px-3 py-6 text-center text-muted-light dark:text-muted-dark">لا توجد مكالمات واردة في هذه الفترة.</td></tr> : byAgent.map((r) => (
                  <tr key={r.a.id}><td className="px-3 py-2.5 font-semibold">{r.a.name}</td><td className={td}>{r.rang}</td><td className={cn(td, 'text-success')}>{r.answered}</td><td className={cn(td, r.missed && 'text-danger')}>{r.missed}</td><td className={td}>{r.avg ? dur(r.avg) : '—'}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div>
          <p className="font-bold mb-2">الأرقام</p>
          <div className="overflow-x-auto rounded-xl border border-border-light dark:border-border-dark">
            <table className="w-full text-small">
              <thead className="bg-bg-light dark:bg-bg-dark text-muted-light dark:text-muted-dark text-[12px]"><tr><th className={th}>الرقم</th><th className={th}>المكالمات</th><th className={th}>الفائتة</th><th className={th}>رد المساعد</th><th className={th}>التكلفة</th></tr></thead>
              <tbody className="divide-y divide-border-light dark:divide-border-dark">
                {byNumber.map((r) => (
                  <tr key={r.n.id}><td className="px-3 py-2.5 whitespace-nowrap"><span className="inline-flex items-center gap-1.5"><Flag code={r.n.country} /> {r.n.label}</span></td><td className={td}>{r.calls}</td><td className={cn(td, r.missed && 'text-danger')}>{r.missed}</td><td className={td}>{r.ai}</td><td className={td}>{moneyExact(r.cost)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

/** First visit (no number yet): what the module is for, how it works in three steps, and what it costs. */
function NumbersWelcome({ canManage, onBuy }: { canManage: boolean; onBuy: () => void }): JSX.Element {
  const steps = [
    ['اشترِ رقمًا', 'اختر الدولة ونوع الرقم (محلي أو موبايل أو 800). بعض الدول تطلب مستندات قبل التفعيل.', ShoppingCart],
    ['حدّد مسار المكالمة', 'حدّد من يستقبل المكالمة أولًا: فريقك، أو قائمة صوتية، أو المساعد الصوتي، ثم من تُحوَّل إليه.', Workflow],
    ['اتصل واستقبل', 'من زر «مركز الاتصال» في هذه الصفحة، والمكالمات والرسائل تُسجَّل مع محادثاتك.', PhoneCall],
  ] as const;
  return (
    <div className="space-y-5">
      <NumbersBrief />
      <section className="rounded-card border border-border-light dark:border-border-dark p-5">
        <p className="text-body font-bold">ابدأ في 3 خطوات</p>
        <ol className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-4">
          {steps.map(([title, text, Icon], i) => (
            <li key={title} className="rounded-xl bg-bg-light dark:bg-bg-dark p-4">
              <div className="flex items-center gap-2">
                <span className="h-7 w-7 rounded-full bg-primary text-white text-[12px] font-bold flex items-center justify-center" style={{ color: '#fff' }}>{i + 1}</span>
                <Icon className="h-4 w-4 text-primary" />
              </div>
              <p className="text-small font-bold mt-2">{title}</p>
              <p className="text-[12px] text-muted-light dark:text-muted-dark mt-0.5 leading-relaxed">{text}</p>
            </li>
          ))}
        </ol>
        <div className="mt-4 rounded-xl border border-primary/20 bg-primary/[0.04] p-3 text-[12.5px] flex items-start gap-2">
          <Wallet className="h-4 w-4 text-primary flex-shrink-0 mt-0.5" />
          <span><b>التكلفة:</b> الاشتراك الشهري للرقم من بطاقتك، والمكالمات والرسائل من رصيد الرقم نفسه، فتعرف تكلفة كل خط وحده. والمكالمات الداخلية بين الزملاء اشتراك شهري اختياري.</span>
        </div>
        {canManage && <Button className="text-white mt-4" onClick={onBuy}><Plus className="h-4 w-4" /> اشترِ رقمك الأول</Button>}
      </section>
    </div>
  );
}

/** «اختر عميلًا»: search the saved contacts by name or number and put their phone on the keypad. */
function CustomerSearch({ onPick }: { onPick: (e164: string) => void }): JSX.Element {
  const contacts = useDataStore((s) => s.contacts);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const term = q.trim().toLowerCase();
  const digits = q.replace(/\D/g, '');
  const hits = !term ? [] : contacts
    .filter((c) => c.phone && c.phone.replace(/\D/g, '').length > 6)
    .filter((c) => c.name.toLowerCase().includes(term) || (digits.length >= 2 && c.phone.replace(/\D/g, '').includes(digits)))
    .slice(0, 6);
  return (
    <div className="relative">
      <Search className="h-4 w-4 absolute top-1/2 -translate-y-1/2 start-3 text-muted-light" />
      <input
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        placeholder="ابحث عن عميل بالاسم أو الرقم"
        aria-label="ابحث عن عميل"
        className="w-full h-10 rounded-xl border border-border-light dark:border-border-dark bg-transparent ps-9 pe-3 text-small outline-none focus:border-primary"
      />
      {open && term && (
        <div className="absolute z-30 inset-x-0 top-full mt-1 rounded-xl border border-border-light dark:border-border-dark bg-white dark:bg-surface-dark shadow-card-hover overflow-hidden">
          {hits.length === 0 ? (
            <p className="px-3 py-3 text-small text-muted-light dark:text-muted-dark">لا يوجد عميل بهذا الاسم أو الرقم.</p>
          ) : hits.map((c) => (
            <button
              key={c.id}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => { onPick(`+${c.phone.replace(/\D/g, '')}`); setQ(''); setOpen(false); }}
              className="w-full flex items-center justify-between gap-3 px-3 py-2 text-start hover:bg-bg-light dark:hover:bg-bg-dark"
            >
              <span className="text-small font-semibold truncate">{c.name}</span>
              <span className="text-[12px] text-muted-light dark:text-muted-dark tabular-nums flex-shrink-0" dir="ltr">{c.phone}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * «المكالمات الداخلية»: a monthly add-on paid in advance from the card. Off = nothing is charged and the
 * team doesn't see internal calls; switched off after paying, it keeps working to the end of the paid month.
 */
function InternalPlanModal({ open, onClose }: { open: boolean; onClose: () => void }): JSX.Element {
  const { on, paidUntil, resume, cancel } = useInternalPlanStore();
  const paid = useInternalPlanStore((s) => isPaid(s));
  const pay = usePay();
  const activate = useInternalPlanStore((s) => s.activate);
  const { confirm } = useConfirm();
  const showToast = useUIStore((s) => s.showToast);
  const price = moneyExact(INTERNAL_PLAN.monthlyUsd);
  const until = paidUntil ? formatDate(paidUntil) : '';
  const checked = on && paid;
  const flip = async (next: boolean): Promise<void> => {
    if (next) {
      if (paid) {
        resume();
        showToast('سيتجدد اشتراك المكالمات الداخلية تلقائيًا', 'success');
        return;
      }
      const ok = await confirm({ title: 'تفعيل المكالمات الداخلية', message: `يُخصم ${price} من بطاقتك الآن، ثم كل شهر مقدّمًا.`, confirmText: `ادفع ${price} وفعّل`, variant: 'success' });
      if (!ok) return;
      pay({ kind: 'internal', usd: INTERNAL_PLAN.monthlyUsd }, activate, 'تم تفعيل المكالمات الداخلية');
      return;
    }
    const ok = await confirm({ title: 'إيقاف المكالمات الداخلية', message: `تبقى تعمل حتى ${until}، ثم تتوقف ولا يُخصم شيء بعدها.`, confirmText: 'إيقاف التجديد', variant: 'warning' });
    if (!ok) return;
    cancel();
    showToast(`تعمل المكالمات الداخلية حتى ${until}`, 'info');
  };
  return (
    <Modal open={open} onClose={onClose} title="المكالمات الداخلية" size="sm">
      <div className="space-y-3">
        <p className="text-small text-muted-light dark:text-muted-dark">مكالمات صوتية بين موظفيك من المتصفح، من «مركز الاتصال» أو «اتصل بزميل» في قائمة الحساب.</p>
        <div className={cn('rounded-xl border p-4', checked ? 'border-success/40 bg-success/5' : 'border-border-light dark:border-border-dark')}>
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <span className="text-body font-bold">تفعيل المكالمات الداخلية</span>
            <Switch checked={checked} label="تفعيل المكالمات الداخلية" onChange={(v) => void flip(v)} />
          </label>
          <p className="text-[12.5px] text-muted-light dark:text-muted-dark mt-2 leading-relaxed">
            اشتراك شهري <b className="text-current tabular-nums">{price}</b> يُخصم من بطاقتك مقدّمًا ويتجدد تلقائيًا. لا يُخصم شيء من رصيد الأرقام. إذا فشل الدفع تتوقف المكالمات الداخلية.
          </p>
          {checked && <p className="text-[12px] font-semibold text-success mt-2">مفعّلة · التجديد القادم {until}</p>}
          {!on && paid && <p className="text-[12px] font-semibold text-warning mt-2">تعمل حتى {until}، ولن تتجدد.</p>}
        </div>
      </div>
    </Modal>
  );
}

/* ── الهاتف (الشريط العلوي) ─────────────────────────────────────────── */
const SOFT_TABS: [SoftphoneTab, string, typeof Grid3x3][] = [['keypad', 'لوحة المفاتيح', Grid3x3], ['log', 'السجل', History], ['team', 'الزملاء', Users]];

/**
 * «مركز الاتصال»: one dialer for the whole app, opened from the top bar or any «اتصال» button. Calls go out from
 * the number picked at the top and its balance pays; «الزملاء» are free browser-to-browser calls. Someone
 * without access to the numbers gets the colleagues only.
 */
export function SoftphoneDrawer(): JSX.Element {
  const { open, tab, numberId, to, busy, setTab, setNumber, close } = useSoftphoneStore();
  const numbers = useNumbersStore((s) => s.numbers);
  const canUse = usePermission().has('numbers.use');
  const callable = numbers.filter((n) => isLive(n) && n.caps.includes('voice'));
  const lines = canUse ? callable : [];
  const dest = to ? destOf(to)?.code : undefined;
  const from = lines.find((n) => n.id === numberId) ?? (dest ? lines.find((n) => n.country === dest) : undefined) ?? lines[0];
  const canInternal = useInternalCallsOn();
  const tabs = SOFT_TABS.filter(([k]) => (k === 'team' ? canInternal : lines.length > 0));
  const shown: SoftphoneTab = tabs.some(([k]) => k === tab) ? tab : tabs[0]?.[0] ?? 'keypad';
  return (
    <Drawer open={open} onClose={close} side="end" title="مركز الاتصال" description={busy ? 'مكالمة جارية — أنهِها لإغلاق اللوحة.' : canInternal ? 'اتصل من أرقامك، أو بزملائك.' : 'اتصل من أرقامك.'} width="w-full sm:w-[420px]">
      <div className="space-y-4">
        {tabs.length > 1 && (
          <div role="tablist" className={cn('grid border-b border-border-light dark:border-border-dark -mx-5 px-5', tabs.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
            {tabs.map(([k, l, Icon]) => (
              <button
                key={k}
                role="tab"
                type="button"
                aria-selected={shown === k}
                disabled={busy && k !== shown}
                onClick={() => setTab(k)}
                className={cn('h-10 -mb-px border-b-2 text-small font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40', shown === k ? 'border-primary text-primary' : 'border-transparent text-muted-light dark:text-muted-dark hover:text-current')}
              >
                <Icon className="h-4 w-4" /> {l}
              </button>
            ))}
          </div>
        )}
        {shown !== 'team' && from && (
          <label className="block">
            <span className="text-[12px] text-muted-light dark:text-muted-dark">الاتصال من</span>
            <div className="mt-1 relative">
              <span className="absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none"><Flag code={from.country} /></span>
              <select
                value={from.id}
                disabled={busy}
                onChange={(e) => setNumber(e.target.value)}
                className="w-full h-11 ps-11 pe-3 rounded-xl border border-border-light dark:border-border-dark bg-white dark:bg-surface-dark text-small font-semibold outline-none focus:border-primary disabled:opacity-60"
              >
                {lines.map((n) => <option key={n.id} value={n.id}>{ltr(n.e164)} · {n.label} · الرصيد {moneyExact(n.balance)}</option>)}
              </select>
            </div>
          </label>
        )}
        {shown === 'team'
          ? <InternalCallsCard bare />
          : from && <PhonePanel key={from.id} numberId={from.id} initialTo={to} tab={shown === 'log' ? 'log' : 'keypad'} onTab={(t) => setTab(t)} />}
      </div>
    </Drawer>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import * as FLAG_SVG from 'country-flag-icons/string/3x2';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bot,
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
  Lock,
  Info,
  ListTree,
  Voicemail as VoicemailIcon,
  Grid3x3,
  History,
  Delete,
  CalendarClock,
} from 'lucide-react';
import { Button, Card, Input, Modal, Select, Textarea, useConfirm } from '@components/ui';
import {
  CAP_LABEL,
  DOC_LABEL,
  NUMBERS_TOPUP,
  COUNTRIES_ARAB_FIRST,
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
  minMinuteUsd,
  STATUS_LABEL,
  TYPE_HINT,
  TYPE_LABEL,
  cardChargeOk,
  countryOf,
  destOf,
  rateTo,
  searchAvailable,
  smsParts,
  useNumbersStore,
  type DocKey,
  type NumberStatus,
  type CommLog,
  type NumberType,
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
import { clientCurrency, exactLocal, moneyExact, priceLocal } from '@/utils/aiBalance';
import { formatDate, formatTime } from '@/utils/format';
import { formatMoney } from '@/utils/money';
import { cn } from '@/utils/cn';
import { demoRecordingWav } from '@/utils/demoRecording';
import { URGENCY_LABEL, VOICE_SCENARIOS } from '@/utils/voiceScenarios';
import { useInboxStore } from '@/store/useInboxStore';
import { useIvrStore } from '@/store/useIvrStore';
import { NumberIvrTab } from '@/components/numbers/NumberIvrTab';
import { FeatureSwitch } from '@/components/numbers/FeatureSwitch';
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

const STATUS_TONE: Record<NumberStatus, string> = {
  active: 'bg-success/15 text-success',
  pending_docs: 'bg-warning/15 text-warning',
  in_review: 'bg-primary/10 text-primary',
  pending_payment: 'bg-warning/15 text-warning',
  suspended: 'bg-danger/10 text-danger',
};

/** «الأرقام والاتصالات» — the client's numbers; each one opens its own page (settings, balance, calls). */
type NumbersTab = 'mine' | 'buy';

export default function Numbers(): JSX.Element {
  const numbers = useNumbersStore((s) => s.numbers);
  const { has } = usePermission();
  const canManage = has('numbers.manage');
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  // «شراء رقم» is a tab, not a page: the URL keeps it (?tab=buy) so refresh and old links land on it.
  // With no number yet, buying is the only useful thing here, so it opens first.
  const asked = params.get('tab');
  const tab: NumbersTab = !canManage ? 'mine' : asked === 'buy' ? 'buy' : asked === 'mine' ? 'mine' : numbers.length === 0 ? 'buy' : 'mine';
  const setTab = (t: NumbersTab): void => {
    const next = new URLSearchParams(params);
    next.set('tab', t);
    setParams(next, { replace: true });
  };

  return (
    <div className="p-4 lg:p-6 page-fade space-y-5">
      <div>
        <h1 className="text-h1 font-bold">الأرقام والاتصالات</h1>
        <p className="text-body text-muted-light dark:text-muted-dark mt-1">أرقام هاتف لشركتك في أي دولة، تتصل وترسل منها وترد على عملائك من Qhub.</p>
      </div>

      {canManage && (
        <div role="tablist" aria-label="الأرقام" className="flex items-center gap-1 border-b border-border-light dark:border-border-dark overflow-x-auto">
          {([
            ['mine', 'أرقامي', Phone, numbers.length],
            ['buy', 'شراء رقم', Plus, null],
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
        <>
          <NumbersBrief />
          <BuyNumbersPanel />
        </>
      ) : (
        <Card>
          <div className="p-5">
            <MyNumbers canManage={canManage} onBuy={() => setTab('buy')} />
          </div>
        </Card>
      )}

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
    if (n.forwardTo) return `تحويل إلى ${n.forwardTo}`;
    const agent = agents.find((a) => a.id === n.route.id);
    const dept = departments.find((d) => d.id === n.route.departmentId);
    const person = agent ? `${agent.name}${dept ? ` · ${dept.name}` : ''}` : dept ? `قسم ${dept.name}` : 'لم يُحدَّد موظف';
    if (n.route.kind === 'ivr') {
      const m = menus.find((x) => x.id === n.route.menuId);
      return `القائمة الصوتية «${m?.name ?? '—'}»${m?.active === false ? ' — متوقفة، ترن عند الموظف' : ''}`;
    }
    if (n.route.kind === 'ai') return 'المساعد الصوتي (AI)';
    return person;
  };
}

const StatusBadge = ({ status }: { status: NumberStatus }): JSX.Element => (
  <span className={cn('px-2 py-0.5 rounded-full text-[11.5px] font-semibold whitespace-nowrap', STATUS_TONE[status])}>{STATUS_LABEL[status]}</span>
);

/* ── أرقامي ─────────────────────────────────────────────────────────── */
function MyNumbers({ canManage, onBuy }: { canManage: boolean; onBuy: () => void }): JSX.Element {
  const numbers = useNumbersStore((s) => s.numbers);
  const routeLabel = useRouteLabel();
  const navigate = useNavigate();
  if (numbers.length === 0) {
    return (
      <div className="py-12 text-center">
        <Globe2 className="h-8 w-8 mx-auto text-muted-light dark:text-muted-dark" />
        <p className="text-body font-semibold mt-3">لم تشترِ أي رقم بعد</p>
        {canManage && <Button className="text-white mt-4" onClick={onBuy}><Plus className="h-4 w-4" /> شراء رقم</Button>}
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-border-light dark:border-border-dark">
      <table className="w-full text-small">
        <thead className="bg-bg-light dark:bg-bg-dark text-muted-light dark:text-muted-dark">
          <tr>
            {['الرقم', 'الدولة والنوع', 'الحالة', 'من يرد', 'رصيد الرقم', 'التجديد', ''].map((h, i) => <th key={i} className="text-start font-medium px-3 py-2.5 whitespace-nowrap">{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-border-light dark:divide-border-dark">
          {numbers.map((n) => {
            const c = countryOf(n.country);
            const low = n.status === 'active' && n.balance < minMinuteUsd();
            return (
              <tr key={n.id} onClick={() => navigate(`/numbers/${n.id}`)} className="cursor-pointer hover:bg-primary/[0.04] transition-colors">
                <td className="px-3 py-3">
                  <span className="flex items-center gap-3">
                    <span className="h-9 w-9 rounded-lg bg-bg-light dark:bg-bg-dark flex items-center justify-center flex-shrink-0"><Flag code={c?.code} /></span>
                    <span className="min-w-0">
                      <b className="text-body block whitespace-nowrap"><Ltr>{n.e164}</Ltr></b>
                      <span className="text-[12px] text-muted-light dark:text-muted-dark truncate block max-w-[14rem]">{n.label}</span>
                    </span>
                  </span>
                </td>
                <td className="px-3 py-3 whitespace-nowrap">{c?.nameAr} · {TYPE_LABEL[n.type]}</td>
                <td className="px-3 py-3"><StatusBadge status={n.status} /></td>
                <td className="px-3 py-3 max-w-[16rem]">
                  <span className="inline-flex items-center gap-1.5">
                    {n.route.kind === 'ai' ? <Bot className="h-4 w-4 text-violet-600 flex-shrink-0" /> : n.route.kind === 'ivr' ? <ListTree className="h-4 w-4 text-amber-600 flex-shrink-0" /> : <Phone className="h-4 w-4 text-primary flex-shrink-0" />}
                    <span className="line-clamp-2">{routeLabel(n)}</span>
                  </span>
                </td>
                <td className={cn('px-3 py-3 whitespace-nowrap font-semibold tabular-nums', low && 'text-danger')}>
                  {moneyExact(n.balance)}
                  {low && <span className="block text-[11px] font-medium">لا يكفي لدقيقة</span>}
                </td>
                <td className={cn('px-3 py-3 whitespace-nowrap', n.status === 'suspended' && 'text-danger')}>
                  {!n.renewsAt ? '—' : n.status === 'suspended' ? (
                    <span className="flex flex-col items-start gap-0.5">
                      <span className="font-semibold">فشل الدفع</span>
                      {canManage && (
                        <button
                          type="button"
                          onClick={(e) => {
                            // the row opens the number; this link goes straight to paying its monthly fee
                            e.stopPropagation();
                            navigate('/numbers/checkout', { state: { order: { kind: 'pay', usd: n.monthlyUsd, numberId: n.id, e164: n.e164, renewal: true }, declined: true } });
                          }}
                          className="text-[12px] font-bold text-primary hover:underline"
                        >
                          ادفع الآن
                        </button>
                      )}
                    </span>
                  ) : formatDate(n.renewsAt)}
                </td>
                <td className="px-3 py-3 whitespace-nowrap">
                  <span className="text-small font-semibold text-primary inline-flex items-center gap-1">إدارة <ArrowLeft className="h-3.5 w-3.5" /></span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function IconAction({ label, onClick, children, disabled }: { label: string; onClick: () => void; children: React.ReactNode; disabled?: boolean }): JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="h-9 w-9 rounded-full border border-border-light dark:border-border-dark inline-flex items-center justify-center text-muted-light dark:text-muted-dark hover:text-primary hover:border-primary/40 hover:bg-primary/5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:text-muted-light disabled:hover:border-border-light disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

/**
 * A call reaching one of the client's numbers. It rings in the browser of whoever the number routes to
 * (the agent, or the first free agent of the department / team); unanswered it's logged as missed.
 */
function IncomingCall({ n, answerer, onClose }: { n: OwnedNumber; answerer: string; onClose: () => void }): JSX.Element {
  const logIncoming = useNumbersStore((s) => s.logIncoming);
  const showToast = useUIStore((s) => s.showToast);
  const [from] = useState(() => (n.country === 'GB' ? '+447911123456' : n.country === 'US' ? '+12125550188' : '+96891234567'));
  const [secs, setSecs] = useState<number | null>(null);
  const timer = useRef<number>();
  useEffect(() => () => window.clearInterval(timer.current), []);
  const answer = (): void => {
    setSecs(0);
    timer.current = window.setInterval(() => setSecs((x) => (x === null ? null : x + 1)), 1000);
  };
  const finish = (answered: boolean): void => {
    window.clearInterval(timer.current);
    logIncoming(n.id, from, answered ? Math.max(1, secs ?? 1) : null);
    showToast(answered ? 'انتهت المكالمة — سُجّلت في «المكالمات والرسائل»' : 'سُجّلت كمكالمة فائتة', answered ? 'success' : 'info');
    onClose();
  };
  return (
    <Modal open onClose={() => undefined} title="مكالمة واردة" size="sm">
      <div className="text-center space-y-3">
        <span className="mx-auto h-16 w-16 rounded-full bg-success/15 text-success flex items-center justify-center"><PhoneIncoming className="h-8 w-8" /></span>
        <p className="text-h2 font-bold"><Ltr>{from}</Ltr></p>
        <p className="text-small text-muted-light dark:text-muted-dark">على رقمك <Ltr>{n.e164}</Ltr> · {n.label}</p>
        <p className="text-small">ترن عند: <b>{answerer}</b></p>
        {secs === null ? (
          <div className="grid grid-cols-2 gap-2 pt-2">
            <Button variant="danger" onClick={() => finish(false)}><PhoneOff className="h-4 w-4" /> رفض</Button>
            <Button variant="success" onClick={answer}><Phone className="h-4 w-4" /> رد</Button>
          </div>
        ) : (
          <>
            <p className="text-[32px] font-extrabold tabular-nums">{dur(secs)}</p>
            <Button variant="danger" className="w-full" onClick={() => finish(true)}><PhoneOff className="h-4 w-4" /> إنهاء المكالمة</Button>
          </>
        )}
        <p className="text-[11.5px] text-muted-light dark:text-muted-dark">تجربة: في النظام الفعلي ترن المكالمة في متصفح الموظف المسؤول، وتُسجَّل على جهة الاتصال.</p>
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

/** «شراء رقم» — a table of numbers on offer, filtered by country (Arab first), type and digits. */
/** The old /numbers/buy page is now a tab of /numbers. */
export function NumbersBuyPage(): JSX.Element {
  return <Navigate to="/numbers?tab=buy" replace />;
}

function BuyNumbersPanel(): JSX.Element {
  const navigate = useNavigate();
  const docs = useNumbersStore((s) => s.docs);
  const owned = useNumbersStore((s) => s.numbers);
  const [country, setCountry] = useState('');
  const [type, setType] = useState<NumberType | ''>('');
  const [contains, setContains] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [pick, setPick] = useState<Avail | null>(null);
  const digits = contains.replace(/\D/g, '');
  const rows = useMemo(() => availableRows(country, type, digits).filter((r) => !owned.some((n) => n.e164 === r.e164)), [country, type, digits, owned]);
  useEffect(() => setLimit(PAGE), [country, type, digits]);
  const cur = country ? countryOf(country) : undefined;
  const docsCell = (c: NumberCountry): JSX.Element => {
    if (c.docs.length === 0) return <span className="text-success font-medium">لا يحتاج</span>;
    const st = docs[c.code]?.status;
    if (st === 'approved') return <span className="text-success font-medium inline-flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5" /> معتمدة</span>;
    if (st === 'in_review') return <span className="text-primary font-medium">قيد المراجعة</span>;
    return <span className="text-warning font-medium" title={c.docs.map((d) => DOC_LABEL[d]).join('، ')}>مطلوبة ({c.docs.length})</span>;
  };

  return (
    <div className="space-y-5">
      <Card className="p-4 lg:p-5 space-y-4">
        <p className="text-small text-muted-light dark:text-muted-dark">اختر الرقم المناسب من الجدول. الرسوم الشهرية تُدفع من بطاقتك، والمكالمات والرسائل من رصيد الرقم نفسه.</p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <CountryPicker value={country} onChange={setCountry} allowAll />
          <Select label="نوع الرقم" value={type} onChange={(e) => setType(e.target.value as NumberType | '')}>
            <option value="">كل الأنواع</option>
            {ALL_TYPES.map((tp) => {
              const on = !cur || cur.offers.some((o) => o.type === tp);
              return (
                <option key={tp} value={tp} disabled={!on}>
                  {TYPE_LABEL[tp]}{on ? '' : ` — غير متاح في ${cur?.nameAr}`}
                </option>
              );
            })}
          </Select>
          <Input label="يحتوي على الأرقام" dir="ltr" inputMode="numeric" placeholder="مثال: 555" value={contains} onChange={(e) => setContains(e.target.value)} />
        </div>
        {type && <p className="text-[12px] text-muted-light dark:text-muted-dark -mt-1">{TYPE_HINT[type]}</p>}
        {cur && cur.offers.length > 0 && (
          <div className="rounded-xl border border-border-light dark:border-border-dark bg-bg-light/60 dark:bg-bg-dark/60 px-4 py-3 flex flex-wrap gap-x-6 gap-y-1 text-small">
            <span><span className="text-muted-light dark:text-muted-dark">الدقيقة الواردة:</span> <b>{rateMoney(cur.inboundPerMinUsd)}</b></span>
            <span><span className="text-muted-light dark:text-muted-dark">المكالمة الصادرة:</span> <b>حسب الدولة المتصل بها</b></span>
            <span><span className="text-muted-light dark:text-muted-dark">المستندات:</span> <b>{cur.docs.length ? cur.docs.map((d) => DOC_LABEL[d]).join('، ') : 'لا يحتاج'}</b></span>
          </div>
        )}

        {cur && cur.offers.length === 0 ? (
          <p className="text-small text-muted-light dark:text-muted-dark py-10 text-center">الأرقام في {cur.nameAr} غير متاحة حاليًا.</p>
        ) : rows.length === 0 ? (
          <p className="text-small text-muted-light dark:text-muted-dark py-10 text-center">لا توجد أرقام بهذا البحث — جرّب أرقامًا أخرى أو دولة أخرى.</p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-xl border border-border-light dark:border-border-dark">
              <table className="w-full text-small">
                <thead className="bg-bg-light dark:bg-bg-dark text-muted-light dark:text-muted-dark">
                  <tr>
                    {['الرقم', 'الدولة', 'النوع', 'يدعم', 'الرسوم الشهرية', 'المستندات', ''].map((h, i) => <th key={i} className="text-start font-medium px-3 py-2.5 whitespace-nowrap">{h}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-light dark:divide-border-dark">
                  {rows.slice(0, limit).map((r) => (
                    <tr key={r.e164} className="hover:bg-primary/[0.03]">
                      <td className="px-3 py-2.5 whitespace-nowrap"><b className="text-body"><Ltr>{r.e164}</Ltr></b></td>
                      <td className="px-3 py-2.5 whitespace-nowrap"><span className="inline-flex items-center gap-2"><Flag code={r.country.code} /> {r.country.nameAr}</span></td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{TYPE_LABEL[r.offer.type]}</td>
                      <td className="px-3 py-2.5">
                        <span className="flex flex-wrap gap-1">
                          {r.offer.caps.map((cap) => <span key={cap} className="text-[11px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary whitespace-nowrap">{CAP_LABEL[cap]}</span>)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap font-semibold">{moneyExact(r.offer.monthlyUsd)}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{docsCell(r.country)}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-end">
                        <Button size="sm" className="text-white" onClick={() => setPick(r)}>شراء</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between gap-3 flex-wrap text-small text-muted-light dark:text-muted-dark">
              <span>يعرض {Math.min(limit, rows.length)} من {rows.length} رقمًا{country ? '' : ' — اختر دولة لعرض أرقام أكثر منها'}</span>
              {rows.length > limit && <Button size="sm" variant="secondary" onClick={() => setLimit((l) => l + PAGE)}>عرض المزيد</Button>}
            </div>
          </>
        )}
      </Card>

      <BuyConfirmModal
        pick={pick}
        onClose={() => setPick(null)}
        onBought={(id, needsDocs) => navigate(`/numbers/${id}${needsDocs ? '?docs=1' : ''}`)}
      />
    </div>
  );
}

/** Confirm a number from the table: who answers it, recording, then pay (or reserve while documents are reviewed). */
function BuyConfirmModal({ pick, onClose, onBought }: { pick: Avail | null; onClose: () => void; onBought: (id: string, needsDocs: boolean) => void }): JSX.Element {
  const buy = useNumbersStore((s) => s.buy);
  const docs = useNumbersStore((s) => s.docs);
  const showToast = useUIStore((s) => s.showToast);
  const pay = usePay();
  const [answer, setAnswer] = useState<AnswerState>(() => defaultAnswer());
  const [record, setRecord] = useState(false);
  useEffect(() => {
    if (!pick) return;
    setAnswer(defaultAnswer());
    setRecord(false);
  }, [pick?.e164]); // eslint-disable-line react-hooks/exhaustive-deps
  const c = pick?.country;
  const offer = pick?.offer;
  const docState = c ? docs[c.code]?.status ?? 'none' : 'none';
  const needsDocs = !!c && c.docs.length > 0 && docState !== 'approved';
  const voice = !!offer?.caps.includes('voice');
  const doBuy = (): void => {
    if (!pick || !c || !offer) return;
    const route = routeFor(answer, voice);
    onClose();
    // Documents first: the number is reserved free and paid for once they're approved.
    if (needsDocs) {
      const res = buy(c.code, offer.type, pick.e164, { paid: false, route, record });
      if (res.error || !res.id) return showToast(res.error ?? 'تعذّر الحجز', 'error');
      showToast('تم حجز الرقم — ارفع المستندات، وبعد اعتمادها تدفع الشهر الأول ويتفعّل', 'success');
      return onBought(res.id, docState !== 'in_review');
    }
    pay(
      { kind: 'buy', usd: offer.monthlyUsd, country: c.code, type: offer.type, e164: pick.e164, route, record },
      () => {
        const res = buy(c.code, offer.type, pick.e164, { paid: true, route, record });
        if (res.error || !res.id) showToast(res.error ?? 'تعذّر الشراء', 'error');
        else onBought(res.id, false);
      },
      `تم شراء ${pick.e164} وتفعيله`,
    );
  };
  return (
    <Modal
      open={!!pick}
      onClose={onClose}
      title="تأكيد شراء الرقم"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>إلغاء</Button>
          <Button className="text-white" onClick={doBuy}>{needsDocs ? 'احجز الرقم' : offer ? `ادفع ${moneyExact(offer.monthlyUsd)}` : 'ادفع'}</Button>
        </>
      }
    >
      {pick && c && offer && (
        <div className="space-y-4 text-small">
          <div className="rounded-card border border-border-light dark:border-border-dark divide-y divide-border-light dark:divide-border-dark">
            <Row k="الرقم" v={<span className="inline-flex items-center gap-2"><Flag code={c.code} /><Ltr>{pick.e164}</Ltr></span>} />
            <Row k="الدولة والنوع" v={`${c.nameAr} · ${TYPE_LABEL[offer.type]}`} />
            <Row k="الرسوم الشهرية" v={`${moneyExact(offer.monthlyUsd)} / شهر`} />
            <Row k="التجديد" v="شهريًا من بطاقتك" />
          </div>
          {c.docs.length > 0 && (
            <div className={cn('rounded-xl border p-3 flex items-start gap-2', docState === 'approved' ? 'border-success/30 bg-success/5' : 'border-warning/40 bg-warning/5')}>
              <ShieldCheck className={cn('h-4 w-4 mt-0.5 flex-shrink-0', docState === 'approved' ? 'text-success' : 'text-warning')} />
              <span>
                {docState === 'approved'
                  ? `مستنداتك لـ${c.nameAr} معتمدة — الرقم يتفعّل فور الدفع.`
                  : docState === 'in_review'
                    ? `مستنداتك لـ${c.nameAr} قيد المراجعة — تدفع الشهر الأول بعد الموافقة.`
                    : `تطلب ${c.nameAr}: ${c.docs.map((d) => DOC_LABEL[d]).join('، ')}. لن يُخصم شيء الآن — تحجز الرقم وترفع المستندات، وبعد اعتمادها تدفع الشهر الأول ويتفعّل.`}
              </span>
            </div>
          )}
          {!needsDocs && <p className="text-muted-light dark:text-muted-dark">يُدفع الشهر الأول الآن من بطاقتك المحفوظة، أو عبر Paymob لو لا توجد بطاقة. ويبدأ رصيد الرقم من صفر، فاشحنه من صفحة الرقم.</p>}
          <AnswerSettings value={answer} onChange={setAnswer} voice={voice} />
          {voice && <RecordToggle checked={record} onChange={setRecord} />}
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

/* ── المستندات ──────────────────────────────────────────────────────── */
function DocsModal({ country, onClose }: { country: string | null; onClose: () => void }): JSX.Element {
  const submitDocs = useNumbersStore((s) => s.submitDocs);
  const showToast = useUIStore((s) => s.showToast);
  const c = country ? countryOf(country) : undefined;
  const [files, setFiles] = useState<Partial<Record<DocKey, string>>>({});
  useEffect(() => setFiles({}), [country]);
  const complete = !!c && c.docs.every((d) => files[d]);
  return (
    <Modal
      open={!!c}
      onClose={onClose}
      title={`مستندات ${c?.nameAr ?? ''}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>لاحقًا</Button>
          <Button
            className="text-white"
            disabled={!complete}
            onClick={() => {
              if (!country) return;
              submitDocs(country, files);
              showToast('تم إرسال المستندات للمراجعة — يتفعّل الرقم تلقائيًا بعد الموافقة', 'success');
              onClose();
            }}
          >
            إرسال للمراجعة
          </Button>
        </>
      }
    >
      {c && (
        <div className="space-y-4">
          <p className="text-small text-muted-light dark:text-muted-dark">الجهة المنظِّمة في {c.nameAr} تطلب مستندات شركتك قبل تفعيل الرقم. تُرفع مرة واحدة وتُستخدم لكل أرقامك في الدولة نفسها.</p>
          {c.docs.map((d) => (
            <label key={d} className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-border-light dark:border-border-dark p-3 cursor-pointer hover:border-primary/50">
              <span className="min-w-0">
                <span className="block text-body font-semibold">{DOC_LABEL[d]}</span>
                <span className="block text-[12px] text-muted-light dark:text-muted-dark truncate">{files[d] ?? 'PDF أو صورة — حتى 10MB'}</span>
              </span>
              {files[d] ? <Check className="h-5 w-5 text-success flex-shrink-0" /> : <FileUp className="h-5 w-5 text-primary flex-shrink-0" />}
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  if (f.size > 10 * 1024 * 1024) return showToast('الملف أكبر من 10MB', 'error');
                  setFiles((x) => ({ ...x, [d]: f.name }));
                }}
              />
            </label>
          ))}
        </div>
      )}
    </Modal>
  );
}

/* ── إعدادات الرقم ──────────────────────────────────────────────────── */
/** «تسجيل المكالمات» with what it costs once it's on. */
function RecordToggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }): JSX.Element {
  return (
    <div className="rounded-xl border border-border-light dark:border-border-dark">
      <label className="flex items-center justify-between gap-3 p-3 cursor-pointer">
        <span>
          <span className="block text-body font-semibold">تسجيل المكالمات</span>
          <span className="block text-[12px] text-muted-light dark:text-muted-dark">تسجيل كل مكالمة يتم الرد عليها، الواردة والصادرة</span>
        </span>
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 accent-primary" />
      </label>
      {checked && (
        <ul className="border-t border-border-light dark:border-border-dark px-3 py-2.5 space-y-1.5 text-[12px] text-muted-light dark:text-muted-dark list-disc ps-7">
          <li>تكلفة التسجيل <b className="text-text-light dark:text-text-dark">{rateMoney(RECORDING.perMinUsd)} / دقيقة</b> من مدة كل مكالمة مسجّلة.</li>
          <li>تُخصم من رصيد الاتصالات بعد كل مكالمة مع تكلفة المكالمة: المجموع = تكلفة المكالمة + تكلفة التسجيل.</li>
          <li>المكالمات الفائتة لا تُسجَّل ولا تُحتسب.</li>
          <li>يُحفظ التسجيل {RECORDING.retentionDays} يومًا، ثم يُحذف تلقائيًا.</li>
          <li>يسمع الطرف الآخر في بداية المكالمة: «هذه المكالمة مسجّلة لأغراض الجودة».</li>
        </ul>
      )}
    </div>
  );
}

/** A number's settings, on its own page. */
function NumberSettingsForm({ n }: { n: OwnedNumber }): JSX.Element {
  const update = useNumbersStore((s) => s.update);
  const release = useNumbersStore((s) => s.release);
  const showToast = useUIStore((s) => s.showToast);
  const navigate = useNavigate();
  const { confirm } = useConfirm();
  const voice = n.caps.includes('voice');
  const [label, setLabel] = useState(n.label);
  const [answer, setAnswer] = useState<AnswerState>(() => answerFromRoute(n));
  const [forward, setForward] = useState(n.forwardTo ?? '');
  const [autoRenew, setAutoRenew] = useState(n.autoRenew);
  const [record, setRecord] = useState(!!n.record);

  const save = (): void => {
    if (forward && !/^\+\d{8,15}$/.test(forward.replace(/\s/g, ''))) return showToast('رقم التحويل لازم يكون بالصيغة الدولية، مثل +9689xxxxxxx', 'error');
    if (!answer.agentId) return showToast('اختر موظفًا من القسم', 'error');
    update(n.id, { label: label.trim() || n.label, route: { ...n.route, id: answer.agentId, departmentId: answer.departmentId || undefined }, forwardTo: forward.replace(/\s/g, '') || undefined, autoRenew, record });
    showToast('تم حفظ إعدادات الرقم', 'success');
  };
  const doRelease = async (): Promise<void> => {
    const ok = await confirm({
      title: 'إلغاء الرقم؟',
      message: `سيتوقف ${n.e164} فورًا ويرجع للمزوّد، ولا يمكن استرجاعه لاحقًا. لا يُسترد ما تبقّى من رسوم الشهر ولا رصيد الرقم.`,
      variant: 'danger',
      confirmText: 'نعم، إلغاء الرقم',
    });
    if (!ok) return;
    release(n.id);
    showToast('تم إلغاء الرقم', 'success');
    navigate('/numbers');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-6 gap-y-4">
      <div className="space-y-4">
        <Input label="اسم الرقم" value={label} onChange={(e) => setLabel(e.target.value)} />
        <AnswerSettings value={answer} onChange={setAnswer} />
      </div>
      <div className="space-y-4">
        <Input label="تحويل المكالمات إلى رقم آخر (اختياري)" value={forward} dir="ltr" placeholder="+9689xxxxxxx" onChange={(e) => setForward(e.target.value)} tip="لو حددت رقمًا، تُحوَّل المكالمات الواردة إليه بدل الفريق، وتُحسب دقائق التحويل كمكالمة صادرة من رصيد الرقم." />
        <label className="flex items-center justify-between gap-3 rounded-xl border border-border-light dark:border-border-dark p-3 cursor-pointer">
          <span>
            <span className="block text-body font-semibold">تجديد تلقائي</span>
            <span className="block text-[12px] text-muted-light dark:text-muted-dark">يُدفع {moneyExact(n.monthlyUsd)} من بطاقتك كل شهر</span>
          </span>
          <input type="checkbox" checked={autoRenew} onChange={(e) => setAutoRenew(e.target.checked)} className="h-5 w-5 accent-primary" />
        </label>
        {voice && <RecordToggle checked={record} onChange={setRecord} />}
      </div>
      <div className="lg:col-span-2 flex items-center justify-between gap-2 pt-4 border-t border-border-light dark:border-border-dark">
        <Button className="text-white" onClick={save}><Check className="h-4 w-4" /> حفظ</Button>
        <Button variant="ghost" className="text-danger" onClick={() => void doRelease()}>إلغاء الرقم</Button>
      </div>
    </div>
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
  const fromNum = useNumbersStore((s) => s.numbers.find((n) => n.id === numberId && n.status === 'active'));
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
              {dest ? dest.nameAr : 'دولة أخرى'} · {international ? 'مكالمة دولية' : 'داخل الدولة'}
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

/* ── لوحة الاتصال ───────────────────────────────────────────────────── */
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
function PhoneModal({ numberId, initialTo, onClose }: { numberId: string; initialTo?: string; onClose: () => void }): JSX.Element {
  const fromNum = useNumbersStore((s) => s.numbers.find((n) => n.id === numberId));
  const allLogs = useNumbersStore((s) => s.logs);
  const logCall = useNumbersStore((s) => s.logCall);
  const logUnconnected = useNumbersStore((s) => s.logUnconnected);
  const setBalanceAlert = useNumbersStore((s) => s.setBalanceAlert);
  const showToast = useUIStore((s) => s.showToast);
  const [tab, setTab] = useState<PhoneTab>('keypad');
  const [filter, setFilter] = useState<CallFilter>('all');
  const [to, setTo] = useState(initialTo ?? '');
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
      showToast('أُلغيت المكالمة قبل الرد — بلا تكلفة', 'info');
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
    if (fromNum.status !== 'active') return showToast('الرقم غير مفعّل', 'error');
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

  return (
    <Modal open onClose={() => (busy ? undefined : onClose())} title="اتصال" size="sm">
      <div className="space-y-4">
        <div role="tablist" className="grid grid-cols-2 p-1 rounded-full bg-bg-light dark:bg-bg-dark border border-border-light dark:border-border-dark">
          {([['keypad', 'لوحة المفاتيح', Grid3x3], ['log', 'سجل المكالمات', History]] as const).map(([k, l, Icon]) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              type="button"
              onClick={() => setTab(k)}
              className={cn('h-9 rounded-full text-small font-semibold inline-flex items-center justify-center gap-1.5', tab === k ? 'bg-primary text-white' : 'text-muted-light dark:text-muted-dark')}
              style={tab === k ? { color: '#fff' } : undefined}
            >
              <Icon className="h-4 w-4" /> {l}
            </button>
          ))}
        </div>

        {fromNum && (
          <div className="rounded-xl border border-border-light dark:border-border-dark px-3 py-2 flex items-center justify-between gap-3 text-small">
            <span className="inline-flex items-center gap-2"><Flag code={fromNum.country} /> من <b><Ltr>{fromNum.e164}</Ltr></b></span>
            <span className="text-muted-light dark:text-muted-dark">الرصيد <b className="tabular-nums text-text-light dark:text-text-dark">{moneyExact(fromNum.balance)}</b></span>
          </div>
        )}

        {tab === 'keypad' ? (
          <div className="space-y-3">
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
                        <p className="text-small font-semibold"><Ltr>{l.peer}</Ltr></p>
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
    </Modal>
  );
}

/* ── شحن الرصيد ─────────────────────────────────────────────────────── */
/** Top up one number's balance (and its auto top-up). */
function TopUpModal({ numberId, open, onClose, autoPreset = false }: { numberId: string; open: boolean; onClose: () => void; autoPreset?: boolean }): JSX.Element {
  const topUp = useNumbersStore((s) => s.topUp);
  const num = useNumbersStore((s) => s.numbers.find((n) => n.id === numberId));
  const auto = num?.autoRecharge ?? { on: false, amountUsd: 10 };
  const setAuto = useNumbersStore((s) => s.setAutoRecharge);
  const showToast = useUIStore((s) => s.showToast);
  const card = usePaymentMethodsStore((s) => s.cards.find((c) => c.isDefault) ?? s.cards[0] ?? null);
  const c = clientCurrency();
  const [pick, setPick] = useState<number | 'custom' | null>(null);
  const [custom, setCustom] = useState('');
  const [autoOn, setAutoOn] = useState(auto.on);
  useEffect(() => {
    if (open) {
      setPick(null);
      setCustom('');
      setAutoOn(auto.on || autoPreset);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const min = priceLocal(NUMBERS_TOPUP.minUsd, c);
  const max = priceLocal(NUMBERS_TOPUP.maxUsd, c);
  const n = Number(custom);
  const customErr = pick === 'custom' && custom !== '' && (!Number.isFinite(n) || n < min || n > max);
  const usd = pick === 'custom' ? (Number.isFinite(n) && n >= min && n <= max ? n / c.rate : null) : pick;

  const payFlow = usePay();
  const pay = (): void => {
    if (usd === null) return showToast(`المبلغ لازم يكون بين ${formatMoney(min, c.code)} و ${formatMoney(max, c.code)}`, 'error');
    const amount = Math.round(usd * 100) / 100;
    setAuto(numberId, { ...auto, on: autoOn });
    onClose();
    payFlow({ kind: 'topup', usd: amount, numberId, e164: num?.e164 ?? '' }, () => topUp(numberId, amount, `شحن رصيد — ${card ? cardLabel(card) : 'بطاقة'}`), 'تم شحن رصيد الرقم');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`شحن رصيد الرقم ${num?.e164 ?? ''}`}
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
              <span className="block text-h3 font-extrabold tabular-nums">{formatMoney(priceLocal(p, c), c.code)}</span>
            </button>
          ))}
        </div>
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
              {customErr && <p className="text-[12px] text-danger mt-1">المبلغ لازم يكون بين {formatMoney(min, c.code)} و {formatMoney(max, c.code)}</p>}
            </div>
          )}
        </div>
        <label className="flex items-center justify-between gap-3 rounded-xl border border-border-light dark:border-border-dark p-3">
          <span>
            <span className="block text-body font-semibold">شحن تلقائي</span>
            <span className="block text-[12px] text-muted-light dark:text-muted-dark">
              عند نفاد الرصيد (لا يكفي لدقيقة اتصال) يُشحن {moneyExact(auto.amountUsd)} من {card ? cardLabel(card) : 'بطاقتك'}
            </span>
          </span>
          <input type="checkbox" checked={autoOn} onChange={(e) => setAutoOn(e.target.checked)} className="h-5 w-5 accent-primary" />
        </label>
        <p className="text-[12px] text-muted-light dark:text-muted-dark">الرصيد لهذا الرقم فقط: مكالماته ورسائله وتسجيلاته ودقائق المساعد الصوتي عليه. يُدفع من بطاقتك المحفوظة، أو عبر Paymob لو لا توجد بطاقة.</p>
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

type LogFilter = 'all' | 'call' | 'ai' | 'sms' | 'voicemail';

/** One number's calls, texts and voicemails. */
function Logs({ numberId, kind, onKind, canUse, canManage, onRedial }: { numberId: string; kind: LogFilter; onKind: (k: LogFilter) => void; canUse: boolean; canManage: boolean; onRedial: (to: string, mode: 'call' | 'sms') => void }): JSX.Element {
  const allLogs = useNumbersStore((s) => s.logs);
  const own = useNumbersStore((s) => s.numbers.find((n) => n.id === numberId));
  const logs = useMemo(() => allLogs.filter((l) => l.numberId === numberId), [allLogs, numberId]);
  const sms = !!own?.caps.includes('sms');
  const live = own?.status === 'active';
  const departments = useDataStore((s) => s.departments);
  const [details, setDetails] = useState<string | null>(null);
  const [vm, setVm] = useState<CommLog | null>(null);
  const list = useMemo(() => logs.filter((l) => kind === 'all' || (kind === 'voicemail' ? !!l.voicemail : kind === 'ai' ? !!l.ai : l.kind.startsWith(kind))), [logs, kind]);
  return (
    <div className="space-y-3">
      <select value={kind} onChange={(e) => onKind(e.target.value as LogFilter)} aria-label="النوع" className="h-10 px-3 rounded-input border border-border-light dark:border-border-dark bg-white dark:bg-surface-dark text-body">
        <option value="all">الكل</option>
        <option value="call">المكالمات</option>
        <option value="ai">المساعد الصوتي</option>
        <option value="voicemail">البريد الصوتي</option>
        <option value="sms">الرسائل</option>
      </select>
      {list.length === 0 ? (
        <p className="text-small text-muted-light dark:text-muted-dark py-8 text-center">لا يوجد سجل بعد.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border-light dark:border-border-dark">
          <table className="w-full text-small">
            <thead className="bg-bg-light dark:bg-bg-dark text-muted-light dark:text-muted-dark">
              <tr>
                {['النوع', 'من / إلى', 'المدة', 'التكلفة', 'الوقت', 'التسجيل', ...(canUse ? [''] : [])].map((h, i) => <th key={i} className="text-start font-medium px-3 py-2.5 whitespace-nowrap">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-light dark:divide-border-dark">
              {list.map((l) => {
                const k = LOG_KIND[l.kind];
                const missed = l.status === 'missed';
                return (
                  <tr key={l.id}>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {l.ai ? (
                        <>
                          <span className="inline-flex items-center gap-1.5 font-medium text-violet-600 dark:text-violet-400">
                            <Bot className="h-4 w-4" /> {l.test ? 'تجربة المساعد الصوتي' : 'رد المساعد الصوتي'}
                          </span>
                          <button type="button" onClick={() => setDetails(l.id)} className="block text-[12px] font-semibold text-primary hover:underline mt-0.5">
                            الملخص والتفاصيل
                          </button>
                        </>
                      ) : l.voicemail ? (
                        <>
                          <span className="inline-flex items-center gap-1.5 font-medium text-amber-600 dark:text-amber-400">
                            <VoicemailIcon className="h-4 w-4" /> بريد صوتي
                          </span>
                          <button type="button" onClick={() => setVm(l)} className="block text-[12px] font-semibold text-primary hover:underline mt-0.5">
                            {l.voicemail.transcript ? 'نص الرسالة' : 'التفاصيل'}
                          </button>
                        </>
                      ) : (
                        <span className={cn('inline-flex items-center gap-1.5 font-medium', missed ? 'text-danger' : l.status === 'cancelled' ? 'text-muted-light dark:text-muted-dark' : k.tone)}>
                          {missed ? <PhoneMissed className="h-4 w-4" /> : l.status === 'cancelled' ? <PhoneOff className="h-4 w-4" /> : <k.Icon className="h-4 w-4" />} {callStatusLabel(l) ?? k.label}
                        </span>
                      )}
                      {l.ivr && <span className="flex items-center gap-1 whitespace-normal max-w-[15rem] text-[11.5px] text-muted-light dark:text-muted-dark mt-0.5"><ListTree className="h-3 w-3" /> {l.ivr.path}</span>}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap"><span className="inline-flex items-center gap-2"><Flag code={destOf(l.peer)?.code} /><Ltr>{l.peer}</Ltr></span></td>
                    <td className="px-3 py-2.5 tabular-nums">{dur(l.durationSec)}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {l.costUsd ? rateMoney(l.costUsd) : '—'}
                      {(l.recording || l.ai) && (
                        <span className="block text-[11px] text-muted-light dark:text-muted-dark">
                          شامل {[l.ai && `المساعد ${rateMoney(l.ai.costUsd)}`, l.recording && `التسجيل ${rateMoney(l.recording.costUsd)}`].filter(Boolean).join(' + ')}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-muted-light dark:text-muted-dark">{when(l.at)}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap"><RecordingCell log={l} canDownload={canManage} /></td>
                    {canUse && (
                      <td className="px-3 py-1.5 whitespace-nowrap">
                        {l.test ? <span className="text-muted-light dark:text-muted-dark">—</span> : (
                        <span className="inline-flex items-center gap-2">
                          <IconAction label={live ? 'اتصال' : 'الرقم غير مفعّل'} disabled={!live} onClick={() => onRedial(l.peer, 'call')}><Phone className="h-4 w-4" /></IconAction>
                          <IconAction
                            label={!live ? 'الرقم غير مفعّل' : sms ? 'إرسال رسالة' : 'الرقم لا يدعم الرسائل'}
                            disabled={!live || !sms}
                            onClick={() => onRedial(l.peer, 'sms')}
                          ><MessageSquare className="h-4 w-4" /></IconAction>
                        </span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <CallDetailsModal logId={details} onClose={() => setDetails(null)} canDownload={canManage} />
      <Modal open={!!vm} onClose={() => setVm(null)} title="رسالة البريد الصوتي" size="md">
        {vm?.voicemail && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap text-small">
              <span className="inline-flex items-center gap-2"><Flag code={destOf(vm.peer)?.code} /><Ltr>{vm.peer}</Ltr></span>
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
                <Button size="sm" className="text-white" onClick={() => { setVm(null); onRedial(vm.peer, 'call'); }}><Phone className="h-4 w-4" /> معاودة الاتصال</Button>
                {sms && (
                  <Button size="sm" variant="secondary" onClick={() => { setVm(null); onRedial(vm.peer, 'sms'); }}><MessageSquare className="h-4 w-4" /> رسالة</Button>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

const TX_LABEL = { topup: 'شحن', rental: 'رسوم الرقم الشهرية', call: 'مكالمة', sms: 'رسالة' } as const;

/** One number's balance history: top-ups and what its calls and texts cost. */
function TxList({ numberId }: { numberId: string }): JSX.Element {
  const all = useNumbersStore((s) => s.tx);
  const tx = useMemo(() => all.filter((t) => t.numberId === numberId), [all, numberId]);
  if (tx.length === 0) return <p className="text-small text-muted-light dark:text-muted-dark py-8 text-center">لا توجد حركات على رصيد هذا الرقم بعد.</p>;
  return (
    <div className="overflow-x-auto rounded-xl border border-border-light dark:border-border-dark">
      <table className="w-full text-small">
        <thead className="bg-bg-light dark:bg-bg-dark text-muted-light dark:text-muted-dark">
          <tr>
            {['النوع', 'البيان', 'المبلغ', 'الوقت'].map((h) => <th key={h} className="text-start font-medium px-3 py-2.5 whitespace-nowrap">{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-border-light dark:divide-border-dark">
          {tx.map((t) => (
            <tr key={t.id}>
              <td className="px-3 py-2.5 whitespace-nowrap font-medium">{TX_LABEL[t.kind]}</td>
              <td className="px-3 py-2.5" dir="auto">
                {t.note}
                {t.split && (
                  <span className="block text-[11px] text-muted-light dark:text-muted-dark">
                    {splitText(t.split)}
                  </span>
                )}
              </td>
              <td className={cn('px-3 py-2.5 whitespace-nowrap font-semibold tabular-nums', t.usd >= 0 ? 'text-success' : 'text-danger')}>
                {t.usd >= 0 ? '+' : '−'}{rateMoney(Math.abs(t.usd))}
              </td>
              <td className="px-3 py-2.5 whitespace-nowrap text-muted-light dark:text-muted-dark">{when(t.at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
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
  agentId: string;
  menuId: string;
}

/** A new number: a person answers — the first department that has staff, and its first agent. */
function defaultAnswer(): AnswerState {
  const { departments, agents } = useDataStore.getState();
  const humans = agents.filter((a) => !a.isAi);
  const dept = departments.find((d) => humans.some((a) => a.departments.includes(d.id))) ?? departments[0];
  const agent = humans.find((a) => dept && a.departments.includes(dept.id)) ?? humans[0];
  return { mode: 'agent', departmentId: dept?.id ?? '', agentId: agent?.id ?? '', menuId: '' };
}

/** The picker's state for a number that already has a route. */
function answerFromRoute(n: OwnedNumber): AnswerState {
  const { departments, agents } = useDataStore.getState();
  const base = defaultAnswer();
  const agent = agents.find((a) => a.id === n.route.id && !a.isAi);
  // The agent's own department when the saved one doesn't hold them (older numbers, or they moved).
  const saved = n.route.departmentId;
  const departmentId = (saved && (!agent || agent.departments.includes(saved)) ? saved : undefined) ?? departments.find((d) => agent?.departments.includes(d.id))?.id ?? saved ?? base.departmentId;
  return {
    mode: n.route.kind === 'ai' || n.route.kind === 'ivr' ? n.route.kind : 'agent',
    departmentId,
    agentId: agent?.id ?? agents.find((a) => !a.isAi && a.departments.includes(departmentId))?.id ?? base.agentId,
    menuId: n.route.menuId ?? '',
  };
}

/** The route a number gets from the picker. */
function routeFor(a: AnswerState, voice: boolean): OwnedNumber['route'] {
  const who = { id: a.agentId, departmentId: a.departmentId || undefined };
  if (!voice || a.mode === 'agent') return { kind: 'agent', ...who };
  return a.mode === 'ai' ? { kind: 'ai', ...who } : { kind: 'ivr', ...who, menuId: a.menuId };
}

/** A checkbox row that turns on the voice menu or the assistant for a number. */
function SwitchRow({
  icon,
  title,
  desc,
  checked,
  disabled,
  onChange,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
  children?: React.ReactNode;
}): JSX.Element {
  return (
    <div className={cn('p-3', disabled && 'opacity-60')}>
      <label className={cn('flex items-center justify-between gap-3', disabled ? 'cursor-not-allowed' : 'cursor-pointer')}>
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 text-body font-semibold">{icon} {title}</span>
          <span className="block text-[12px] text-muted-light dark:text-muted-dark mt-0.5">{desc}</span>
        </span>
        <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 accent-primary flex-shrink-0" />
      </label>
      {children}
    </div>
  );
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
  const pickDept = (id: string): void => set({ departmentId: id, agentId: allAgents.find((a) => !a.isAi && a.departments.includes(id))?.id ?? '' });
  return (
    <div className="space-y-3">
      <div>
        <p className="text-small font-semibold">من يرد على المكالمات والرسائل</p>
        <p className="text-[12px] text-muted-light dark:text-muted-dark mt-0.5">ترن المكالمات عند الموظف المختار وتصله رسائل الرقم. ولو فعّلت الرد الآلي أو المساعد الصوتي، يستلم الموظف ما يحوّلانه إليه.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Select label="القسم" value={value.departmentId} onChange={(e) => pickDept(e.target.value)}>
          {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
        <Select label="الموظف المسؤول" value={value.agentId} disabled={agents.length === 0} onChange={(e) => set({ agentId: e.target.value })}>
          {agents.length === 0 ? <option value="">لا يوجد موظفون في هذا القسم</option> : agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </Select>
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
function NumberAiTab({ n, canManage, canUse }: { n: OwnedNumber; canManage: boolean; canUse: boolean }): JSX.Element {
  const defaults = useNumbersStore((s) => s.voiceAgent);
  const update = useNumbersStore((s) => s.update);
  const settings = n.voiceAgent ?? defaults;
  const showToast = useUIStore((s) => s.showToast);
  const [form, setForm] = useState(settings);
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
      showToast('تم إيقاف المساعد الصوتي — ترن المكالمات عند الموظف المسؤول', 'success');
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
        desc={`يرحّب بالمتصل ويفهم طلبه ويجمع بياناته، ثم يلخّص المكالمة. ${rateMoney(VOICE_AI.perMinUsd)} للدقيقة من رصيد الرقم، إضافة إلى دقيقة الخط. أقصى مدة ${VOICE_AI.maxCallMinutes} دقائق، وبعدها تتحوّل للموظف المسؤول.`}
        checked={on}
        disabled={!canManage}
        onChange={setOn}
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <section className="rounded-card border border-border-light dark:border-border-dark p-4 lg:p-5 space-y-4">
          <h3 className="text-body font-bold">إعدادات المساعد</h3>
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
            <label className="flex items-center gap-2 text-small">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={form.transferOnRequest} disabled={!canManage} onChange={(e) => setForm({ ...form, transferOnRequest: e.target.checked })} />
              عندما يطلب المتصل التحدث إلى موظف
            </label>
            <label className="flex items-center gap-2 text-small">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={form.transferUrgent} disabled={!canManage} onChange={(e) => setForm({ ...form, transferUrgent: e.target.checked })} />
              عندما تكون أهمية الطلب عالية
            </label>
          </div>
          {canManage && (
            <Button className="text-white" onClick={() => { update(n.id, { voiceAgent: form }); showToast('تم حفظ إعدادات المساعد الصوتي لهذا الرقم', 'success'); }}>
              <Check className="h-4 w-4" /> حفظ
            </Button>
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
                {callerOk ? `رقم تجريبي يُسجَّل كرقم المتصل، ولن نتصل به. تُخصم دقائق المساعد فقط من رصيد ${n.e164}.` : 'أدخل رقم هاتف صحيح'}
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
        ? 'انتهت المكالمة لأن رصيد الرقم نفد.'
        : 'رصيدك لم يعد يكفي لدقيقة اتصال واحدة.';
  const go = (auto: boolean): void => {
    close(null);
    if (alert) onTopUp(alert.numberId, auto);
  };
  return (
    <Modal
      open={!!reason}
      onClose={() => close(null)}
      title={`رصيد الرقم ${num?.e164 ?? ''} نفد`}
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
          <li>المكالمات الواردة على هذا الرقم وردود المساعد الصوتي تتوقف حتى تشحن رصيده.</li>
          <li>أرقامك الأخرى لا تتأثر، فلكل رقم رصيده.</li>
          <li>الرقم يبقى مفعّلًا، فرسومه الشهرية تُدفع من بطاقتك.</li>
        </ul>
        {!canTopUp && <p className="text-[12px] text-muted-light dark:text-muted-dark">تواصل مع مسؤول الحساب لشحن الرصيد.</p>}
      </div>
    </Modal>
  );
}

/* ── صفحة الرقم ─────────────────────────────────────────────────────── */
type DetailTab = 'settings' | 'ivr' | 'ai' | 'logs' | 'tx';

/** One number: its status, balance and top-up, call / SMS, settings, and its own calls and balance history. */
export function NumberDetailPage(): JSX.Element {
  const { id } = useParams<{ id: string }>();
  const n = useNumbersStore((s) => s.numbers.find((x) => x.id === id));
  const allTx = useNumbersStore((s) => s.tx);
  const allLogs = useNumbersStore((s) => s.logs);
  const activatePaid = useNumbersStore((s) => s.activatePaid);
  const { has } = usePermission();
  const canManage = has('numbers.manage');
  const canUse = has('numbers.use');
  const navigate = useNavigate();
  const pay = usePay();
  const menus = useIvrStore((s) => s.menus);
  const routeLabel = useRouteLabel();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<DetailTab>(() => {
    const t = params.get('tab');
    if (t === 'logs' || t === 'tx' || t === 'ivr' || t === 'ai') return t;
    return canManage ? 'settings' : 'logs';
  });
  const [logFilter, setLogFilter] = useState<LogFilter>(params.get('filter') === 'voicemail' ? 'voicemail' : 'all');
  const [topUpOpen, setTopUpOpen] = useState(!!params.get('topup') && canManage);
  const [autoPreset, setAutoPreset] = useState(params.get('topup') === 'auto');
  const [docsFor, setDocsFor] = useState<string | null>(() => (params.get('docs') && n?.status === 'pending_docs' && canManage ? n.country : null));
  const [dial, setDial] = useState<{ open: boolean; to?: string; mode?: 'call' | 'sms' }>({ open: false });
  const [phone, setPhone] = useState<{ open: boolean; to?: string }>({ open: false });
  const redial = (to: string, mode: 'call' | 'sms'): void => (mode === 'call' ? setPhone({ open: true, to }) : setDial({ open: true, to, mode }));
  const [incoming, setIncoming] = useState(false);
  // One-shot links (top up / upload documents) open once; drop them from the address.
  useEffect(() => {
    if (params.get('topup') || params.get('docs') || params.get('filter')) setParams({}, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
  const active = n.status === 'active';
  const sms = n.caps.includes('sms');
  const low = n.balance < minMinuteUsd();
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const monthTx = allTx.filter((t) => t.numberId === n.id && (t.kind === 'call' || t.kind === 'sms') && Date.parse(t.at) >= monthStart);
  const usage = -monthTx.reduce((a, t) => a + t.usd, 0);
  const numTx = allTx.filter((t) => t.numberId === n.id);
  const charged = numTx.filter((t) => t.kind === 'topup').reduce((a, t) => a + t.usd, 0);
  const spent = -numTx.filter((t) => t.kind === 'call' || t.kind === 'sms').reduce((a, t) => a + t.usd, 0);
  const leftPct = charged > 0 ? Math.max(0, Math.min(100, Math.round((n.balance / charged) * 100))) : 0;
  const monthLogs = allLogs.filter((l) => l.numberId === n.id && Date.parse(l.at) >= monthStart);
  const calls = monthLogs.filter((l) => l.kind.startsWith('call')).length;
  const texts = monthLogs.filter((l) => l.kind.startsWith('sms')).length;
  const menu = n.route.kind === 'ivr' ? menus.find((m) => m.id === n.route.menuId && m.active) : undefined;
  const voiceCap = n.caps.includes('voice');
  const tabs: [DetailTab, string, boolean?][] = [
    ...(canManage ? [['settings', 'الإعدادات'] as [DetailTab, string]] : []),
    ...(voiceCap ? [['ivr', 'الرد الآلي (IVR)', n.route.kind === 'ivr'] as [DetailTab, string, boolean], ['ai', 'المساعد الصوتي', n.route.kind === 'ai'] as [DetailTab, string, boolean]] : []),
    ['logs', 'المكالمات والرسائل'],
    ['tx', 'حركات الرصيد'],
  ];

  return (
    <div className="p-4 lg:p-6 page-fade space-y-5">
      <Link to="/numbers" className="text-small text-muted-light dark:text-muted-dark hover:text-current inline-flex items-center gap-1">
        <ArrowRight className="h-4 w-4" /> الأرقام والاتصالات
      </Link>

      <Card className="p-5 space-y-4">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-4 min-w-0">
            <span className="h-14 w-14 rounded-xl bg-bg-light dark:bg-bg-dark flex items-center justify-center flex-shrink-0"><Flag code={c?.code} className="h-6 w-9" /></span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-h1 font-bold"><Ltr>{n.e164}</Ltr></h1>
                <StatusBadge status={n.status} />
              </div>
              <p className="text-small text-muted-light dark:text-muted-dark mt-0.5">{n.label} · {c?.nameAr} · {TYPE_LABEL[n.type]}</p>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {n.caps.map((cap) => <span key={cap} className="text-[11.5px] px-2 py-0.5 rounded-full bg-primary/10 text-primary">{CAP_LABEL[cap]}</span>)}
                {n.record && <span className="text-[11.5px] px-2 py-0.5 rounded-full bg-danger/10 text-danger inline-flex items-center gap-1"><Mic className="h-3 w-3" /> التسجيل مفعّل</span>}
              </div>
            </div>
          </div>
          <div className="flex flex-col items-stretch sm:items-end gap-3 w-full sm:w-auto">
            <div className="flex items-center gap-2 flex-wrap">
              {active && canUse && (
                <Button className="text-white !bg-success hover:!bg-success/90" onClick={() => setPhone({ open: true })}><PhoneCall className="h-4 w-4" /> اتصال</Button>
              )}
              {active && canUse && sms && (
                <Button variant="secondary" onClick={() => setDial({ open: true, mode: 'sms' })}><MessageSquare className="h-4 w-4" /> رسالة SMS</Button>
              )}
              {active && (
                <Button variant="ghost" onClick={() => setIncoming(true)} title="تجربة: مكالمة تصل على هذا الرقم"><PhoneIncoming className="h-4 w-4" /> جرّب مكالمة واردة</Button>
              )}
            </div>
            {n.status === 'suspended' ? (
              <div className="w-full sm:w-80 rounded-xl border border-danger/30 bg-danger/5 p-4">
                <p className="text-small font-bold text-danger inline-flex items-center gap-1.5"><CalendarClock className="h-4 w-4" /> تعذّر دفع الرسوم الشهرية</p>
                <p className="text-[11.5px] text-muted-light dark:text-muted-dark mt-1">الرقم موقوف منذ {n.renewsAt ? formatDate(n.renewsAt) : '—'} · من بطاقتك</p>
                <div className="flex items-center justify-between gap-2 mt-3">
                  <p className="text-h3 font-extrabold tabular-nums">{moneyExact(n.monthlyUsd)}<span className="text-small font-medium text-muted-light dark:text-muted-dark"> / شهر</span></p>
                  {canManage && (
                    <Button size="sm" className="text-white" onClick={() => navigate('/numbers/checkout', { state: { order: { kind: 'pay', usd: n.monthlyUsd, numberId: n.id, e164: n.e164, renewal: true }, declined: true } })}>
                      ادفع الآن
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="w-full sm:w-80 rounded-xl border border-border-light dark:border-border-dark px-4 py-3 flex items-center gap-3">
                <span className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center flex-shrink-0"><CalendarClock className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11.5px] text-muted-light dark:text-muted-dark">الرسوم الشهرية · من بطاقتك</p>
                  <p className="text-small"><b className="tabular-nums">{moneyExact(n.monthlyUsd)}</b><span className="text-muted-light dark:text-muted-dark"> / شهر · {!n.renewsAt ? 'تبدأ بعد التفعيل' : `${n.autoRenew ? 'تتجدد تلقائيًا' : 'تجديد يدوي'} ${formatDate(n.renewsAt)}`}</span></p>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl bg-bg-light dark:bg-bg-dark px-4 py-3 text-small flex items-center gap-2 flex-wrap">
          {n.route.kind === 'ai' ? <Bot className="h-4 w-4 text-violet-600" /> : n.route.kind === 'ivr' ? <ListTree className="h-4 w-4 text-amber-600" /> : <Phone className="h-4 w-4 text-primary" />}
          <span className="text-muted-light dark:text-muted-dark">يرد على المكالمات:</span>
          <b>{routeLabel(n)}</b>
          {(n.route.kind === 'ai' || n.route.kind === 'ivr') && !n.forwardTo && (
            <span className="text-muted-light dark:text-muted-dark">· الاحتياطي: {routeLabel({ ...n, route: { ...n.route, kind: 'agent' } })}</span>
          )}
        </div>

        {n.status === 'pending_docs' && (
          <Notice tone="warning" text={`الرقم محجوز. ارفع مستندات ${c?.nameAr ?? ''}، وبعد اعتمادها تدفع الشهر الأول ويتفعّل.`}>
            {canManage && <Button size="sm" className="text-white" onClick={() => setDocsFor(n.country)}><FileUp className="h-4 w-4" /> ارفع المستندات</Button>}
          </Notice>
        )}
        {n.status === 'in_review' && <Notice tone="info" text="المستندات قيد المراجعة. بعد موافقة الجهة المختصة تدفع الشهر الأول ويتفعّل الرقم." />}
        {n.status === 'pending_payment' && (
          <Notice tone="warning" text="اعتُمدت المستندات. ادفع الشهر الأول ليتفعّل الرقم.">
            {canManage && (
              <Button size="sm" className="text-white" onClick={() => pay({ kind: 'pay', usd: n.monthlyUsd, numberId: n.id, e164: n.e164 }, () => activatePaid(n.id), 'تم تفعيل الرقم')}>
                ادفع {moneyExact(n.monthlyUsd)} وفعّل
              </Button>
            )}
          </Notice>
        )}
      </Card>

      {/* The number's balance: top-ups, what was spent, what's left. The monthly fee is paid by card, so it lives in the header, not here. */}
      <div>
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className={cn('h-11 w-11 rounded-xl flex items-center justify-center flex-shrink-0', low ? 'bg-danger/15 text-danger' : 'bg-success/15 text-success')}>
                <Wallet className="h-5 w-5" />
              </span>
              <div>
                <p className="font-bold">رصيد الرقم</p>
                <p className="text-[11.5px] text-muted-light dark:text-muted-dark">للمكالمات والرسائل من هذا الرقم فقط</p>
              </div>
            </div>
            {canManage && (
              <Button size="sm" className="text-white flex-shrink-0" onClick={() => { setAutoPreset(false); setTopUpOpen(true); }}>
                <Plus className="h-4 w-4" /> شحن
              </Button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3 mt-4">
            <div className="rounded-xl bg-bg-light dark:bg-bg-dark p-3">
              <p className="text-[11.5px] text-muted-light dark:text-muted-dark">إجمالي الشحن</p>
              <p className="text-h3 font-extrabold tabular-nums mt-0.5">{moneyExact(charged)}</p>
            </div>
            <div className="rounded-xl bg-bg-light dark:bg-bg-dark p-3">
              <p className="text-[11.5px] text-muted-light dark:text-muted-dark">المستهلك</p>
              <p className="text-h3 font-extrabold tabular-nums mt-0.5">{moneyExact(spent)}</p>
            </div>
            <div className={cn('rounded-xl p-3', low ? 'bg-danger/10' : 'bg-success/10')}>
              <p className={cn('text-[11.5px] font-semibold', low ? 'text-danger' : 'text-success')}>المتبقي</p>
              <p className={cn('text-h3 font-extrabold tabular-nums mt-0.5', low ? 'text-danger' : 'text-success')}>{moneyExact(n.balance)}</p>
            </div>
          </div>

          <div className="mt-4 h-2 rounded-full bg-border-light dark:bg-border-dark overflow-hidden" title={`المتبقي ${leftPct}%`}>
            <div className={cn('h-full rounded-full transition-all', low ? 'bg-danger' : 'bg-success')} style={{ width: `${leftPct}%` }} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 mt-2 text-[11.5px]">
            <span className={low ? 'text-danger font-semibold' : 'text-muted-light dark:text-muted-dark'}>
              {low ? 'الرصيد لا يكفي لدقيقة واحدة' : n.autoRecharge.on ? `شحن تلقائي ${moneyExact(n.autoRecharge.amountUsd)} عند النفاد` : 'الشحن التلقائي غير مفعّل'}
            </span>
            <span className="text-muted-light dark:text-muted-dark">
              هذا الشهر: <b className="tabular-nums text-text-light dark:text-text-dark">{moneyExact(usage)}</b> · {calls} مكالمة · {texts} رسالة
            </span>
          </div>
        </Card>

      </div>

      <Card>
        <div className="px-5 pt-5 pb-3">
          <div role="tablist" aria-label="أقسام الرقم" className="inline-flex flex-wrap p-1 rounded-full bg-bg-light dark:bg-bg-dark border border-border-light dark:border-border-dark">
            {tabs.map(([key, label, live]) => (
              <button
                key={key}
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={cn('px-4 h-9 rounded-full text-small font-semibold transition-colors inline-flex items-center gap-1.5', tab === key ? 'bg-primary text-white shadow-sm' : 'text-muted-light dark:text-muted-dark hover:text-current')}
                style={tab === key ? { color: '#fff' } : undefined}
              >
                {label}
                {live && <span className="h-2 w-2 rounded-full bg-success" title="مفعّل" />}
              </button>
            ))}
          </div>
        </div>
        <div className="px-5 pb-5">
          {tab === 'settings' && canManage && <NumberSettingsForm key={n.id} n={n} />}
          {tab === 'ivr' && voiceCap && <NumberIvrTab n={n} canManage={canManage} onVoicemails={() => { setLogFilter('voicemail'); setTab('logs'); }} />}
          {tab === 'ai' && voiceCap && <NumberAiTab key={n.id} n={n} canManage={canManage} canUse={canUse} />}
          {tab === 'logs' && <Logs numberId={n.id} kind={logFilter} onKind={setLogFilter} canUse={canUse} canManage={canManage} onRedial={redial} />}
          {tab === 'tx' && <TxList numberId={n.id} />}
        </div>
      </Card>

      <TopUpModal numberId={n.id} open={topUpOpen} autoPreset={autoPreset} onClose={() => { setTopUpOpen(false); setAutoPreset(false); }} />
      <BalanceAlertModal
        canTopUp={canManage}
        onTopUp={(nid, auto) => {
          if (nid !== n.id) return navigate(`/numbers/${nid}?topup=${auto ? 'auto' : '1'}`);
          setAutoPreset(auto);
          setTopUpOpen(true);
        }}
      />
      {phone.open && <PhoneModal numberId={n.id} initialTo={phone.to} onClose={() => setPhone({ open: false })} />}
      {dial.open && <Dialer numberId={n.id} initialTo={dial.to} initialMode={dial.mode} onClose={() => setDial({ open: false })} />}
      <DocsModal country={docsFor} onClose={() => setDocsFor(null)} />
      {incoming && (n.route.kind === 'ai' && !n.forwardTo
        ? <AiCallModal numberId={n.id} onClose={() => setIncoming(false)} />
        : menu && !n.forwardTo
          ? (
            <Modal open onClose={() => setIncoming(false)} title={`مكالمة واردة على ${n.e164}`} size="sm">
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

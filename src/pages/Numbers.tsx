import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import * as FLAG_SVG from 'country-flag-icons/string/3x2';
import {
  ArrowDownLeft,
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
} from 'lucide-react';
import { Button, Card, Drawer, Input, Modal, Select, Textarea, useConfirm } from '@components/ui';
import {
  CAP_LABEL,
  DOC_LABEL,
  NUMBERS_TOPUP,
  NUMBER_COUNTRIES,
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
import { IvrTab } from '@/components/numbers/IvrTab';
import { IvrSimulator } from '@/components/numbers/IvrSimulator';
import { VOICE_BLOCKED, useVoiceSample, voiceAvailability } from '@/components/numbers/voice';
import { useKnowledgeStore } from '@/store/useKnowledgeStore';
import { useIntegrationStore } from '@/store/useIntegrationStore';

type Tab = 'mine' | 'buy' | 'ai' | 'ivr' | 'logs' | 'tx';
const TABS: Tab[] = ['mine', 'ai', 'ivr', 'logs', 'tx'];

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

/** «الأرقام والاتصالات» — buy numbers in many countries, call and text from them, one prepaid balance. */
export default function Numbers(): JSX.Element {
  const s = useNumbersStore();
  const { has } = usePermission();
  const canManage = has('numbers.manage');
  const canUse = has('numbers.use');
  const [params] = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => (TABS.includes(params.get('tab') as Tab) ? (params.get('tab') as Tab) : 'mine'));
  const [logFilter, setLogFilter] = useState<LogFilter>('all');
  const [buyOpen, setBuyOpen] = useState(false);
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [dial, setDial] = useState<{ open: boolean; from?: string; to?: string; mode?: 'call' | 'sms' }>({ open: false });
  const [settingsId, setSettingsId] = useState<string | null>(null);
  const [docsFor, setDocsFor] = useState<string | null>(null);

  const active = s.numbers.filter((n) => n.status === 'active');
  const monthly = s.numbers.filter((n) => n.status === 'active').reduce((a, n) => a + n.monthlyUsd, 0);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const usage = -s.tx.filter((t) => (t.kind === 'call' || t.kind === 'sms') && Date.parse(t.at) >= monthStart).reduce((a, t) => a + t.usd, 0);
  const low = s.balance < minMinuteUsd();
  const [autoPreset, setAutoPreset] = useState(false);

  const tabs: [Tab, string, number | null][] = [
    ['mine', 'أرقامي', s.numbers.length],
    ['ai', 'المساعد الصوتي', null],
    ['ivr', 'الرد الآلي (IVR)', null],
    ['logs', 'المكالمات والرسائل', s.logs.length],
    ['tx', 'حركات الرصيد', null],
  ];

  return (
    <div className="p-4 lg:p-6 page-fade space-y-5">
      {/* Hero: the balance every number draws on, with top-up and the dialer next to it. */}
      <div className="relative overflow-hidden bg-gradient-to-l from-primary to-primary-dark text-white rounded-card p-5 lg:p-6 shadow-lg">
        <span aria-hidden className="pointer-events-none absolute -top-16 -start-10 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex items-center justify-between flex-wrap gap-5">
          <div className="flex items-center gap-5 min-w-0">
            <div className="h-20 w-20 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center flex-shrink-0 ring-1 ring-white/20">
              <Globe2 className="h-10 w-10 text-white/90" />
            </div>
            <div className="min-w-0">
              <h1 className="text-h1 font-bold leading-tight">الأرقام والاتصالات</h1>
              <p className="text-small opacity-90 mt-1">اشترِ أرقامًا من دول مختلفة، واتصل وأرسل رسائل منها داخل الدولة وخارجها.</p>
            </div>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <div className="min-w-[11rem] bg-white/10 backdrop-blur px-4 py-3 rounded-xl ring-1 ring-white/15 leading-tight">
              <p className="text-[11px] opacity-75 font-medium inline-flex items-center gap-1.5">
                <Wallet className="h-3.5 w-3.5" /> رصيد الاتصالات
              </p>
              <p className="text-h2 font-extrabold tabular-nums mt-0.5">{moneyExact(s.balance)}</p>
              <p className={cn('text-[11px] mt-0.5', low ? 'text-amber-200 font-semibold' : 'opacity-75')}>{low ? 'الرصيد لا يكفي لدقيقة واحدة' : 'للمكالمات والرسائل من كل أرقامك'}</p>
            </div>
            {canManage && (
              <button type="button" onClick={() => setTopUpOpen(true)} className="h-10 px-4 rounded-full bg-white text-primary text-small font-bold inline-flex items-center gap-1.5 hover:bg-white/90">
                <Plus className="h-4 w-4" /> شحن الرصيد
              </button>
            )}
            {canUse && (
              <button
                type="button"
                onClick={() => setDial({ open: true })}
                disabled={active.length === 0}
                className="h-10 px-4 rounded-full bg-white/15 ring-1 ring-white/25 text-white text-small font-bold inline-flex items-center gap-1.5 hover:bg-white/25 disabled:opacity-50"
                style={{ color: '#fff' }}
              >
                <PhoneCall className="h-4 w-4" /> اتصال أو رسالة
              </button>
            )}
          </div>
        </div>
      </div>

      {canManage && (
        <div className="flex justify-end -mb-2">
          <Button className="text-white" onClick={() => setBuyOpen(true)}>
            <Plus className="h-4 w-4" /> شراء رقم
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MiniStat label="الأرقام المفعّلة" value={`${active.length} من ${s.numbers.length}`} />
        <MiniStat label="الإيجار الشهري" value={moneyExact(monthly)} hint="يُدفع من بطاقتك عند تجديد كل رقم" />
        <MiniStat label="استهلاك هذا الشهر" value={moneyExact(usage)} hint="المكالمات والرسائل" />
      </div>

      {canManage && (
        <Modal open={buyOpen} onClose={() => setBuyOpen(false)} title="شراء رقم" size="xl">
          <BuyNumber
            onBought={(country, needsDocs) => {
              setBuyOpen(false);
              setTab('mine');
              if (needsDocs) setDocsFor(country);
            }}
          />
        </Modal>
      )}

      <Card>
        <div className="px-5 pt-5 pb-3">
          <div role="tablist" aria-label="أقسام الأرقام" className="inline-flex flex-wrap p-1 rounded-full bg-bg-light dark:bg-bg-dark border border-border-light dark:border-border-dark">
            {tabs.map(([key, label, n]) => (
              <button
                key={key}
                role="tab"
                aria-selected={tab === key}
                onClick={() => { setTab(key); if (key === 'logs') setLogFilter('all'); }}
                className={cn('px-4 h-9 rounded-full text-small font-semibold inline-flex items-center gap-1.5 transition-colors', tab === key ? 'bg-primary text-white shadow-sm' : 'text-muted-light dark:text-muted-dark hover:text-current')}
                style={tab === key ? { color: '#fff' } : undefined}
              >
                {label}
                {n !== null && <span className={cn('text-[11px] px-1.5 rounded-full', tab === key ? 'bg-white/20' : 'bg-border-light dark:bg-border-dark')}>{n}</span>}
              </button>
            ))}
          </div>
        </div>
        <div className="px-5 pb-5">
          {tab === 'mine' && (
            <MyNumbers
              canManage={canManage}
              canUse={canUse}
              onSettings={setSettingsId}
              onDocs={setDocsFor}
              onCall={(id, mode) => setDial({ open: true, from: id, mode })}
              onBuy={() => setBuyOpen(true)}
            />
          )}
          {tab === 'ai' && <VoiceAssistant canManage={canManage} canUse={canUse} onSettings={setSettingsId} />}
          {tab === 'ivr' && <IvrTab canManage={canManage} onVoicemails={() => { setLogFilter('voicemail'); setTab('logs'); }} />}
          {tab === 'logs' && <Logs kind={logFilter} onKind={setLogFilter} canUse={canUse} canManage={canManage} onRedial={(from, to, mode) => setDial({ open: true, from, to, mode })} />}
          {tab === 'tx' && <TxList />}
        </div>
      </Card>

      <TopUpModal open={topUpOpen} autoPreset={autoPreset} onClose={() => { setTopUpOpen(false); setAutoPreset(false); }} />
      <BalanceAlertModal
        canTopUp={canManage}
        onTopUp={(auto) => {
          setAutoPreset(auto);
          setTopUpOpen(true);
        }}
      />
      {dial.open && <Dialer from={dial.from} initialTo={dial.to} initialMode={dial.mode} onClose={() => setDial({ open: false })} />}
      <NumberSettings id={settingsId} onClose={() => setSettingsId(null)} />
      <DocsModal country={docsFor} onClose={() => setDocsFor(null)} />
    </div>
  );
}

function MiniStat({ label, value, hint }: { label: string; value: string; hint?: string }): JSX.Element {
  return (
    <Card className="p-4">
      <p className="text-small text-muted-light dark:text-muted-dark">{label}</p>
      <p className="text-h2 font-extrabold tabular-nums mt-1">{value}</p>
      {hint && <p className="text-[11.5px] text-muted-light dark:text-muted-dark mt-0.5">{hint}</p>}
    </Card>
  );
}

/* ── أرقامي ─────────────────────────────────────────────────────────── */
function MyNumbers({
  canManage,
  canUse,
  onSettings,
  onDocs,
  onCall,
  onBuy,
}: {
  canManage: boolean;
  canUse: boolean;
  onSettings: (id: string) => void;
  onDocs: (country: string) => void;
  onCall: (id: string, mode: 'call' | 'sms') => void;
  onBuy: () => void;
}): JSX.Element {
  const numbers = useNumbersStore((s) => s.numbers);
  const agents = useDataStore((s) => s.agents);
  const menus = useIvrStore((s) => s.menus);
  if (numbers.length === 0) {
    return (
      <div className="py-12 text-center">
        <Globe2 className="h-8 w-8 mx-auto text-muted-light dark:text-muted-dark" />
        <p className="text-body font-semibold mt-3">لم تشترِ أي رقم بعد</p>
        {canManage && <Button className="text-white mt-4" onClick={onBuy}><Plus className="h-4 w-4" /> شراء رقم</Button>}
      </div>
    );
  }
  const routeLabel = (n: OwnedNumber): string =>
    n.forwardTo
      ? `تحويل إلى ${n.forwardTo}`
      : n.route.kind === 'ivr'
        ? `القائمة الصوتية «${menus.find((m) => m.id === n.route.menuId)?.name ?? '—'}»${menus.find((m) => m.id === n.route.menuId)?.active === false ? ' — متوقفة، ترن عند الموظف الاحتياطي' : ''}`
      : n.route.kind === 'ai'
        ? `المساعد الصوتي (AI)${agents.find((a) => a.id === n.route.id) ? ` · احتياطي: ${agents.find((a) => a.id === n.route.id)!.name}` : ''}`
        : (n.route.kind === 'agent' && agents.find((a) => a.id === n.route.id)?.name) || 'لم يُحدَّد موظف';
  const navigate = useNavigate();
  const pay = usePay();
  const activatePaid = useNumbersStore((s) => s.activatePaid);
  const [incoming, setIncoming] = useState<OwnedNumber | null>(null);
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {numbers.map((n) => {
        const c = countryOf(n.country);
        return (
          <div key={n.id} className="rounded-card border border-border-light dark:border-border-dark p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="h-10 w-10 rounded-lg bg-bg-light dark:bg-bg-dark flex items-center justify-center flex-shrink-0"><Flag code={c?.code} /></span>
                <div className="min-w-0">
                  <b className="text-body block"><Ltr>{n.e164}</Ltr></b>
                  <span className="text-small text-muted-light dark:text-muted-dark truncate block">{n.label}</span>
                </div>
              </div>
              <span className={cn('px-2 py-0.5 rounded-full text-[11.5px] font-semibold whitespace-nowrap', STATUS_TONE[n.status])}>{STATUS_LABEL[n.status]}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <span className="text-[11.5px] px-2 py-0.5 rounded-full bg-bg-light dark:bg-bg-dark">{c?.nameAr} · {TYPE_LABEL[n.type]}</span>
              {n.caps.map((cap) => (
                <span key={cap} className="text-[11.5px] px-2 py-0.5 rounded-full bg-primary/10 text-primary">{CAP_LABEL[cap]}</span>
              ))}
              {n.record && (
                <span className="text-[11.5px] px-2 py-0.5 rounded-full bg-danger/10 text-danger inline-flex items-center gap-1"><Mic className="h-3 w-3" /> التسجيل مفعّل</span>
              )}
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-small">
              <div>
                <dt className="text-muted-light dark:text-muted-dark">الإيجار</dt>
                <dd className="font-medium">{moneyExact(n.monthlyUsd)} / شهر</dd>
              </div>
              <div>
                <dt className="text-muted-light dark:text-muted-dark">التجديد</dt>
                <dd className={cn('font-medium', n.status === 'suspended' && 'text-danger')}>
                  {!n.renewsAt ? '—' : n.status === 'suspended' ? `فشل الدفع · ${formatDate(n.renewsAt)}` : `${n.autoRenew ? 'تلقائي' : 'يدوي'} · ${formatDate(n.renewsAt)}`}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-muted-light dark:text-muted-dark">يرد على المكالمات والرسائل</dt>
                <dd className="font-medium flex items-center justify-between gap-2 flex-wrap">
                  {routeLabel(n)}
                  {n.status === 'active' && (
                    <button type="button" onClick={() => setIncoming(n)} className="text-[12px] font-semibold text-primary inline-flex items-center gap-1 hover:underline" title="تجربة: مكالمة تصل على هذا الرقم">
                      <PhoneIncoming className="h-3.5 w-3.5" /> جرّب مكالمة واردة
                    </button>
                  )}
                </dd>
              </div>
            </dl>
            <div className="flex items-center gap-2 flex-wrap pt-1">
              {n.status === 'pending_docs' && canManage && (
                <Button size="sm" className="text-white" onClick={() => onDocs(n.country)}><FileUp className="h-4 w-4" /> ارفع المستندات</Button>
              )}
              {n.status === 'in_review' && <span className="text-[12px] text-muted-light dark:text-muted-dark">بعد موافقة الجهة المختصة على المستندات تدفع الشهر الأول ويتفعّل الرقم.</span>}
              {n.status === 'pending_payment' && canManage && (
                <Button
                  size="sm"
                  className="text-white"
                  onClick={() => pay({ kind: 'pay', usd: n.monthlyUsd, numberId: n.id, e164: n.e164 }, () => activatePaid(n.id), 'تم تفعيل الرقم')}
                >
                  ادفع {moneyExact(n.monthlyUsd)} وفعّل
                </Button>
              )}
              {n.status === 'suspended' && canManage && (
                <>
                  <span className="text-[12px] text-danger">تعذّر دفع الإيجار من بطاقتك.</span>
                  <Button
                    size="sm"
                    className="text-white"
                    onClick={() => navigate('/numbers/checkout', { state: { order: { kind: 'pay', usd: n.monthlyUsd, numberId: n.id, e164: n.e164, renewal: true }, declined: true } })}
                  >
                    انتقل للدفع
                  </Button>
                </>
              )}
              <div className="ms-auto flex items-center gap-1.5">
                {n.status === 'active' && canUse && (
                  <IconAction label="اتصال" onClick={() => onCall(n.id, 'call')}><Phone className="h-4 w-4" /></IconAction>
                )}
                {n.status === 'active' && canUse && n.caps.includes('sms') && (
                  <IconAction label="رسالة SMS" onClick={() => onCall(n.id, 'sms')}><MessageSquare className="h-4 w-4" /></IconAction>
                )}
                {canManage && (
                  <IconAction label="تعديل إعدادات الرقم" onClick={() => onSettings(n.id)}><Pencil className="h-4 w-4" /></IconAction>
                )}
              </div>
            </div>
          </div>
        );
      })}
      {incoming && (incoming.route.kind === 'ai'
        ? <AiCallModal numberId={incoming.id} onClose={() => setIncoming(null)} />
        : incoming.route.kind === 'ivr' && !incoming.forwardTo && menus.find((m) => m.id === incoming.route.menuId && m.active)
          ? (
            <Modal open onClose={() => setIncoming(null)} title={`مكالمة واردة على ${incoming.e164}`} size="sm">
              <IvrSimulator menu={menus.find((m) => m.id === incoming.route.menuId)!} />
              <p className="text-[12px] text-muted-light dark:text-muted-dark text-center mt-3">أنت المتصل: اضغط «اتصال» واختر من القائمة.</p>
            </Modal>
          )
          : <IncomingCall n={incoming} answerer={routeLabel(incoming)} onClose={() => setIncoming(null)} />)}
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
function CountryPicker({ value, onChange }: { value: string; onChange: (code: string) => void }): JSX.Element {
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
    ? NUMBER_COUNTRIES.filter((c) => c.nameAr.includes(term) || c.code.toLowerCase() === term.toLowerCase() || c.dial.slice(1).startsWith(term))
    : NUMBER_COUNTRIES;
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
        <Flag code={cur?.code} />
        <span className="flex-1 truncate">{cur?.nameAr ?? 'اختر الدولة'}</span>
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
            {list.map((c) => {
              const off = c.offers.length === 0;
              return (
                <li key={c.code}>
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

function BuyNumber({ onBought }: { onBought: (country: string, needsDocs: boolean) => void }): JSX.Element {
  const buy = useNumbersStore((s) => s.buy);
  const docs = useNumbersStore((s) => s.docs);
  const showToast = useUIStore((s) => s.showToast);
  const [country, setCountry] = useState('US');
  const c = countryOf(country)!;
  const [type, setType] = useState<NumberType>(c.offers[0]?.type ?? 'local');
  const [results, setResults] = useState<string[] | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const offer = c.offers.find((o) => o.type === type);
  const docState = docs[country]?.status ?? 'none';
  const needsDocs = c.docs.length > 0 && docState !== 'approved';

  useEffect(() => {
    setType(c.offers[0]?.type ?? 'local');
    setResults(null);
  }, [country]); // eslint-disable-line react-hooks/exhaustive-deps

  const pay = usePay();
  const agents = useDataStore((s) => s.agents);
  const [agentId, setAgentId] = useState(agents.find((a) => !a.isAi)?.id ?? '');
  const [answerer, setAnswerer] = useState<Answerer>('agent');
  const [menuId, setMenuId] = useState('');
  const routeOf = (): OwnedNumber['route'] => routeFor(answerer, agentId, menuId, !!offer?.caps.includes('voice'));
  const [record, setRecord] = useState(false);
  const doBuy = (): void => {
    if (!confirm || !offer) return;
    const e164 = confirm;
    setConfirm(null);
    // Documents first: the number is reserved free and paid for once they're approved.
    if (needsDocs) {
      const err = buy(country, type, e164, { paid: false, route: routeOf(), record });
      if (err) return showToast(err, 'error');
      showToast('تم حجز الرقم — ارفع المستندات، وبعد اعتمادها تدفع الشهر الأول ويتفعّل', 'success');
      return onBought(country, docState !== 'in_review');
    }
    pay(
      { kind: 'buy', usd: offer.monthlyUsd, country, type, e164, route: routeOf(), record },
      () => {
        const err = buy(country, type, e164, { paid: true, route: routeOf(), record });
        if (err) showToast(err, 'error');
        else onBought(country, false);
      },
      `تم شراء ${e164} وتفعيله`,
    );
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <CountryPicker value={country} onChange={setCountry} />
        <Select label="نوع الرقم" value={type} onChange={(e) => { setType(e.target.value as NumberType); setResults(null); }}>
          {ALL_TYPES.map((tp) => {
            const on = c.offers.some((o) => o.type === tp);
            return (
              <option key={tp} value={tp} disabled={!on}>
                {TYPE_LABEL[tp]}{on ? '' : ` — غير متاح في ${c.nameAr}`}
              </option>
            );
          })}
        </Select>
      </div>

      <p className="text-[12px] text-muted-light dark:text-muted-dark -mt-1">{TYPE_HINT[type]}</p>

      {offer && (
        <div className="rounded-xl border border-border-light dark:border-border-dark bg-bg-light/60 dark:bg-bg-dark/60 p-4 grid grid-cols-2 md:grid-cols-4 gap-3 text-small">
          <div><p className="text-muted-light dark:text-muted-dark">الإيجار الشهري</p><p className="font-bold">{moneyExact(offer.monthlyUsd)}</p></div>
          <div><p className="text-muted-light dark:text-muted-dark">الدقيقة الواردة</p><p className="font-bold">{rateMoney(c.inboundPerMinUsd)}</p></div>
          <div><p className="text-muted-light dark:text-muted-dark">يدعم</p><p className="font-bold">{offer.caps.map((x) => CAP_LABEL[x]).join(' · ')}</p></div>
          <div><p className="text-muted-light dark:text-muted-dark">المكالمة الصادرة</p><p className="font-bold">حسب الدولة المتصل بها</p></div>
        </div>
      )}

      {c.docs.length > 0 && (
        <div className={cn('rounded-xl border p-3 text-small flex items-start gap-2', docState === 'approved' ? 'border-success/30 bg-success/5' : 'border-warning/40 bg-warning/5')}>
          <ShieldCheck className={cn('h-4 w-4 mt-0.5 flex-shrink-0', docState === 'approved' ? 'text-success' : 'text-warning')} />
          <span>
            {docState === 'approved'
              ? `مستنداتك لـ${c.nameAr} معتمدة — الرقم يتفعّل فورًا بعد الشراء.`
              : docState === 'in_review'
                ? `مستنداتك لـ${c.nameAr} قيد المراجعة — الرقم يتفعّل بعد الموافقة.`
                : `الأرقام في ${c.nameAr} تتطلب: ${c.docs.map((d) => DOC_LABEL[d]).join('، ')}. تحجز الرقم الآن وترفع المستندات، ويتفعّل ويُخصم إيجاره بعد الموافقة.`}
          </span>
        </div>
      )}

      <Button className="text-white" onClick={() => setResults(searchAvailable(country, type, ''))} disabled={!offer}>
        <Search className="h-4 w-4" /> ابحث عن أرقام
      </Button>

      {results && (
        results.length === 0 ? (
          <p className="text-small text-muted-light dark:text-muted-dark py-6 text-center">لا توجد أرقام متاحة بهذا البحث — جرّب أرقامًا أخرى.</p>
        ) : (
          <div className="divide-y divide-border-light dark:divide-border-dark rounded-xl border border-border-light dark:border-border-dark">
            {results.map((num) => (
              <div key={num} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="flex items-center gap-3">
                  <Flag code={c.code} />
                  <b className="text-body"><Ltr>{num}</Ltr></b>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-small text-muted-light dark:text-muted-dark">{offer && `${moneyExact(offer.monthlyUsd)} / شهر`}</span>
                  <Button size="sm" className="text-white" onClick={() => { setRecord(false); setAnswerer('agent'); setConfirm(num); }}>شراء</Button>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title="تأكيد شراء الرقم"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(null)}>إلغاء</Button>
            <Button className="text-white" onClick={doBuy}>{needsDocs ? 'احجز الرقم' : offer ? `ادفع ${moneyExact(offer.monthlyUsd)}` : 'ادفع'}</Button>
          </>
        }
      >
        {confirm && offer && (
          <div className="space-y-3 text-small">
            <div className="rounded-card border border-border-light dark:border-border-dark divide-y divide-border-light dark:divide-border-dark">
              <Row k="الرقم" v={<Ltr>{confirm}</Ltr>} />
              <Row k="الدولة والنوع" v={`${c.nameAr} · ${TYPE_LABEL[type]}`} />
              <Row k="الإيجار" v={`${moneyExact(offer.monthlyUsd)} / شهر`} />
              <Row k="التجديد" v="شهريًا من بطاقتك" />
            </div>
            <p className="text-muted-light dark:text-muted-dark">
              {needsDocs
                ? 'لن يُخصم شيء الآن — بعد اعتماد المستندات تدفع الشهر الأول ويتفعّل الرقم.'
                : 'يُدفع الشهر الأول الآن من بطاقتك المحفوظة، أو عبر Paymob لو مفيش بطاقة. وبعدها يتجدد شهريًا من نفس البطاقة.'}
            </p>
            <AnswererPicker mode={answerer} onMode={setAnswerer} menuId={menuId} onMenu={setMenuId} agentId={agentId} onAgent={setAgentId} voice={offer.caps.includes('voice')} />
            {offer.caps.includes('voice') && <RecordToggle checked={record} onChange={setRecord} />}
          </div>
        )}
      </Modal>
    </div>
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

function NumberSettings({ id, onClose }: { id: string | null; onClose: () => void }): JSX.Element {
  const n = useNumbersStore((s) => s.numbers.find((x) => x.id === id));
  const update = useNumbersStore((s) => s.update);
  const release = useNumbersStore((s) => s.release);
  const agents = useDataStore((s) => s.agents);
  const showToast = useUIStore((s) => s.showToast);
  const { confirm } = useConfirm();
  const [label, setLabel] = useState('');
  const [agentId, setAgentId] = useState('');
  const [forward, setForward] = useState('');
  const [autoRenew, setAutoRenew] = useState(true);
  const [record, setRecord] = useState(false);
  const [answerer, setAnswerer] = useState<Answerer>('agent');
  const [menuId, setMenuId] = useState('');
  useEffect(() => {
    if (!n) return;
    setLabel(n.label);
    setAgentId(n.route.id && agents.some((a) => a.id === n.route.id && !a.isAi) ? n.route.id : agents.find((a) => !a.isAi)?.id ?? '');
    setAnswerer(n.route.kind === 'ai' || n.route.kind === 'ivr' ? n.route.kind : 'agent');
    setMenuId(n.route.menuId ?? '');
    setForward(n.forwardTo ?? '');
    setAutoRenew(n.autoRenew);
    setRecord(!!n.record);
  }, [n?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (): void => {
    if (!n) return;
    if (forward && !/^\+\d{8,15}$/.test(forward.replace(/\s/g, ''))) return showToast('رقم التحويل لازم يكون بالصيغة الدولية، مثل +9689xxxxxxx', 'error');
    update(n.id, { label: label.trim() || n.label, route: routeFor(answerer, agentId, menuId, n.caps.includes('voice')), forwardTo: forward.replace(/\s/g, '') || undefined, autoRenew, record });
    showToast('تم حفظ إعدادات الرقم', 'success');
    onClose();
  };
  const doRelease = async (): Promise<void> => {
    if (!n) return;
    const ok = await confirm({
      title: 'إلغاء الرقم؟',
      message: `سيتوقف ${n.e164} فورًا ويرجع للمزوّد، ولا يمكن استرجاعه لاحقًا. لا يُسترد ما تبقّى من إيجار الشهر.`,
      variant: 'danger',
      confirmText: 'نعم، إلغاء الرقم',
    });
    if (!ok) return;
    release(n.id);
    showToast('تم إلغاء الرقم', 'success');
    onClose();
  };

  return (
    <Drawer open={!!n} onClose={onClose} title="إعدادات الرقم">
      {n && (
        <div className="p-5 space-y-4">
          <p className="text-h3 font-bold"><Ltr>{n.e164}</Ltr></p>
          <Input label="اسم الرقم" value={label} onChange={(e) => setLabel(e.target.value)} />
          <AnswererPicker mode={answerer} onMode={setAnswerer} menuId={menuId} onMenu={setMenuId} agentId={agentId} onAgent={setAgentId} voice={n.caps.includes('voice')} />
          <Input label="تحويل المكالمات إلى رقم آخر (اختياري)" value={forward} dir="ltr" placeholder="+9689xxxxxxx" onChange={(e) => setForward(e.target.value)} tip="لو حددت رقمًا، تُحوَّل المكالمات الواردة إليه بدل الفريق، وتُحسب دقائق التحويل كمكالمة صادرة." />
          <label className="flex items-center justify-between gap-3 rounded-xl border border-border-light dark:border-border-dark p-3">
            <span>
              <span className="block text-body font-semibold">تجديد تلقائي</span>
              <span className="block text-[12px] text-muted-light dark:text-muted-dark">يُدفع {moneyExact(n.monthlyUsd)} من بطاقتك كل شهر</span>
            </span>
            <input type="checkbox" checked={autoRenew} onChange={(e) => setAutoRenew(e.target.checked)} className="h-5 w-5 accent-primary" />
          </label>
          {n.caps.includes('voice') && <RecordToggle checked={record} onChange={setRecord} />}
          <div className="flex items-center justify-between gap-2 pt-2">
            <Button className="text-white" onClick={save}>حفظ</Button>
            <Button variant="ghost" className="text-danger" onClick={() => void doRelease()}>إلغاء الرقم</Button>
          </div>
        </div>
      )}
    </Drawer>
  );
}

/* ── اتصال أو رسالة ─────────────────────────────────────────────────── */
function Dialer({
  from,
  initialTo,
  initialMode,
  onClose,
}: {
  from?: string;
  initialTo?: string;
  initialMode?: 'call' | 'sms';
  onClose: () => void;
}): JSX.Element {
  const numbers = useNumbersStore((s) => s.numbers.filter((n) => n.status === 'active'));
  const balance = useNumbersStore((s) => s.balance);
  const setBalanceAlert = useNumbersStore((s) => s.setBalanceAlert);
  const logCall = useNumbersStore((s) => s.logCall);
  const sendSms = useNumbersStore((s) => s.sendSms);
  const showToast = useUIStore((s) => s.showToast);
  const [mode, setMode] = useState<'call' | 'sms'>(initialMode ?? 'call');
  // The number to use: the one asked for if it's active (and can text, for SMS), else the first that fits.
  const [fromId, setFromId] = useState(() => {
    const fits = (n: OwnedNumber): boolean => (initialMode === 'sms' ? n.caps.includes('sms') : true);
    const asked = numbers.find((n) => n.id === from);
    return (asked && fits(asked) ? asked : numbers.find(fits) ?? numbers[0])?.id ?? '';
  });
  const [to, setTo] = useState(initialTo ?? '');
  const [text, setText] = useState('');
  const [secs, setSecs] = useState<number | null>(null);
  const timer = useRef<number>();
  const fromNum = numbers.find((n) => n.id === fromId);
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
      setBalanceAlert('call_cut');
    }
  }, [secs]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = (): void => {
    if (!valid || !fromNum) return;
    if (balance < rate.callUsd) return setBalanceAlert('call_blocked');
    setSecs(0);
    timer.current = window.setInterval(() => setSecs((x) => (x === null ? null : x + 1)), 1000);
  };

  return (
    <Modal open onClose={() => (secs === null ? onClose() : undefined)} title="اتصال أو رسالة" size="md">
      <div className="space-y-4">
        <div className="inline-flex p-1 rounded-full bg-bg-light dark:bg-bg-dark border border-border-light dark:border-border-dark">
          {([['call', 'مكالمة', Phone], ['sms', 'رسالة SMS', MessageSquare]] as const).map(([k, l, Icon]) => (
            <button
              key={k}
              type="button"
              disabled={secs !== null}
              onClick={() => {
                setMode(k);
                // SMS needs a number that supports it: move to the first one that does.
                if (k === 'sms' && !numbers.find((n) => n.id === fromId)?.caps.includes('sms')) {
                  const first = numbers.find((n) => n.caps.includes('sms'));
                  if (first) setFromId(first.id);
                }
              }}
              className={cn('px-4 h-9 rounded-full text-small font-semibold inline-flex items-center gap-1.5', mode === k ? 'bg-primary text-white' : 'text-muted-light dark:text-muted-dark')}
              style={mode === k ? { color: '#fff' } : undefined}
            >
              <Icon className="h-4 w-4" /> {l}
            </button>
          ))}
        </div>
        <Select label="من رقم" value={fromId} disabled={secs !== null} onChange={(e) => setFromId(e.target.value)}>
          {numbers.map((n) => (
            <option key={n.id} value={n.id} disabled={mode === 'sms' && !n.caps.includes('sms')}>
              {n.e164} — {n.label}{mode === 'sms' && !n.caps.includes('sms') ? ' (لا يدعم SMS)' : ''}
            </option>
          ))}
        </Select>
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
                if (err === 'رصيد الاتصالات غير كافٍ') return setBalanceAlert('call_blocked');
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

/* ── شحن الرصيد ─────────────────────────────────────────────────────── */
function TopUpModal({ open, onClose, autoPreset = false }: { open: boolean; onClose: () => void; autoPreset?: boolean }): JSX.Element {
  const topUp = useNumbersStore((s) => s.topUp);
  const auto = useNumbersStore((s) => s.autoRecharge);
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
    setAuto({ ...auto, on: autoOn });
    onClose();
    payFlow({ kind: 'topup', usd: amount }, () => topUp(amount, `شحن رصيد — ${card ? cardLabel(card) : 'بطاقة'}`), 'تم شحن رصيد الاتصالات');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="شحن رصيد الاتصالات"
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
        <p className="text-[12px] text-muted-light dark:text-muted-dark">يُدفع من بطاقتك المحفوظة، أو عبر Paymob لو مفيش بطاقة. الدفع تجريبي حاليًا.</p>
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

type LogFilter = 'all' | 'call' | 'sms' | 'voicemail';

function Logs({ kind, onKind, canUse, canManage, onRedial }: { kind: LogFilter; onKind: (k: LogFilter) => void; canUse: boolean; canManage: boolean; onRedial: (from: string, to: string, mode: 'call' | 'sms') => void }): JSX.Element {
  const logs = useNumbersStore((s) => s.logs);
  const numbers = useNumbersStore((s) => s.numbers);
  const departments = useDataStore((s) => s.departments);
  const [details, setDetails] = useState<string | null>(null);
  const [vm, setVm] = useState<CommLog | null>(null);
  const list = useMemo(() => logs.filter((l) => kind === 'all' || (kind === 'voicemail' ? !!l.voicemail : l.kind.startsWith(kind))), [logs, kind]);
  return (
    <div className="space-y-3">
      <select value={kind} onChange={(e) => onKind(e.target.value as LogFilter)} aria-label="النوع" className="h-10 px-3 rounded-input border border-border-light dark:border-border-dark bg-white dark:bg-surface-dark text-body">
        <option value="all">الكل</option>
        <option value="call">المكالمات</option>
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
                {['النوع', 'من / إلى', 'رقمك', 'المدة', 'التكلفة', 'الوقت', 'التسجيل', ...(canUse ? [''] : [])].map((h, i) => <th key={i} className="text-start font-medium px-3 py-2.5 whitespace-nowrap">{h}</th>)}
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
                        <span className={cn('inline-flex items-center gap-1.5 font-medium', missed ? 'text-danger' : k.tone)}>
                          {missed ? <PhoneMissed className="h-4 w-4" /> : <k.Icon className="h-4 w-4" />} {missed ? 'مكالمة فائتة' : k.label}
                        </span>
                      )}
                      {l.ivr && <span className="flex items-center gap-1 whitespace-normal max-w-[15rem] text-[11.5px] text-muted-light dark:text-muted-dark mt-0.5"><ListTree className="h-3 w-3" /> {l.ivr.path}</span>}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap"><span className="inline-flex items-center gap-2"><Flag code={destOf(l.peer)?.code} /><Ltr>{l.peer}</Ltr></span></td>
                    <td className="px-3 py-2.5 whitespace-nowrap"><Ltr>{numbers.find((n) => n.id === l.numberId)?.e164 ?? '—'}</Ltr></td>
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
                          <IconAction label="اتصال" onClick={() => onRedial(l.numberId, l.peer, 'call')}><Phone className="h-4 w-4" /></IconAction>
                          <IconAction
                            label={numbers.find((n) => n.id === l.numberId)?.caps.includes('sms') ? 'إرسال رسالة' : 'رقمك لا يدعم الرسائل'}
                            disabled={!numbers.find((n) => n.id === l.numberId)?.caps.includes('sms')}
                            onClick={() => onRedial(l.numberId, l.peer, 'sms')}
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
            {canUse && (
              <div className="flex gap-2">
                <Button size="sm" className="text-white" onClick={() => { setVm(null); onRedial(vm.numberId, vm.peer, 'call'); }}><Phone className="h-4 w-4" /> معاودة الاتصال</Button>
                {numbers.find((n) => n.id === vm.numberId)?.caps.includes('sms') && (
                  <Button size="sm" variant="secondary" onClick={() => { setVm(null); onRedial(vm.numberId, vm.peer, 'sms'); }}><MessageSquare className="h-4 w-4" /> رسالة</Button>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

const TX_LABEL = { topup: 'شحن', rental: 'إيجار رقم', call: 'مكالمة', sms: 'رسالة' } as const;

function TxList(): JSX.Element {
  const tx = useNumbersStore((s) => s.tx);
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

/** Who answers a number's calls: an agent, or the AI voice assistant with an agent as backup. */
type Answerer = 'agent' | 'ai' | 'ivr';

/** Who answers calls on a number: a person, the AI voice assistant, or a voice menu (IVR). */
function AnswererPicker({
  mode,
  onMode,
  menuId,
  onMenu,
  agentId,
  onAgent,
  voice,
}: {
  mode: Answerer;
  onMode: (v: Answerer) => void;
  menuId: string;
  onMenu: (id: string) => void;
  agentId: string;
  onAgent: (id: string) => void;
  voice: boolean;
}): JSX.Element {
  const allAgents = useDataStore((s) => s.agents);
  const agents = useMemo(() => allAgents.filter((a) => !a.isAi), [allAgents]);
  const menus = useIvrStore((s) => s.menus);
  const availability = voiceAvailability();
  const aiBlocked = availability !== 'available';
  const choices: [Answerer, string, string, JSX.Element][] = [
    ['agent', 'موظف', 'ترن المكالمة عند الموظف المسؤول', <Phone key="p" className="h-4 w-4 text-primary" />],
    ['ai', 'المساعد الصوتي (AI)', aiBlocked ? VOICE_BLOCKED[availability as Exclude<VoiceAvailability, 'available'>].title : 'يرد ويجمع البيانات ويلخّص المكالمة', <Bot key="b" className="h-4 w-4 text-violet-600" />],
    ['ivr', 'قائمة صوتية (IVR)', menus.length ? 'يختار المتصل القسم بالضغط على الأرقام' : 'أنشئ قائمة أولًا من تاب «الرد الآلي (IVR)»', <ListTree key="l" className="h-4 w-4 text-amber-600" />],
  ];
  return (
    <div className="space-y-2">
      {voice && (
        <div>
          <p className="text-small font-medium mb-1.5">من يرد على المكالمات؟</p>
          <div className="grid grid-cols-1 gap-2">
            {choices.map(([v, t, d, icon]) => (
              <button
                key={v}
                type="button"
                disabled={(v === 'ai' && aiBlocked) || (v === 'ivr' && menus.length === 0)}
                onClick={() => { onMode(v); if (v === 'ivr' && !menus.some((m) => m.id === menuId)) onMenu(menus[0]?.id ?? ''); }}
                className={cn('text-start rounded-xl border px-3 py-2.5 transition-colors disabled:cursor-not-allowed disabled:opacity-50', mode === v ? 'border-primary bg-primary/5 ring-1 ring-primary/30' : 'border-border-light dark:border-border-dark hover:border-primary/40')}
              >
                <span className="flex items-center gap-1.5 font-semibold text-small">{icon} {t}<span className="font-normal text-[11.5px] text-muted-light dark:text-muted-dark ms-1">— {d}</span></span>
              </button>
            ))}
          </div>
        </div>
      )}
      {voice && mode === 'ivr' && (
        <Select label="القائمة الصوتية" value={menuId} onChange={(e) => onMenu(e.target.value)}>
          {menus.map((m) => <option key={m.id} value={m.id}>{m.name}{m.active ? '' : ' (متوقفة)'}</option>)}
        </Select>
      )}
      <Select label={mode === 'agent' || !voice ? 'الموظف المسؤول عن الرقم' : 'الموظف الاحتياطي'} value={agentId} onChange={(e) => onAgent(e.target.value)}>
        {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </Select>
      <p className="text-[12px] text-muted-light dark:text-muted-dark">
        {!voice || mode === 'agent'
          ? 'ترن عنده المكالمات الواردة وتصله الرسائل على هذا الرقم.'
          : mode === 'ai'
            ? `تتحوّل إليه المكالمة إذا طلب المتصل موظفًا، وتصله الرسائل. دقيقة المساعد ${rateMoney(VOICE_AI.perMinUsd)} من رصيد الاتصالات، إضافة إلى دقيقة الخط.`
            : 'ترن عنده المكالمة لو القائمة متوقفة، وتصله الرسائل. دقائق القائمة تُحتسب كمكالمة واردة.'}
      </p>
    </div>
  );
}

/** The route a number gets from the picker. */
function routeFor(mode: Answerer, agentId: string, menuId: string, voice: boolean): OwnedNumber['route'] {
  if (!voice || mode === 'agent') return { kind: 'agent', id: agentId };
  return mode === 'ai' ? { kind: 'ai', id: agentId } : { kind: 'ivr', id: agentId, menuId };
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
  caller,
  name,
  autoStart,
  onLogged,
}: {
  numberId: string | null;
  caller: string;
  name: string;
  autoStart?: boolean;
  onLogged?: (logId: string) => void;
}): JSX.Element {
  const logAiCall = useNumbersStore((s) => s.logAiCall);
  const greeting = useNumbersStore((s) => s.voiceAgent.greeting);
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
  };
  useEffect(() => clear, []);
  const finish = (elapsed: number): void => {
    clear();
    setPhase('ended');
    const id = logAiCall(numberId, caller, name, Math.max(20, elapsed * 9), scenario);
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
      }, t));
      t += 1400 + ln.text.length * 25;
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
function VoiceAssistant({ canManage, canUse, onSettings }: { canManage: boolean; canUse: boolean; onSettings: (id: string) => void }): JSX.Element {
  const settings = useNumbersStore((s) => s.voiceAgent);
  const save = useNumbersStore((s) => s.setVoiceAgent);
  const numbers = useNumbersStore((s) => s.numbers);
  const allLogs = useNumbersStore((s) => s.logs);
  const logs = useMemo(() => allLogs.filter((l) => l.ai), [allLogs]);
  const showToast = useUIStore((s) => s.showToast);
  const [form, setForm] = useState(settings);
  const articleCount = useKnowledgeStore((s) => s.articles.length);
  const allIntegrations = useIntegrationStore((s) => s.integrations);
  const integrations = useMemo(() => allIntegrations.filter((i) => i.status !== 'disconnected'), [allIntegrations]);
  const [caller, setCaller] = useState('+96891234567');
  const [name, setName] = useState('');
  const [testKey, setTestKey] = useState(0);
  const [details, setDetails] = useState<string | null>(null);
  const aiNumbers = numbers.filter((n) => n.route.kind === 'ai');
  const callerOk = /^\+\d{8,15}$/.test(caller.replace(/\s/g, ''));
  const toggle = (k: VoiceField): void =>
    setForm((f) => ({ ...f, collect: f.collect.includes(k) ? f.collect.filter((x) => x !== k) : [...f.collect, k] }));
  const navigate = useNavigate();
  const sample = useVoiceSample();
  const availability = voiceAvailability();
  const setDialect = (dialect: VoiceDialect): void =>
    setForm((f) => ({ ...f, dialect, voice: voicesFor(dialect).some((v) => v.id === f.voice) ? f.voice : defaultVoice(dialect) }));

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
      <div className="rounded-xl bg-violet-500/5 border border-violet-500/20 p-4 flex items-start gap-3">
        <Bot className="h-5 w-5 text-violet-600 flex-shrink-0 mt-0.5" />
        <div className="text-small">
          <p className="font-semibold">مساعد صوتي بالذكاء الاصطناعي يرد على مكالمات أرقامك</p>
          <p className="text-muted-light dark:text-muted-dark mt-0.5">
            يرحّب بالمتصل، ويفهم طلبه، ويجمع بياناته، ثم يلخّص المكالمة وتظهر في المحادثات. اختر الأرقام التي يرد عليها من إعدادات كل رقم.
            التكلفة {rateMoney(VOICE_AI.perMinUsd)} / دقيقة من رصيد الاتصالات، إضافة إلى دقيقة الخط (والتسجيل إن كان مفعّلًا).
            أقصى مدة للمكالمة {VOICE_AI.maxCallMinutes} دقائق، وبعدها تتحوّل للموظف الاحتياطي. وحتى {VOICE_AI.maxConcurrentCalls} مكالمات في نفس الوقت.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Settings */}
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
          <div>
            <p className="text-small font-medium mb-1.5">الأرقام التي يرد عليها</p>
            {aiNumbers.length === 0 ? (
              <p className="text-[12px] text-muted-light dark:text-muted-dark">لا يوجد رقم بعد — اختر «المساعد الصوتي (AI)» من إعدادات الرقم.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {aiNumbers.map((n) => (
                  <button key={n.id} type="button" onClick={() => canManage && onSettings(n.id)} className="text-[12px] px-2.5 py-1 rounded-full bg-primary/10 text-primary inline-flex items-center gap-1.5">
                    <Flag code={n.country} /> <Ltr>{n.e164}</Ltr>
                  </button>
                ))}
              </div>
            )}
          </div>
          {canManage && (
            <Button className="text-white" onClick={() => { save(form); showToast('تم حفظ إعدادات المساعد الصوتي', 'success'); }}>
              <Check className="h-4 w-4" /> حفظ
            </Button>
          )}
        </section>

        {/* Test call */}
        <section className="rounded-card border border-border-light dark:border-border-dark p-4 lg:p-5 space-y-4">
          <div>
            <h3 className="text-body font-bold">تجربة الاتصال</h3>
            <p className="text-small text-muted-light dark:text-muted-dark mt-0.5">تحدّث مع المساعد الصوتي من المتصفح، وبعد انتهاء المكالمة تظهر نتيجتها.</p>
          </div>
          {canUse ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Input label="رقم المتصل" dir="ltr" value={caller} onChange={(e) => setCaller(e.target.value)} />
                <Input label="اسم المتصل (اختياري)" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <p className="text-[12px] text-muted-light dark:text-muted-dark -mt-2">
                {callerOk ? 'رقم تجريبي يُسجَّل كرقم المتصل، ولن نتصل به. تُحتسب دقيقة المساعد فقط.' : 'أدخل رقم هاتف صحيح'}
              </p>
              {callerOk && <AiCallPanel key={testKey} numberId={null} caller={caller.replace(/\s/g, '')} name={name.trim()} onLogged={() => undefined} />}
              {!callerOk && <Button disabled className="w-full" onClick={() => setTestKey((k) => k + 1)}>بدء المكالمة</Button>}
            </>
          ) : (
            <p className="text-small text-muted-light dark:text-muted-dark">ليس لديك صلاحية لتجربة الاتصال.</p>
          )}
        </section>
      </div>

      {/* History */}
      <div>
        <h3 className="text-body font-bold mb-2">سجل مكالمات المساعد</h3>
        {logs.length === 0 ? (
          <p className="text-small text-muted-light dark:text-muted-dark py-6 text-center">لا توجد مكالمات بعد.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border-light dark:border-border-dark">
            <table className="w-full text-small">
              <thead className="bg-bg-light dark:bg-bg-dark text-muted-light dark:text-muted-dark">
                <tr>{['التاريخ', 'المتصل', 'الملخص', 'الأهمية', 'التكلفة', ''].map((h, i) => <th key={i} className="text-start font-medium px-3 py-2.5 whitespace-nowrap">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-border-light dark:divide-border-dark">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-3 py-2.5 whitespace-nowrap text-muted-light dark:text-muted-dark">{when(l.at)}{l.test && <span className="block text-[11px]">تجربة</span>}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {l.ai?.fields.caller_name && l.ai.fields.caller_name !== '—' && <span className="block font-medium">{l.ai.fields.caller_name}</span>}
                      <Ltr>{l.peer}</Ltr>
                    </td>
                    <td className="px-3 py-2.5 min-w-[16rem]">{l.ai?.summary}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{l.ai?.fields.urgency ? URGENCY_LABEL[l.ai.fields.urgency] : '—'}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{rateMoney(l.costUsd)}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <button type="button" onClick={() => setDetails(l.id)} className="text-[12px] font-semibold text-primary hover:underline">التفاصيل</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <CallDetailsModal logId={details} onClose={() => setDetails(null)} canDownload={canManage} />
    </div>
  );
}

/** «رصيد الاتصالات نفد» — opens when the balance can't cover one minute, a call is refused, or a call is cut. */
function BalanceAlertModal({ canTopUp, onTopUp }: { canTopUp: boolean; onTopUp: (auto: boolean) => void }): JSX.Element {
  const reason = useNumbersStore((s) => s.balanceAlert);
  const close = useNumbersStore((s) => s.setBalanceAlert);
  const balance = useNumbersStore((s) => s.balance);
  const autoOn = useNumbersStore((s) => s.autoRecharge.on);
  const lead =
    reason === 'call_blocked'
      ? 'لا يمكن إتمام العملية: رصيدك لا يكفي.'
      : reason === 'call_cut'
        ? 'انتهت المكالمة لأن رصيد الاتصالات نفد.'
        : 'رصيدك لم يعد يكفي لدقيقة اتصال واحدة.';
  const go = (auto: boolean): void => {
    close(null);
    onTopUp(auto);
  };
  return (
    <Modal
      open={!!reason}
      onClose={() => close(null)}
      title="رصيد الاتصالات نفد"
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
          <li>لن تتمكن من إجراء مكالمات أو إرسال رسائل.</li>
          <li>المكالمات الواردة وردود المساعد الصوتي تتوقف حتى تشحن الرصيد.</li>
          <li>أرقامك تبقى مفعّلة، فإيجارها يُدفع من بطاقتك.</li>
        </ul>
        {!canTopUp && <p className="text-[12px] text-muted-light dark:text-muted-dark">تواصل مع مسؤول الحساب لشحن الرصيد.</p>}
      </div>
    </Modal>
  );
}

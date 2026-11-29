import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronLeft, ChevronRight, Wallet, TrendingDown, Plus, Check, Zap, Eye, Download, PauseCircle, CreditCard, Pencil } from 'lucide-react';
import { Button, Card, Modal, Input } from '@components/ui';
import { lastPaidUsd, spendOrder, useAIBalanceStore, type BalanceInvoice, type BalanceTx, type LotKind } from '@/store/useAIBalanceStore';
import { usePaymentMethodsStore, cardLabel } from '@/store/usePaymentMethodsStore';
import { useUIStore } from '@/store/useUIStore';
import { FEATURES, noise } from '@components/ai/AIUsageDetails';
import { printAsPdf } from '@/utils/csv';
import { formatDate } from '@/utils/format';
import { formatMoney } from '@/utils/money';
import { cn } from '@/utils/cn';
import {
  BALANCE_SETTINGS,
  clientCurrency,
  customBounds,
  CUSTOM_PACK as CUSTOM,
  packById,
  packsFor,
  exactLocal,
  moneyExact,
  moneyPrice,
  priceLocal,
  tokenLabel,
  tokensFor,
} from '@/utils/aiBalance';

/**
 * The top-up packs (up to 6) plus «مبلغ آخر»: choosing it opens a field for any amount between the
 * admin's minimum and maximum. The client's own pack is marked, even if it was disabled.
 */
function AmountPicker({
  pack,
  onPack,
  currentPackId,
  custom,
  onCustom,
  compact = false,
}: {
  compact?: boolean;
  pack: string | null;
  onPack: (id: string) => void;
  currentPackId: string | null;
  custom: string;
  onCustom: (v: string) => void;
}): JSX.Element {
  const packs = packsFor(currentPackId);
  const c = clientCurrency();
  const { min, max } = customBounds(c);
  const customOn = pack === CUSTOM;
  const n = Number(custom);
  const customErr = customOn && custom.trim() !== '' && (!Number.isFinite(n) || n < min || n > max);
  return (
    <div className="space-y-3">
      <div className={cn('grid grid-cols-2 gap-3', !compact && 'sm:grid-cols-3')}>
        {packs.map((p) => {
          const selected = pack === p.id;
          const mine = p.id === currentPackId;
          const badge = mine ? 'باقتك الحالية' : p.id === BALANCE_SETTINGS.popularPackId ? 'الأكثر طلبًا' : null;
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onPack(p.id)}
              className={cn(
                'relative rounded-card border-2 px-3 pb-3 pt-4 text-center transition-all hover:-translate-y-0.5 hover:shadow-md',
                selected ? 'border-primary bg-primary/5 shadow-md shadow-primary/10' : 'border-border-light dark:border-border-dark hover:border-primary/40 bg-white dark:bg-surface-dark',
              )}
            >
              {badge && (
                <span
                  className={cn(
                    'absolute -top-2.5 start-1/2 ltr:-translate-x-1/2 rtl:translate-x-1/2 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-bold shadow-sm',
                    mine ? 'bg-success text-white' : 'bg-gradient-to-l from-primary to-primary-dark text-white',
                  )}
                  style={{ color: '#fff' }}
                >
                  {badge}
                </span>
              )}
              {selected && (
                <span className="absolute top-2 end-2 h-5 w-5 rounded-full bg-primary text-white flex items-center justify-center" style={{ color: '#fff' }}>
                  <Check className="h-3 w-3" />
                </span>
              )}
              <span className={cn('mx-auto mb-1.5 h-8 w-8 rounded-lg flex items-center justify-center', selected ? 'bg-primary text-white' : 'bg-primary/10 text-primary')} style={selected ? { color: '#fff' } : undefined}>
                <Zap className="h-4 w-4" />
              </span>
              <span className="block text-h3 font-extrabold tabular-nums">{moneyPrice(p.usd)}</span>
              <span className="block text-small text-muted-light dark:text-muted-dark">≈ {tokenLabel(tokensFor(p.usd))} توكن</span>
            </button>
          );
        })}
      </div>

      {/* «مبلغ آخر»: a card like the packs; choosing it opens the amount field inside it. */}
      <div
        className={cn(
          'rounded-card border-2 transition-colors',
          customOn ? 'border-primary bg-primary/5' : 'border-dashed border-border-light dark:border-border-dark hover:border-primary/40 bg-white dark:bg-surface-dark',
        )}
      >
        <button type="button" aria-pressed={customOn} onClick={() => onPack(CUSTOM)} className="w-full flex items-center gap-3 px-4 py-3 text-start">
          <span className={cn('h-8 w-8 rounded-lg flex items-center justify-center flex-shrink-0', customOn ? 'bg-primary text-white' : 'bg-primary/10 text-primary')} style={customOn ? { color: '#fff' } : undefined}>
            <Pencil className="h-4 w-4" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-body font-bold">مبلغ آخر</span>
            <span className="block text-small text-muted-light dark:text-muted-dark">
              اشحن أي مبلغ من {formatMoney(min, c.code)} إلى {formatMoney(max, c.code)}
            </span>
          </span>
          {customOn && (
            <span className="h-5 w-5 rounded-full bg-primary text-white flex items-center justify-center flex-shrink-0" style={{ color: '#fff' }}>
              <Check className="h-3 w-3" />
            </span>
          )}
        </button>
        {customOn && (
          <div className="px-4 pb-4">
            <div className="relative">
              <input
                autoFocus
                inputMode="decimal"
                dir="ltr"
                value={custom}
                onChange={(e) => onCustom(e.target.value.replace(/[^\d.]/g, ''))}
                placeholder={`${min} – ${max}`}
                aria-label="المبلغ"
                aria-invalid={customErr}
                className={cn(
                  'w-full h-11 rounded-input border bg-white dark:bg-surface-dark pl-3 pr-14 text-body tabular-nums focus:outline-none',
                  customErr ? 'border-danger' : 'border-border-light dark:border-border-dark focus:border-primary',
                )}
              />
              <span className="absolute top-1/2 -translate-y-1/2 right-3 text-small text-muted-light dark:text-muted-dark">{formatMoney(0, c.code).replace(/[\d,\s\u200f\u200e]/g, '').replace(/^\.+|\.+$/g, '')}</span>
            </div>
            <p className={cn('text-[12px] mt-1.5', customErr ? 'text-danger' : 'text-muted-light dark:text-muted-dark')}>
              {customErr
                ? `المبلغ لازم يكون بين ${formatMoney(min, c.code)} و ${formatMoney(max, c.code)}`
                : n > 0
                  ? `≈ ${tokenLabel(tokensFor(n / c.rate))} توكن`
                  : `الحد الأدنى ${formatMoney(min, c.code)} · الحد الأقصى ${formatMoney(max, c.code)}`}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/** Resolves the chosen pack — or «مبلغ آخر» — to USD and what the client pays. */
function resolveAmount(packId: string | null, currentPackId: string | null, custom: string): { usd: number; paidLocal: number; packId: string } | string {
  const c = clientCurrency();
  if (packId === CUSTOM) {
    const n = Number(custom);
    const { min, max } = customBounds(c);
    if (!custom.trim() || !Number.isFinite(n)) return 'اكتب المبلغ';
    if (n < min || n > max) return `المبلغ لازم يكون بين ${formatMoney(min, c.code)} و ${formatMoney(max, c.code)}`;
    return { usd: Math.round((n / c.rate) * 100) / 100, paidLocal: n, packId: CUSTOM };
  }
  const p = packId ? packsFor(currentPackId).find((x) => x.id === packId) : undefined;
  if (!p) return 'اختر باقة';
  return { usd: p.usd, paidLocal: priceLocal(p.usd, c), packId: p.id };
}

/** Payment methods are managed in Settings › المالية — here we only show the default card and link there. */
const PAYMENT_SETTINGS = '/settings?tab=finance';

function PaymentMethodPicker({ selectedId, onSelect }: { selectedId: string; onSelect: (id: string) => void }): JSX.Element {
  const cards = usePaymentMethodsStore((s) => s.cards);
  if (cards.length === 0) {
    return (
      <div className="rounded-input border border-dashed border-warning/60 bg-warning/5 px-3 py-3 text-small">
        لا توجد وسيلة دفع محفوظة.{' '}
        <Link to={PAYMENT_SETTINGS} className="text-primary font-semibold hover:underline">أضف بطاقة من الإعدادات</Link>
      </div>
    );
  }
  const card = cards.find((c) => c.id === selectedId) ?? cards[0];
  return (
    <div className="space-y-1.5">
      {cards.length > 1 ? (
        <select
          aria-label="طريقة الدفع"
          value={card.id}
          onChange={(e) => onSelect(e.target.value)}
          dir="ltr"
          className="w-full h-11 rounded-input border border-border-light dark:border-border-dark bg-white dark:bg-surface-dark px-3 text-body focus:border-primary focus:outline-none"
        >
          {cards.map((c) => (
            <option key={c.id} value={c.id}>{cardLabel(c)}{c.isDefault ? ' (افتراضية)' : ''}</option>
          ))}
        </select>
      ) : (
        <div className="flex items-center gap-2 rounded-input border border-border-light dark:border-border-dark px-3 py-2.5 text-body">
          <CreditCard className="h-4 w-4 text-muted-light dark:text-muted-dark" />
          <span dir="ltr">{cardLabel(card)}</span>
        </div>
      )}
      <Link to={PAYMENT_SETTINGS} className="inline-block text-small text-primary font-semibold hover:underline">إعدادات الدفع</Link>
    </div>
  );
}

/** Prepaid assistant balance — the "connect through us" source of the AI module. Mock data for now. */
const TX_PAGE_SIZE = 10;

const TX_LABEL: Record<BalanceTx['type'], string> = {
  topup: 'شحن',
  auto: 'شحن',
  usage: 'استهلاك',
  gift: 'رصيد مجاني',
  plan: 'توكنز الباقة',
  expire: 'انتهاء توكنز الباقة',
  settings: 'إعدادات',
};

interface FeatureShare { label: string; uses: number; tokens: number; usd: number; pct: number }

/** Splits one usage entry across the features that consumed its tokens (deterministic mock mix). */
function featureBreakdown(t: BalanceTx): FeatureShare[] {
  const usd = -t.usd;
  const totalTokens = (usd / BALANCE_SETTINGS.pricePerMillionUsd) * 1_000_000;
  const w = FEATURES.map((f, i) => (f.perDay > 0 ? f.perDay * (0.5 + noise(t.id * 13 + i * 7 + 1)) * (f.tokens / 1000) : 0));
  const sum = w.reduce((a, b) => a + b, 0) || 1;
  return FEATURES
    .map((f, i) => {
      const share = w[i] / sum;
      const tokens = Math.round(totalTokens * share);
      return { label: f.label, uses: Math.max(share > 0 ? 1 : 0, Math.round(tokens / f.tokens)), tokens, usd: usd * share, pct: share * 100 };
    })
    .filter((x) => x.tokens > 0)
    .sort((a, b) => b.tokens - a.tokens);
}

interface LedgerUse { tx: BalanceTx; amount: number }
interface LedgerRow extends BalanceTx {
  /** Balance right after this entry. */
  balance: number;
  /** For a credit: the usage entries that drew from it, oldest first. */
  uses: LedgerUse[];
  /** For a credit: what is left of it. */
  leftInLot: number;
}

/**
 * The cash-flow ledger: every entry with its running balance (oldest to newest), returned
 * newest first. Usage is charged in the same order as the balance itself: plan tokens first
 * (soonest to expire first, and only while still valid), then top-ups, then free credit — so
 * each credit can list the usage items it paid for.
 */
function buildLedger(tx: BalanceTx[]): LedgerRow[] {
  const asc = tx
    .filter((t) => t.type !== 'settings')
    .slice()
    .sort((a, b) => a.at.localeCompare(b.at) || a.id - b.id);
  const rows: LedgerRow[] = [];
  const lots: (LedgerRow & { kind: LotKind })[] = [];
  const kindOf = (t: BalanceTx): LotKind => (t.type === 'plan' ? 'plan' : t.type === 'gift' ? 'gift' : 'topup');
  let running = 0;
  for (const t of asc) {
    running = Math.round((running + t.usd) * 1e6) / 1e6;
    const row: LedgerRow = { ...t, balance: running, uses: [], leftInLot: t.usd > 0 ? t.usd : 0 };
    if (t.usd > 0) lots.push({ ...row, kind: kindOf(t) } as LedgerRow & { kind: LotKind });
    else if (t.type === 'expire') {
      const lot = lots.find((l) => l.id === t.ref);
      if (lot) lot.leftInLot = 0;
    } else if (t.type === 'usage') {
      let need = -t.usd;
      const valid = lots.filter((l) => l.kind !== 'plan' || !l.expiresAt || l.expiresAt > t.at);
      for (const lot of spendOrder(valid)) {
        if (need <= 1e-9) break;
        const take = Math.min(lot.leftInLot, need);
        if (take <= 0) continue;
        lot.leftInLot = Math.round((lot.leftInLot - take) * 1e6) / 1e6;
        lot.uses.push({ tx: t, amount: take });
        need -= take;
      }
    }
    rows.push(row);
  }
  // Credits were tracked on copies; copy their uses and remainder back onto the rows.
  lots.forEach((l) => {
    const r = rows.find((x) => x.id === l.id);
    if (r) {
      r.uses = l.uses;
      r.leftInLot = l.leftInLot;
    }
  });
  return rows.reverse();
}

/** Shown under «مساعد Qhub» in the connection card: pick a pack (or amount) and go to checkout. */
export function BalancePackPicker(): JSX.Element {
  const showToast = useUIStore((s) => s.showToast);
  const navigate = useNavigate();
  const defaultCard = usePaymentMethodsStore((st) => st.cards.find((c) => c.isDefault) ?? st.cards[0] ?? null);
  const currentPackId = useAIBalanceStore((s) => s.packId);
  const [pack, setPack] = useState<string | null>(null);
  const [custom, setCustom] = useState('');
  const submit = (): void => {
    if (!defaultCard) return showToast('أضف وسيلة دفع من الإعدادات أولًا', 'error');
    const r = resolveAmount(pack, currentPackId, custom);
    if (typeof r === 'string') return showToast(r, 'error');
    navigate('/ai-settings/checkout', { state: { usd: r.usd, paidLocal: r.paidLocal, packId: r.packId, cardId: defaultCard.id } });
  };
  return (
    <div className="space-y-4 rounded-xl border border-primary/20 bg-gradient-to-br from-primary/[0.04] to-transparent p-4">
      <div className="flex items-center gap-2.5">
        <span className="h-9 w-9 rounded-lg bg-gradient-to-br from-primary to-primary-dark text-white flex items-center justify-center shadow-sm" style={{ color: '#fff' }}>
          <Wallet className="h-4 w-4" />
        </span>
        <div>
          <p className="text-body font-bold">اختر باقة الرصيد</p>
          <p className="text-[11.5px] text-muted-light dark:text-muted-dark">تُضاف إلى رصيدك فور إتمام الدفع</p>
        </div>
      </div>
      <AmountPicker compact pack={pack} onPack={setPack} currentPackId={currentPackId} custom={custom} onCustom={setCustom} />
      <Button className="text-white w-full" onClick={submit} disabled={!pack}>الانتقال للدفع</Button>
    </div>
  );
}

export default function AIBalancePanel({ usage, description }: { usage?: ReactNode; description?: ReactNode }): JSX.Element {
  const store = useAIBalanceStore();
  const showToast = useUIStore((s) => s.showToast);
  const balance = store.balance();
  const currency = clientCurrency();

  const [topUpOpen, setTopUpOpen] = useState(false);
  const [pack, setPack] = useState<string | null>(null);
  const [custom, setCustom] = useState('');
  const [invoice, setInvoice] = useState<BalanceInvoice | null>(null);
  const defaultCard = usePaymentMethodsStore((st) => st.cards.find((c) => c.isDefault) ?? st.cards[0] ?? null);
  const navigate = useNavigate();
  const [cardId, setCardId] = useState('');

  const usedPct = store.base > 0 ? Math.min(100, Math.max(0, ((store.base - balance) / store.base) * 100)) : 0;
  const spent = Math.min(store.base, Math.max(0, store.base - balance));

  const [txPage, setTxPage] = useState(0);
  const [txType, setTxType] = useState<BalanceTx['type'] | 'all'>('all');
  const ledger = useMemo(() => buildLedger(store.tx), [store.tx]);
  const filteredTx = useMemo(
    () => (txType === 'all' ? ledger : ledger.filter((t) => (txType === 'topup' ? t.type === 'topup' || t.type === 'auto' : txType === 'plan' ? t.type === 'plan' || t.type === 'expire' : t.type === txType))),
    [ledger, txType],
  );
  const myPack = packById(store.packId);
  const lastPaid = lastPaidUsd(store.tx);
  const planTokens = store.planTokens();
  const [openLot, setOpenLot] = useState<number | null>(null);
  const txTotalPages = Math.max(1, Math.ceil(filteredTx.length / TX_PAGE_SIZE));
  const txSafePage = Math.min(txPage, txTotalPages - 1);
  const txStart = txSafePage * TX_PAGE_SIZE;
  const pageTx = useMemo(() => filteredTx.slice(txStart, txStart + TX_PAGE_SIZE), [filteredTx, txStart]);

  const openTopUp = (): void => {
    setPack(store.packId && packsFor(store.packId).some((p) => p.id === store.packId) ? store.packId : null);
    setCustom('');
    setCardId(defaultCard?.id ?? '');
    setTopUpOpen(true);
  };

  const submitTopUp = (): void => {
    if (!defaultCard) return showToast('أضف وسيلة دفع من الإعدادات أولًا', 'error');
    const r = resolveAmount(pack, store.packId, custom);
    if (typeof r === 'string') return showToast(r, 'error');
    setTopUpOpen(false);
    navigate('/ai-settings/checkout', { state: { usd: r.usd, paidLocal: r.paidLocal, packId: r.packId, cardId: cardId || defaultCard.id } });
  };

  const downloadInvoice = (inv: BalanceInvoice): void => {
    printAsPdf(
      `Invoice ${inv.number}`,
      `<h1>فاتورة #${inv.number}</h1>
       <p class="muted">${formatDate(inv.at)}</p>
       <table>
         <thead><tr><th>البيان</th><th class="right">المبلغ</th></tr></thead>
         <tbody><tr><td>${inv.description}</td><td class="right">${formatMoney(inv.amount, inv.currency)}</td></tr></tbody>
       </table>
       <table>
         <tr><td>طريقة الدفع</td><td class="right">${inv.card}</td></tr>
         <tr><td><strong>الإجمالي المدفوع</strong></td><td class="right"><strong>${formatMoney(inv.amount, inv.currency)}</strong></td></tr>
       </table>`,
    );
  };

  return (
    <div className="space-y-5">
      {/* Balance hero — the same banner language as «نظرة عامة»: the one number that
          matters (what is left) is the headline, with top-up next to it. */}
      <div className="relative overflow-hidden bg-gradient-to-l from-primary to-primary-dark text-white rounded-card p-5 lg:p-6 shadow-lg">
        <span aria-hidden className="pointer-events-none absolute -top-20 -start-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex items-start justify-between flex-wrap gap-5">
          <div className="flex items-center gap-5 min-w-0">
            <div className="h-20 w-20 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center flex-shrink-0 ring-1 ring-white/20">
              <Wallet className="h-10 w-10 text-white/90" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-small font-semibold opacity-90">رصيد المساعد الذكي</p>
                <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ring-1', store.stopped ? 'bg-danger/30 ring-white/20' : 'bg-white/15 ring-white/20')}>
                  <span className={cn('h-1.5 w-1.5 rounded-full', store.stopped ? 'bg-white' : 'bg-emerald-300 animate-pulse')} />
                  {store.stopped ? 'متوقف' : 'يعمل'}
                </span>
              </div>
              <p className="text-[34px] lg:text-[40px] font-extrabold leading-tight tabular-nums mt-1">{moneyExact(balance)}</p>
              <p className="text-small opacity-85">
                ≈ {tokenLabel(tokensFor(Math.max(0, balance - BALANCE_SETTINGS.minBalanceUsd)))} توكن متبقية · {description ?? <>يعمل المساعد بنموذج {BALANCE_SETTINGS.modelName}.</>}
              </p>
              {planTokens && (
                <p className="text-[12px] opacity-90 mt-1">
                  منها توكنز باقتك المجانية: <b className="tabular-nums">{tokenLabel(tokensFor(planTokens.usd))}</b> توكن · تنتهي في {formatDate(planTokens.expiresAt)} · تُستهلك أولًا
                </p>
              )}
              {myPack && (
                <p className="text-[12px] opacity-90 mt-0.5">
                  باقة الشحن: <b className="tabular-nums">{moneyPrice(lastPaid ?? myPack.usd)}</b>
                  {lastPaid !== null && Math.abs(lastPaid - myPack.usd) > 1e-9 && <> · التجديد القادم <b className="tabular-nums">{moneyPrice(myPack.usd)}</b></>}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-2.5 bg-white/10 backdrop-blur px-3.5 py-2.5 rounded-xl ring-1 ring-white/15">
              <div className="h-8 w-8 rounded-lg bg-white/15 flex items-center justify-center flex-shrink-0">
                <TrendingDown className="h-4 w-4" />
              </div>
              <div className="leading-tight">
                <p className="text-[10px] opacity-75 font-medium">استهلاك هذا الشهر</p>
                <p className="text-body font-bold tabular-nums">{tokenLabel(store.usedMonthTokens)} توكن</p>
              </div>
            </div>
            <button
              type="button"
              onClick={openTopUp}
              className="h-[52px] px-5 rounded-xl bg-white text-primary text-body font-bold inline-flex items-center gap-1.5 shadow-sm hover:bg-white/90 transition-colors"
            >
              <Plus className="h-4 w-4" /> شحن الرصيد
            </button>
          </div>
        </div>

        <div className="relative mt-5 rounded-xl bg-white/10 ring-1 ring-white/15 px-4 py-3">
          <div className="flex items-center justify-between gap-3 flex-wrap text-small">
            <span className="font-semibold">الاستهلاك من آخر شحنة</span>
            <span className="opacity-90">
              <b className="tabular-nums">{moneyExact(spent)}</b> من <b className="tabular-nums">{moneyExact(store.base)}</b> · <b className="tabular-nums">{Math.round(usedPct)}%</b>
            </span>
          </div>
          <div className="relative mt-2 h-2 rounded-full bg-white/20 overflow-hidden" role="progressbar" aria-valuenow={Math.round(usedPct)} aria-valuemin={0} aria-valuemax={100}>
            <div className={cn('h-full rounded-full transition-all', usedPct >= 70 ? 'bg-rose-300' : usedPct >= 50 ? 'bg-amber-300' : 'bg-white')} style={{ width: `${Math.max(usedPct, 1.5)}%` }} />
            {/* the alert thresholds, so 50% and 70% are visible before they are reached */}
            <span aria-hidden className="absolute inset-y-0 start-1/2 w-px bg-white/40" />
            <span aria-hidden className="absolute inset-y-0 start-[70%] w-px bg-white/40" />
          </div>
          <p className="text-[11px] opacity-75 mt-1.5">تنبيه عند 50% و70% وعند نفاد الرصيد</p>
        </div>
      </div>

      {store.stopped && (
        <div role="status" className="rounded-card border border-danger/40 bg-danger/10 px-4 py-3.5 flex items-start gap-3">
          <PauseCircle className="h-5 w-5 text-danger flex-shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-small font-bold">نفد رصيدك وتوقف المساعد عن الرد</p>
            <p className="text-small text-muted-light dark:text-muted-dark mt-0.5">تصل المحادثات الجديدة إلى الموظفين بشكل طبيعي. اشحن رصيدك ليعود المساعد للعمل.</p>
          </div>
          <Button size="sm" className="text-white" onClick={openTopUp}>اشحن الآن</Button>
        </div>
      )}

      {usage}

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 flex-wrap px-5 pt-5 pb-3">
          <div>
            <h2 className="text-body font-bold">التدفق النقدي</h2>
            <p className="text-[12px] text-muted-light dark:text-muted-dark mt-0.5">كل ما دخل رصيدك وما خرج منه مع المتبقي بعد كل حركة. اضغط على الشحنة لترى استهلاكها، وعلى الاستهلاك لترى الميزات التي استهلكت التوكنز.</p>
          </div>
          <label className="flex items-center gap-2 text-small text-muted-light dark:text-muted-dark">
            نوع الحركة
            <select
              value={txType}
              onChange={(e) => { setTxType(e.target.value as BalanceTx['type'] | 'all'); setTxPage(0); }}
              className="h-9 rounded-input border border-border-light dark:border-border-dark bg-white dark:bg-surface-dark px-3 text-small text-current focus:border-primary focus:outline-none"
            >
              <option value="all">الكل</option>
              {(Object.keys(TX_LABEL) as BalanceTx['type'][]).filter((k) => k !== 'settings' && k !== 'auto').map((k) => (
                <option key={k} value={k}>{TX_LABEL[k]}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-body">
            <thead className="bg-bg-light dark:bg-bg-dark text-small text-muted-light dark:text-muted-dark">
              <tr>
                <th className="text-start font-medium px-4 py-3">التاريخ</th>
                <th className="text-start font-medium px-4 py-3">النوع</th>
                <th className="text-end font-medium px-4 py-3">دائن</th>
                <th className="text-end font-medium px-4 py-3">مدين</th>
                <th className="text-end font-medium px-4 py-3">المتبقي</th>
                <th className="text-start font-medium px-4 py-3">الاستهلاك / التفاصيل</th>
                <th className="text-center font-medium px-4 py-3 w-1">الفاتورة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-light dark:divide-border-dark">
              {pageTx.map((t) => {
                const isCredit = t.usd > 0;
                const isUsage = t.type === 'usage';
                const expandable = isCredit || isUsage;
                const open = openLot === t.id;
                const inv = t.type === 'topup' || t.type === 'auto' ? store.invoices.find((i) => t.description.includes(i.number)) : undefined;
                return (
                  <Fragment key={t.id}>
                    <tr
                      onClick={expandable ? () => setOpenLot(open ? null : t.id) : undefined}
                      className={cn(expandable && 'cursor-pointer hover:bg-bg-light dark:hover:bg-bg-dark', open && 'bg-bg-light dark:bg-bg-dark')}
                      aria-expanded={expandable ? open : undefined}
                    >
                      <td className="px-4 py-3 text-small text-muted-light dark:text-muted-dark whitespace-nowrap">{formatDate(t.at)}</td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded-full text-small font-semibold whitespace-nowrap',
                            isCredit ? 'bg-success/15 text-success' : t.type === 'usage' ? 'bg-primary/10 text-primary' : 'bg-danger/15 text-danger',
                          )}
                        >
                          {TX_LABEL[t.type]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-end font-semibold whitespace-nowrap tabular-nums text-success">
                        <span dir="ltr">{isCredit ? formatMoney(exactLocal(t.usd), currency.code) : '—'}</span>
                      </td>
                      <td className="px-4 py-3 text-end font-semibold whitespace-nowrap tabular-nums text-danger">
                        <span dir="ltr">{t.usd < 0 ? formatMoney(exactLocal(-t.usd), currency.code) : '—'}</span>
                      </td>
                      <td className={cn('px-4 py-3 text-end font-bold whitespace-nowrap tabular-nums', t.balance < 0 && 'text-danger')}>
                        <span dir="ltr">{formatMoney(exactLocal(t.balance), currency.code)}</span>
                      </td>
                      <td className="px-4 py-3 text-small">
                        <span className="inline-flex items-center gap-1.5">
                          {expandable && (open ? <ChevronDown className="h-3.5 w-3.5 text-muted-light" /> : <ChevronLeft className="h-3.5 w-3.5 text-muted-light" />)}
                          {isUsage
                            ? <><b className="tabular-nums" dir="ltr">{Math.round((-t.usd / BALANCE_SETTINGS.pricePerMillionUsd) * 1_000_000).toLocaleString('en-US')}</b> توكنز</>
                            : t.description}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center" onClick={(e) => e.stopPropagation()}>
                        {inv ? (
                          <button
                            onClick={() => setInvoice(inv)}
                            className="h-8 px-3 rounded-full bg-primary/10 text-primary hover:bg-primary/20 inline-flex items-center gap-1.5 text-small font-semibold transition-colors"
                          >
                            <Eye className="h-3.5 w-3.5" /> عرض
                          </button>
                        ) : (
                          <span className="text-muted-light dark:text-muted-dark">—</span>
                        )}
                      </td>
                    </tr>
                    {isUsage && open && (
                      <tr className="bg-bg-light/60 dark:bg-bg-dark/60">
                        <td colSpan={7} className="px-4 py-3">
                          <div className="rounded-xl border border-border-light dark:border-border-dark bg-white dark:bg-surface-dark p-3">
                            <b className="block mb-2 text-small">الميزات التي استهلكت التوكنز في هذه الحركة</b>
                            <table className="w-full text-small">
                              <thead>
                                <tr className="text-muted-light dark:text-muted-dark text-[12px]">
                                  <th className="text-start font-semibold py-1.5">الميزة</th>
                                  <th className="text-start font-semibold py-1.5">مرات الاستخدام</th>
                                  <th className="text-start font-semibold py-1.5">التوكنز</th>
                                  <th className="text-start font-semibold py-1.5">النسبة</th>
                                  <th className="text-end font-semibold py-1.5">المبلغ</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border-light dark:divide-border-dark">
                                {featureBreakdown(t).map((f) => (
                                  <tr key={f.label}>
                                    <td className="py-1.5">{f.label}</td>
                                    <td className="py-1.5 tabular-nums">{f.uses.toLocaleString('en-US')}</td>
                                    <td className="py-1.5 tabular-nums">{f.tokens.toLocaleString('en-US')}</td>
                                    <td className="py-1.5 tabular-nums">{f.pct.toFixed(1)}%</td>
                                    <td className="py-1.5 text-end tabular-nums text-danger" dir="ltr">{formatMoney(exactLocal(f.usd), currency.code)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                    {isCredit && open && (
                      <tr className="bg-bg-light/60 dark:bg-bg-dark/60">
                        <td colSpan={7} className="px-4 py-3">
                          <div className="rounded-xl border border-border-light dark:border-border-dark bg-white dark:bg-surface-dark p-3">
                            <div className="flex items-center justify-between gap-3 flex-wrap mb-2 text-small">
                              <b>بنود الاستهلاك من هذه الشحنة</b>
                              <span className="text-muted-light dark:text-muted-dark">
                                المتبقي منها: <b className="text-current tabular-nums" dir="ltr">{formatMoney(exactLocal(t.leftInLot), currency.code)}</b>
                              </span>
                            </div>
                            {t.uses.length === 0 ? (
                              <p className="text-small text-muted-light dark:text-muted-dark">لم يُستهلك شيء من هذه الشحنة بعد.</p>
                            ) : (
                              <ul className="divide-y divide-border-light dark:divide-border-dark text-small">
                                {t.uses.map((u) => (
                                  <li key={u.tx.id} className="flex items-center justify-between gap-3 py-1.5">
                                    <span>{u.tx.description}</span>
                                    <span className="flex items-center gap-4 whitespace-nowrap">
                                      <span className="text-muted-light dark:text-muted-dark">{formatDate(u.tx.at)}</span>
                                      <b className="tabular-nums text-danger" dir="ltr">{formatMoney(exactLocal(u.amount), currency.code)}</b>
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
          {pageTx.length === 0 && <p className="text-small text-muted-light dark:text-muted-dark px-5 py-6 text-center">لا توجد حركات من هذا النوع.</p>}
        </div>
        {filteredTx.length > TX_PAGE_SIZE && (
          <div className="px-4 py-3 border-t border-border-light dark:border-border-dark flex items-center justify-between flex-wrap gap-2">
            <p className="text-small text-muted-light dark:text-muted-dark">
              عرض {txStart + 1}-{Math.min(txStart + TX_PAGE_SIZE, filteredTx.length)} من {filteredTx.length}
            </p>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setTxPage(Math.max(0, txSafePage - 1))}
                disabled={txSafePage === 0}
                className="h-8 w-8 rounded-md hover:bg-bg-light dark:hover:bg-bg-dark text-muted-light dark:text-muted-dark hover:text-current flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed"
                aria-label="السابق"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              {Array.from({ length: txTotalPages }, (_, i) => i).map((n) => (
                <button
                  key={n}
                  onClick={() => setTxPage(n)}
                  className={cn(
                    'h-8 min-w-8 px-2.5 rounded-md text-small font-medium',
                    txSafePage === n
                      ? 'bg-primary text-white'
                      : 'text-muted-light dark:text-muted-dark hover:bg-bg-light dark:hover:bg-bg-dark hover:text-current',
                  )}
                >
                  {n + 1}
                </button>
              ))}
              <button
                onClick={() => setTxPage(Math.min(txTotalPages - 1, txSafePage + 1))}
                disabled={txSafePage === txTotalPages - 1}
                className="h-8 w-8 rounded-md hover:bg-bg-light dark:hover:bg-bg-dark text-muted-light dark:text-muted-dark hover:text-current flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed"
                aria-label="التالي"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </Card>

      {/* Top-up */}
      <Modal
        open={topUpOpen}
        onClose={() => setTopUpOpen(false)}
        title="شحن رصيد المساعد"
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setTopUpOpen(false)}>إلغاء</Button>
            <Button className="text-white" onClick={submitTopUp} disabled={!defaultCard}>الانتقال للدفع</Button>
          </>
        }
      >
        <div className="space-y-4">
          <AmountPicker pack={pack} onPack={setPack} currentPackId={store.packId} custom={custom} onCustom={setCustom} />
          <div>
            <p className="text-small font-medium text-muted-light dark:text-muted-dark mb-1.5">طريقة الدفع</p>
            <PaymentMethodPicker selectedId={cardId} onSelect={setCardId} />
            <p className="text-small text-muted-light dark:text-muted-dark mt-2">الدفع تجريبي حاليًا ولن يُخصم أي مبلغ فعلي.</p>
          </div>
        </div>
      </Modal>

      {/* Invoice */}
      <Modal
        open={invoice !== null}
        onClose={() => setInvoice(null)}
        title={invoice ? `فاتورة ${invoice.number}` : undefined}
        footer={
          invoice && (
            <>
              <Button variant="secondary" onClick={() => setInvoice(null)}>إغلاق</Button>
              <Button className="text-white" onClick={() => downloadInvoice(invoice)}>
                <Download className="h-4 w-4" /> تحميل الفاتورة PDF
              </Button>
            </>
          )
        }
      >
        {invoice && (
          <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-3 text-small">
              <div><dt className="text-muted-light dark:text-muted-dark">رقم الفاتورة</dt><dd className="font-semibold font-mono">{invoice.number}</dd></div>
              <div><dt className="text-muted-light dark:text-muted-dark">التاريخ</dt><dd className="font-semibold">{formatDate(invoice.at)}</dd></div>
              <div><dt className="text-muted-light dark:text-muted-dark">طريقة الدفع</dt><dd className="font-semibold" dir="ltr">{invoice.card}</dd></div>
              <div><dt className="text-muted-light dark:text-muted-dark">الحالة</dt><dd><span className="px-2 py-0.5 rounded-full bg-success/15 text-success text-small font-semibold">مدفوعة</span></dd></div>
            </dl>
            <table className="w-full text-body">
              <thead className="bg-bg-light dark:bg-bg-dark text-small text-muted-light dark:text-muted-dark">
                <tr>
                  <th className="text-start font-medium px-3 py-2.5">البند</th>
                  <th className="text-end font-medium px-3 py-2.5">المبلغ</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="px-3 py-3">{invoice.description}</td>
                  <td className="px-3 py-3 text-end tabular-nums">{formatMoney(invoice.amount, invoice.currency)}</td>
                </tr>
                <tr className="border-t border-border-light dark:border-border-dark">
                  <td className="px-3 py-3 font-bold">الإجمالي</td>
                  <td className="px-3 py-3 text-end font-bold tabular-nums">{formatMoney(invoice.amount, invoice.currency)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </div>
  );
}

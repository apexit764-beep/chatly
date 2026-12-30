import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CheckCircle2, CreditCard, Globe2, Loader2, Lock, Plus, ShieldCheck, Users, Wallet } from 'lucide-react';
import { Card, Input } from '@components/ui';
import { cardLabel, usePaymentMethodsStore } from '@/store/usePaymentMethodsStore';
import { TYPE_LABEL, cardChargeOk, countryOf, useNumbersStore, type NumberType, type OwnedNumber } from '@/store/useNumbersStore';
import { clientCurrency, moneyExact } from '@/utils/aiBalance';
import { formatMoney } from '@/utils/money';
import { useInternalPlanStore } from '@/store/useInternalPlanStore';
import { cn } from '@/utils/cn';

/** What is being paid for on the Paymob checkout — a number's first month, or a balance top-up. */
export type NumbersOrder =
  | { kind: 'buy'; /** Everything charged now, the starting balance included. */ usd: number; balanceUsd?: number; country: string; type: NumberType; e164: string; route: OwnedNumber['route']; record?: boolean }
  | { kind: 'pay'; usd: number; balanceUsd?: number; numberId: string; e164: string; /** A renewal paid by hand (a declined card, or auto-renew off). */ renewal?: boolean }
  | { kind: 'topup'; usd: number; numberId: string; e164: string }
  /** «المكالمات الداخلية»: the add-on's first month. */
  | { kind: 'internal'; usd: number };

type Step = 'checkout' | 'processing' | 'success' | 'failed';

/** Paymob checkout for Qhub Numbers — reached when there's no saved card, or the saved one was declined. */
export default function NumbersCheckout(): JSX.Element {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as { order: NumbersOrder; declined?: boolean } | null;
  const order = state?.order;
  const cards = usePaymentMethodsStore((s) => s.cards);
  const buy = useNumbersStore((s) => s.buy);
  const activatePaid = useNumbersStore((s) => s.activatePaid);
  const topUp = useNumbersStore((s) => s.topUp);
  const activateInternal = useInternalPlanStore((s) => s.activate);
  const currency = clientCurrency();
  const usable = cards.filter((c) => cardChargeOk(c.expiry));
  const [step, setStep] = useState<Step>('checkout');
  const [boughtId, setBoughtId] = useState<string | null>(null);
  // The card that was just declined isn't offered as the answer again; it can still be picked by hand.
  const declinedCard = state?.declined ? cards.find((c) => c.isDefault) ?? cards[0] : undefined;
  const [selectedId, setSelectedId] = useState<string>(usable.find((c) => c.id !== declinedCard?.id)?.id ?? 'new');
  const [card, setCard] = useState({ number: '', name: '', exp: '', cvv: '' });
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  if (!order) return <Navigate to="/numbers" replace />;
  // Back to the number's own page (a new number's once it exists); before buying, back to the table.
  const back = order.kind === 'internal' ? '/numbers' : order.kind === 'buy' ? (boughtId ? `/numbers/${boughtId}` : '/numbers?tab=buy') : `/numbers/${order.numberId}`;

  const usingNew = selectedId === 'new';
  const newInvalid = usingNew && (card.number.replace(/\s/g, '').length < 13 || !card.name.trim() || !/^\d{2}\/\d{2}$/.test(card.exp) || card.cvv.length < 3);
  const saved = cards.find((c) => c.id === selectedId);
  const local = order.usd * currency.rate;

  const renewal = order.kind === 'pay' && !!order.renewal;
  const title = order.kind === 'internal' ? 'المكالمات الداخلية — الاشتراك الشهري' : order.kind === 'topup' ? 'شحن رصيد الرقم' : renewal ? 'تجديد الاشتراك الشهري' : 'شراء رقم — الاشتراك الأول';
  const pay = (): void => {
    if (newInvalid) return;
    setStep('processing');
    timer.current = window.setTimeout(() => {
      const digits = card.number.replace(/\s/g, '');
      if (usingNew && (digits.endsWith('0000') || digits === '4000000000000002')) return setStep('failed');
      const label = usingNew ? `بطاقة جديدة •••• ${digits.slice(-4)}` : saved ? cardLabel(saved) : 'بطاقة';
      if (order.kind === 'buy') setBoughtId(buy(order.country, order.type, order.e164, { paid: true, route: order.route, record: order.record, balanceUsd: order.balanceUsd }).id ?? null);
      if (order.kind === 'pay') activatePaid(order.numberId, order.balanceUsd);
      if (order.kind === 'internal') activateInternal();
      if (order.kind === 'topup') topUp(order.numberId, order.usd, `شحن رصيد — ${label}`);
      setStep('success');
    }, 1800);
  };

  if (step === 'processing') {
    return (
      <div className="page-fade p-4 lg:p-6">
        <Card className="max-w-md mx-auto p-10 text-center">
          <Loader2 className="h-12 w-12 text-primary animate-spin mx-auto mb-4" />
          <p className="text-h2 font-bold mb-1">جارٍ معالجة الدفع...</p>
          <p className="text-body text-muted-light dark:text-muted-dark">لا تغلق النافذة. قد يستغرق هذا بضع ثوانٍ</p>
          <div className="flex items-center justify-center gap-2 mt-6 text-small text-muted-light dark:text-muted-dark">
            <Lock className="h-3.5 w-3.5" /> متصل بشكل آمن مع Paymob
          </div>
        </Card>
      </div>
    );
  }
  if (step === 'success') {
    return (
      <div className="page-fade p-4 lg:p-6">
        <Card className="max-w-md mx-auto p-10 text-center">
          <div className="h-20 w-20 rounded-full bg-success/15 text-success flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="h-10 w-10" />
          </div>
          <h2 className="text-h1 font-bold mb-1">{order.kind === 'internal' ? 'تم تفعيل المكالمات الداخلية' : order.kind === 'topup' ? 'تم شحن الرصيد بنجاح' : renewal ? 'تم دفع الاشتراك وتجديد الرقم' : 'تم الشراء وتفعيل الرقم'}</h2>
          <p className="text-body text-muted-light dark:text-muted-dark mb-5">
            {order.kind === 'internal' ? <>يمكن لفريقك الآن الاتصال ببعضهم من «مركز الاتصال».</> : order.kind === 'topup' ? <>أُضيف {moneyExact(order.usd)} إلى رصيد الرقم <bdi dir="ltr">{order.e164}</bdi>.</> : <>الرقم <bdi dir="ltr">{order.e164}</bdi> جاهز للاستخدام.</>}
          </p>
          <button onClick={() => navigate(back)} className="h-11 px-6 rounded-full bg-primary hover:bg-primary-dark text-white text-small font-medium">{order.kind === 'internal' ? 'العودة إلى الأرقام والاتصالات' : 'الانتقال إلى الرقم'}</button>
        </Card>
      </div>
    );
  }
  if (step === 'failed') {
    return (
      <div className="page-fade p-4 lg:p-6">
        <Card className="max-w-md mx-auto p-10 text-center">
          <div className="h-20 w-20 rounded-full bg-danger/15 text-danger flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="h-10 w-10" />
          </div>
          <h2 className="text-h1 font-bold mb-1">فشلت عملية الدفع</h2>
          <p className="text-body text-muted-light dark:text-muted-dark mb-5">لم يتم خصم أي مبلغ. حاول مرة أخرى أو تواصل مع بنكك</p>
          <button onClick={() => setStep('checkout')} className="h-11 px-6 rounded-full bg-primary hover:bg-primary-dark text-white text-small font-medium">إعادة المحاولة</button>
        </Card>
      </div>
    );
  }

  const c = order.kind === 'buy' ? countryOf(order.country) : undefined;
  return (
    <div className="page-fade p-4 lg:p-6">
      <div className="max-w-4xl mx-auto">
        <button onClick={() => navigate(back)} className="text-small text-muted-light dark:text-muted-dark hover:text-current flex items-center gap-1 mb-5">
          <ArrowRight className="h-4 w-4" /> العودة
        </button>
        <h2 className="text-h1 font-bold text-center mb-2">إتمام الدفع</h2>
        {state?.declined && (
          <p className="text-small text-center text-danger mb-4">تعذّر الخصم من {declinedCard ? <bdi dir="ltr">{cardLabel(declinedCard)}</bdi> : 'بطاقتك المحفوظة'}. اختر بطاقة أخرى أو أضف بطاقة جديدة.</p>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start mt-4">
          <div className="relative overflow-hidden rounded-card bg-gradient-to-l from-primary to-primary-dark p-5 text-white shadow-lg lg:p-6">
            <div className="relative flex items-center gap-4">
              <div className="h-14 w-14 rounded-2xl bg-white/15 ring-1 ring-white/20 flex items-center justify-center flex-shrink-0">
                {order.kind === 'topup' ? <Wallet className="h-7 w-7" /> : order.kind === 'internal' ? <Users className="h-7 w-7" /> : <Globe2 className="h-7 w-7" />}
              </div>
              <div>
                <p className="text-small opacity-85 font-semibold">{title}</p>
                <p className="text-[32px] font-extrabold leading-tight tabular-nums">{formatMoney(local, currency.code)}</p>
              </div>
            </div>
            <div className="relative mt-5 space-y-2.5 rounded-xl bg-white/10 ring-1 ring-white/15 p-4 text-small">
              {order.kind !== 'internal' && (
                <div className="flex justify-between">
                  <span className="opacity-80">الرقم</span>
                  <bdi dir="ltr" className="font-semibold">{order.e164}</bdi>
                </div>
              )}
              {order.kind === 'buy' && c && (
                <div className="flex justify-between">
                  <span className="opacity-80">الدولة والنوع</span>
                  <span className="font-semibold">{c.nameAr} · {TYPE_LABEL[order.type]}</span>
                </div>
              )}
              {order.kind !== 'topup' && (
                <div className="flex justify-between">
                  <span className="opacity-80">التجديد</span>
                  <span className="font-semibold">{order.kind !== 'internal' && order.balanceUsd ? 'الاشتراك وحده، شهريًا من بطاقتك' : 'شهريًا من بطاقتك'}</span>
                </div>
              )}
              {(order.kind === 'buy' || order.kind === 'pay') && !!order.balanceUsd && (
                <>
                  <div className="flex justify-between">
                    <span className="opacity-80">الاشتراك الأول</span>
                    <span className="font-semibold tabular-nums">{moneyExact(order.usd - order.balanceUsd)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-80">رصيد البداية (مرة واحدة)</span>
                    <span className="font-semibold tabular-nums">{moneyExact(order.balanceUsd)}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between border-t border-white/20 pt-2.5 text-body font-bold">
                <span>الإجمالي</span>
                <span className="tabular-nums">{formatMoney(local, currency.code)}</span>
              </div>
            </div>
            <p className="relative mt-4 text-[11.5px] opacity-85 inline-flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5" /> دفع آمن عبر Paymob</p>
          </div>

          <Card className="p-5">
            <p className="text-body font-bold mb-3 flex items-center gap-2"><span className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center"><CreditCard className="h-4 w-4" /></span>طريقة الدفع</p>
            <div className="space-y-2">
              {cards.map((x) => {
                const ok = cardChargeOk(x.expiry);
                const active = selectedId === x.id;
                return (
                  <button
                    key={x.id}
                    type="button"
                    disabled={!ok}
                    onClick={() => setSelectedId(x.id)}
                    className={cn('w-full p-3 rounded-card border-2 text-start flex items-center gap-3 transition-all disabled:opacity-50', active ? 'border-primary bg-primary/5' : 'border-border-light dark:border-border-dark hover:border-primary/40')}
                  >
                    <span className={cn('h-4 w-4 rounded-full border-2 flex items-center justify-center flex-shrink-0', active ? 'border-primary' : 'border-border-light dark:border-border-dark')}>
                      {active && <span className="h-2 w-2 rounded-full bg-primary" />}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-small font-semibold tabular-nums" dir="ltr">{cardLabel(x)}</p>
                      <p className={cn('text-[11px]', ok && x.id !== declinedCard?.id ? 'text-muted-light dark:text-muted-dark' : 'text-danger')}>{!ok ? 'منتهية الصلاحية' : x.id === declinedCard?.id ? 'رُفض آخر خصم منها' : `صلاحية ${x.expiry}`}</p>
                    </div>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setSelectedId('new')}
                className={cn('w-full p-3 rounded-card border-2 border-dashed text-start flex items-center gap-2.5 transition-all', usingNew ? 'border-primary bg-primary/5 text-primary' : 'border-border-light dark:border-border-dark hover:border-primary/40 text-muted-light dark:text-muted-dark')}
              >
                <Plus className="h-4 w-4" /> <span className="text-small font-semibold">إضافة بطاقة جديدة</span>
              </button>
            </div>
            {usingNew && (
              <div className="space-y-3 mt-4 pt-4 border-t border-border-light dark:border-border-dark">
                <Input label="رقم البطاقة" dir="ltr" value={card.number} onChange={(e) => setCard({ ...card, number: e.target.value })} placeholder="4242 4242 4242 4242" maxLength={19} className="font-mono tracking-wider" />
                <Input label="اسم حامل البطاقة" value={card.name} onChange={(e) => setCard({ ...card, name: e.target.value })} placeholder="MOHAMMED AL KINDI" className="font-mono uppercase tracking-wide" />
                <div className="grid grid-cols-2 gap-3">
                  <Input label="تاريخ الانتهاء" value={card.exp} onChange={(e) => setCard({ ...card, exp: e.target.value })} placeholder="MM/YY" maxLength={5} className="font-mono" />
                  <Input label="CVV" value={card.cvv} onChange={(e) => setCard({ ...card, cvv: e.target.value })} placeholder="123" maxLength={4} className="font-mono" />
                </div>
              </div>
            )}
          </Card>
        </div>
        <button
          onClick={pay}
          disabled={newInvalid}
          className="w-full h-14 mt-5 rounded-full bg-gradient-to-l from-primary to-primary-dark text-white text-body font-bold flex items-center justify-center gap-2 shadow-lg shadow-primary/25 disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ color: '#fff' }}
        >
          <Lock className="h-4 w-4" /> ادفع {formatMoney(local, currency.code)}
        </button>
        <p className="text-[11px] text-muted-light dark:text-muted-dark text-center mt-3">الدفع تجريبي حاليًا ولن يُخصم أي مبلغ فعلي.</p>
      </div>
    </div>
  );
}

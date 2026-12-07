import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  BadgeCheck,
  ChevronRight,
  Copy,
  Mic,
  FileCode2,
  Gauge,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Store,
  Terminal,
  Webhook,
  XCircle,
} from 'lucide-react';
import { Button, Card, Input, Modal, Select, StatCard, useConfirm } from '@components/ui';
import { ApiDocs } from '@/components/developers/ApiDocs';
import {
  SCOPE_LABEL,
  STATUS_LABEL,
  WEBHOOK_EVENTS,
  generateWebhookSecret,
  useDeveloperStore,
} from '@/store/useDeveloperStore';
import { useDataStore } from '@/store/useDataStore';
import { useAdminStore } from '@/store/useAdminStore';
import { useUIStore } from '@/store/useUIStore';
import { usePlanLimits } from '@/hooks/usePlanLimits';
import { usePermission } from '@/hooks/usePermission';
import { formatDate, formatTime } from '@/utils/format';
import { cn } from '@/utils/cn';
import type { ApiKey, ApiScope, OtpRequestStatus, OtpSettings, Plan } from '@/types';

const CURRENT_CLIENT_ID = 'client_1';
const TH = 'text-start font-medium px-4 py-3 whitespace-nowrap';
const TIER_RANK: Record<string, number> = { starter: 0, pro: 1, business: 2, enterprise: 3 };
const ALL_SCOPES: ApiScope[] = ['otp.send', 'otp.verify', 'otp.read'];

type Tab = 'keys' | 'settings' | 'logs' | 'webhook' | 'docs';

const STATUS_TONE: Record<OtpRequestStatus, string> = {
  verified: 'bg-success/15 text-success',
  delivered: 'bg-primary/15 text-primary',
  sent: 'bg-primary/10 text-primary',
  expired: 'bg-warning/15 text-warning',
  failed: 'bg-danger/10 text-danger',
};

const TEMPLATE_LABEL: Record<OtpSettings['templateStatus'], string> = {
  none: 'لم يُرسل للمراجعة بعد',
  pending: 'بانتظار موافقة Meta',
  approved: 'معتمد',
  rejected: 'مرفوض',
};

function Pill({ className, children }: { className: string; children: string }): JSX.Element {
  return (
    <span className={cn('inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap', className)}>
      {children}
    </span>
  );
}

/** بطاقة باب مغلق: تقول ما الخدمة، وما الخطوة التالية بالضبط. */
function GateCard({
  icon,
  tone,
  title,
  text,
  action,
}: {
  icon: JSX.Element;
  tone: string;
  title: string;
  text: string;
  action: JSX.Element;
}): JSX.Element {
  return (
    <Card className="p-8 text-center">
      <span className={cn('mx-auto h-16 w-16 rounded-2xl flex items-center justify-center', tone)}>{icon}</span>
      <h2 className="text-h2 font-bold mt-4">{title}</h2>
      <p className="text-body text-muted-light dark:text-muted-dark mt-2 max-w-xl mx-auto leading-relaxed">{text}</p>
      <div className="mt-5 flex justify-center">{action}</div>
    </Card>
  );
}

function CodeBlock({ title, code }: { title: string; code: string }): JSX.Element {
  const showToast = useUIStore((s) => s.showToast);
  const copy = (): void => {
    void navigator.clipboard?.writeText(code)?.catch(() => undefined);
    showToast('تم نسخ الأمر', 'success');
  };
  return (
    <div className="rounded-card border border-border-light dark:border-border-dark overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-bg-light dark:bg-bg-dark border-b border-border-light dark:border-border-dark">
        <b className="text-small">{title}</b>
        <button
          type="button"
          onClick={copy}
          className="h-8 px-3 rounded-btn text-small font-semibold inline-flex items-center gap-1.5 border border-border-light dark:border-border-dark hover:bg-surface-light dark:hover:bg-surface-dark transition-colors"
        >
          <Copy className="h-3.5 w-3.5" /> نسخ
        </button>
      </div>
      <pre dir="ltr" className="px-4 py-3 overflow-x-auto text-[12px] leading-relaxed text-start bg-surface-light dark:bg-surface-dark">
        <code>{code}</code>
      </pre>
    </div>
  );
}

/** قالب رسالة التحقق: ينشئه Qhub على حساب واتساب العميل، والعميل يتابع حالته فقط. */
function TemplateCard({
  settings,
  canConfigure,
  onResubmit,
  senderName,
  part,
}: {
  settings: OtpSettings;
  canConfigure: boolean;
  onResubmit: () => void;
  senderName: string;
  part: 'status' | 'details';
}): JSX.Element {
  const s = settings.templateStatus;
  const tone =
    s === 'approved' ? 'bg-success/15 text-success' : s === 'rejected' ? 'bg-danger/10 text-danger' : s === 'pending' ? 'bg-warning/15 text-warning' : 'bg-muted-light/15 text-muted-light dark:text-muted-dark';
  return (
    part === 'status' ? (
    <div id="otp-template" className="scroll-mt-24 space-y-3">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <p className="text-small text-muted-light dark:text-muted-dark">
                {s === 'none' && 'يُجهَّز تلقائيًا ويُرسل إلى Meta للمراجعة عند اختيار رقم الإرسال وحفظ الإعدادات.'}
                {s === 'pending' && settings.templateSubmittedAt && `أُرسل إلى Meta للمراجعة في ${formatDate(settings.templateSubmittedAt)} · ${formatTime(settings.templateSubmittedAt)}`}
                {s === 'approved' && settings.templateApprovedAt && `اعتمدته Meta في ${formatDate(settings.templateApprovedAt)} — الإرسال الفعلي متاح.`}
                {s === 'rejected' && 'رفضت Meta القالب، ولن يعمل الإرسال الفعلي حتى يُعتمد.'}
              </p>
            </div>
            <Pill className={tone}>{TEMPLATE_LABEL[s]}</Pill>
          </div>

          {s === 'rejected' && (
            <div className="rounded-lg border border-danger/30 bg-danger/5 px-3 py-2.5 text-small flex items-start justify-between gap-3 flex-wrap">
              <span>
                <b>سبب الرفض:</b> {settings.templateRejectReason ?? 'لم تحدد Meta سببًا.'}
              </span>
              {canConfigure && (
                <Button size="sm" className="text-white" onClick={onResubmit}>
                  <RefreshCw className="h-3.5 w-3.5" /> إعادة الإرسال للمراجعة
                </Button>
              )}
            </div>
          )}
    </div>
    ) : (
    <div className="space-y-3">
          <dl className="rounded-xl bg-bg-light dark:bg-bg-dark divide-y divide-border-light dark:divide-border-dark text-small">
            <div className="flex justify-between gap-3 px-3 py-2.5">
              <dt className="text-muted-light dark:text-muted-dark">اسم القالب</dt>
              <dd><code dir="ltr">{settings.templateName}</code></dd>
            </div>
            <div className="flex justify-between gap-3 px-3 py-2.5">
              <dt className="text-muted-light dark:text-muted-dark">الفئة</dt>
              <dd>Authentication</dd>
            </div>
            <div className="flex justify-between gap-3 px-3 py-2.5">
              <dt className="text-muted-light dark:text-muted-dark">يُرسل من</dt>
              <dd>{senderName}</dd>
            </div>
            <div className="flex justify-between gap-3 px-3 py-2.5">
              <dt className="text-muted-light dark:text-muted-dark">الزر</dt>
              <dd>نسخ الرمز (Copy code)</dd>
            </div>
          </dl>
          <p className="text-[12px] text-muted-light dark:text-muted-dark">
            رسوم Meta على رسائل التحقق تُحتسب على حساب واتساب للأعمال الخاص بك.
          </p>
    </div>
    )
  );
}

function SettingsSection({ icon, title, desc, children, className = '' }: { icon: React.ReactNode; title: string; desc: string; children: React.ReactNode; className?: string }): JSX.Element {
  return (
    <section className={`${className} rounded-card border border-border-light dark:border-border-dark p-4 lg:p-5`}>
      <div className="flex items-start gap-3 mb-4">
        <span className="h-9 w-9 flex-none rounded-lg bg-primary/10 text-primary flex items-center justify-center">{icon}</span>
        <div className="min-w-0">
          <h3 className="text-body font-bold">{title}</h3>
          <p className="text-small text-muted-light dark:text-muted-dark mt-0.5">{desc}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

/** A phone showing the verification message as the end user receives it on WhatsApp. */
function PhonePreview({ sender, code, ttlMin }: { sender: string; code: string; ttlMin: number }): JSX.Element {
  return (
    <div className="mx-auto w-[270px] flex-none rounded-[2.6rem] bg-slate-900 p-[10px] shadow-xl ring-1 ring-black/10" aria-label="معاينة الرسالة على واتساب">
      <div className="relative overflow-hidden rounded-[2.05rem] bg-[#EFEAE2] dark:bg-[#0B141A] h-[420px] flex flex-col">
        <span aria-hidden className="absolute top-2 left-1/2 -translate-x-1/2 h-5 w-24 rounded-full bg-slate-900 z-10" />
        <div className="bg-[#008069] dark:bg-[#202C33] text-white">
          <div dir="ltr" className="flex justify-between px-6 pt-2.5 pb-1 text-[11px] font-semibold">
            <span>9:41</span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-3 rounded-[2px] border border-white/80" />
            </span>
          </div>
          <div className="flex items-center gap-2.5 px-3 pb-2.5 pt-1">
            <ChevronRight className="h-5 w-5 opacity-90" />
            <span className="h-8 w-8 rounded-full bg-white/25 flex items-center justify-center"><Store className="h-4 w-4" /></span>
            <div className="min-w-0 leading-tight">
              <p className="text-[13px] font-semibold truncate flex items-center gap-1" style={{ color: '#fff' }}>
                {sender}
                <BadgeCheck className="h-3.5 w-3.5 text-[#25D366] fill-white" />
              </p>
              <p className="text-[10.5px] opacity-80" style={{ color: '#fff' }}>حساب أعمال</p>
            </div>
          </div>
        </div>

        <div
          className="flex-1 px-3 py-3 space-y-2"
          style={{ backgroundImage: 'radial-gradient(rgba(0,0,0,0.045) 1px, transparent 1px)', backgroundSize: '14px 14px' }}
        >
          <div className="flex justify-center">
            <span className="rounded-md bg-white/90 dark:bg-[#182229] px-2 py-0.5 text-[10.5px] text-slate-600 dark:text-slate-300 shadow-sm">اليوم</span>
          </div>
          <div className="flex justify-center">
            <span className="rounded-md bg-[#FFF3C4] dark:bg-[#182229] px-2.5 py-1 text-[10px] text-slate-600 dark:text-slate-300 text-center leading-snug shadow-sm max-w-[220px]">
              هذا حساب أعمال موثّق. الرسائل مرسلة من {sender}.
            </span>
          </div>
          <div className="flex justify-start">
            <div className="relative max-w-[215px] rounded-[10px] rounded-ss-[3px] bg-white dark:bg-[#202C33] shadow-[0_1px_1px_rgba(0,0,0,0.1)] overflow-hidden">
              <div className="px-2.5 pt-2 pb-1 text-[12.5px] leading-relaxed text-slate-900 dark:text-slate-100">
                <b dir="ltr">{code}</b> هو رمز التحقق الخاص بك. للحفاظ على أمانك، لا تشارك هذا الرمز.
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-1">تنتهي صلاحية هذا الرمز خلال {ttlMin} {ttlMin <= 10 && ttlMin > 2 ? 'دقائق' : 'دقيقة'}.</span>
                <span dir="ltr" className="block text-end text-[10px] text-slate-400 mt-0.5">9:41</span>
              </div>
              <div className="border-t border-slate-100 dark:border-white/10 py-2 text-center text-[12.5px] font-semibold text-[#027EB5] dark:text-[#53BDEB] flex items-center justify-center gap-1.5">
                <Copy className="h-3.5 w-3.5" /> نسخ الرمز
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 px-2 py-2 bg-[#F0F2F5] dark:bg-[#202C33]">
          <div className="flex-1 h-8 rounded-full bg-white dark:bg-[#2A3942] px-3 flex items-center text-[11.5px] text-slate-400">مراسلة</div>
          <span className="h-8 w-8 rounded-full bg-[#00A884] flex items-center justify-center text-white">
            <Mic className="h-4 w-4" />
          </span>
        </div>
      </div>
    </div>
  );
}

export default function Developers(): JSX.Element {
  const { keys, settings, webhook, requests, justCreated, createKey, revokeKey, rotateKey, dismissJustCreated, saveSettings, resubmitTemplate, saveWebhook, sendTest } =
    useDeveloperStore();
  const channels = useDataStore((s) => s.channels);
  const clients = useAdminStore((s) => s.clients);
  const plans = useAdminStore((s) => s.plans);
  const showToast = useUIStore((s) => s.showToast);
  const { confirm } = useConfirm();
  const { has } = usePermission();
  const { otpUsed, otpLimit } = usePlanLimits();

  const [tab, setTab] = useState<Tab>('keys');
  const [createOpen, setCreateOpen] = useState(false);
  const [draftKey, setDraftKey] = useState<{ name: string; env: 'live' | 'test'; scopes: ApiScope[] }>({
    name: '',
    env: 'live',
    scopes: ['otp.send', 'otp.verify'],
  });
  const [form, setForm] = useState<OtpSettings>(settings);
  const [hook, setHook] = useState(webhook);
  const [logFilter, setLogFilter] = useState<OtpRequestStatus | 'all'>('all');
  const [testPhone, setTestPhone] = useState('');

  const canKeys = has('developers.keys');
  const canConfigure = has('developers.configure');
  const canLogs = has('developers.logs');

  const plan = plans.find((p) => p.id === clients.find((c) => c.id === CURRENT_CLIENT_ID)?.planId);
  // أرقام الواتساب المربوطة. الرقم الموقوف بتخفيض الباقة لا يُرسل، فلا يُعرض.
  const waChannels = channels.filter((c) => c.type === 'whatsapp' && !c.planSuspended);

  /**
   * طلبات النافذة الشهرية الجارية.
   *
   * `otpUsed` يحسبها في نافذة الباقة نفسها، والسجل مرتَّب من الأحدث للأقدم،
   * فأوّل `otpUsed` صفًّا من صفوف المفتاح الحقيقي هي عينها ما دخل النافذة —
   * بذلك تبقى البطاقات والنِّسب على حسابٍ واحد بلا تكرار لمنطق النافذة.
   */
  const monthRows = useMemo(() => requests.filter((r) => r.env === 'live').slice(0, otpUsed), [requests, otpUsed]);

  const verified = monthRows.filter((r) => r.status === 'verified').length;
  const failed = monthRows.filter((r) => r.status === 'failed').length;
  const pct = (n: number): string => (monthRows.length === 0 ? '—' : `${Math.round((n / monthRows.length) * 100)}%`);
  const usedPct = otpLimit > 0 ? Math.min(100, Math.round((otpUsed / otpLimit) * 100)) : 0;
  const remaining = otpLimit === -1 ? 'غير محدود' : Math.max(0, otpLimit - otpUsed).toLocaleString('en-US');

  const visibleLogs = logFilter === 'all' ? requests : requests.filter((r) => r.status === logFilter);
  const keyName = (keyId: string): string => keys.find((k) => k.id === keyId)?.name ?? '—';

  // ── البوابة الأولى: الباقة لا تتضمّن الخدمة ─────────────────────────────
  if (!plan || plan.limits.otpMessages === 0) {
    // أرخص باقة تحمل الخدمة فعلاً — تُقرأ من الباقات لا تُكتب في الصفحة.
    const firstWithOtp: Plan | undefined = [...plans]
      .filter((p) => p.active && p.limits.otpMessages !== 0)
      .sort((a, b) => (TIER_RANK[a.tier] ?? 0) - (TIER_RANK[b.tier] ?? 0))[0];
    return (
      <div className="p-4 lg:p-6 page-fade">
        <GateCard
          icon={<Lock className="h-8 w-8" />}
          tone="bg-muted-light/15 text-muted-light dark:text-muted-dark"
          title="خدمة المطورين غير مشمولة في باقتك"
          text={
            firstWithOtp
              ? `خدمة رموز التحقق (OTP) متاحة من باقة ${firstWithOtp.nameAr}، بـ ${
                  firstWithOtp.limits.otpMessages === -1
                    ? 'رسائل غير محدودة'
                    : `${firstWithOtp.limits.otpMessages.toLocaleString('en-US')} رسالة شهرياً`
                }. رقِّ باقتك لتفعيل الخدمة.`
              : 'خدمة رموز التحقق (OTP) غير متاحة في الباقات الحالية. تواصل مع المبيعات لتفعيلها.'
          }
          action={
            <Link
              to="/subscribe"
              className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-primary hover:bg-primary-dark text-white text-body font-semibold"
            >
              عرض الباقات
            </Link>
          }
        />
      </div>
    );
  }

  // ── البوابة الثانية: لا يوجد رقم واتساب مربوط ───────────────────────────
  if (waChannels.length === 0) {
    return (
      <div className="p-4 lg:p-6 page-fade">
        <GateCard
          icon={<Smartphone className="h-8 w-8" />}
          tone="bg-whatsapp/15 text-whatsapp"
          title="اربط رقم واتساب لتشغيل الخدمة"
          text="رموز التحقق تُرسل من رقم واتساب مربوط بحسابك. اربط رقمًا للبدء."
          action={
            <Link
              to="/channels/whatsapp"
              className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-whatsapp hover:brightness-95 text-white text-body font-semibold transition"
            >
              <Smartphone className="h-4 w-4" /> ربط رقم واتساب
            </Link>
          }
        />
      </div>
    );
  }

  const submitKey = (): void => {
    if (!draftKey.name.trim()) return showToast('اسم المفتاح مطلوب', 'error');
    if (draftKey.scopes.length === 0) return showToast('اختر صلاحية واحدة على الأقل للمفتاح', 'error');
    createKey(draftKey.name, draftKey.env, draftKey.scopes);
    setCreateOpen(false);
    setDraftKey({ name: '', env: 'live', scopes: ['otp.send', 'otp.verify'] });
  };

  const doRevoke = async (k: ApiKey): Promise<void> => {
    const ok = await confirm({
      title: 'إلغاء المفتاح',
      message: `سيتوقف «${k.name}» نهائيًا وتُرفض أي طلبات تستخدمه.`,
      confirmText: 'إلغاء المفتاح',
      variant: 'danger',
    });
    if (!ok) return;
    revokeKey(k.id);
    showToast('تم إلغاء المفتاح', 'success');
  };

  const doRotate = async (k: ApiKey): Promise<void> => {
    const ok = await confirm({
      title: 'إعادة إنشاء المفتاح',
      message: `سيتوقف «${k.name}» ويُنشأ مفتاح جديد بالاسم والصلاحيات نفسها. حدّث المفتاح في تطبيقك.`,
      confirmText: 'إعادة إنشاء',
    });
    if (!ok) return;
    rotateKey(k.id);
  };

  /** Opens «إعدادات OTP» and brings the template status card into view. */
  const goToTemplate = (): void => {
    setTab('settings');
    setTimeout(() => document.getElementById('otp-template')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
  };
  const templateReady = settings.templateStatus === 'approved';

  const doSendTest = (): void => {
    if (!templateReady) return;
    if (testPhone.replace(/\D/g, '').length < 8) return showToast('أدخل رقماً دولياً صحيحاً', 'error');
    sendTest(testPhone);
    showToast('تم إرسال رمز تجريبي', 'success');
    setTestPhone('');
  };

  const tabs: [Tab, string, JSX.Element][] = [
    ['keys', 'مفاتيح API', <KeyRound key="i" className="h-3.5 w-3.5" />],
    ['settings', 'إعدادات OTP', <ShieldCheck key="i" className="h-3.5 w-3.5" />],
    ['logs', 'السجلات', <Terminal key="i" className="h-3.5 w-3.5" />],
    ['webhook', 'Webhook', <Webhook key="i" className="h-3.5 w-3.5" />],
    ['docs', 'التوثيق', <FileCode2 key="i" className="h-3.5 w-3.5" />],
  ];

  return (
    <div className="p-4 lg:p-6 page-fade space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            title="الرجوع للوحة التحكم"
            aria-label="الرجوع للوحة التحكم"
            className="h-9 w-9 rounded-lg flex items-center justify-center border border-border-light dark:border-border-dark text-muted-light dark:text-muted-dark hover:text-current hover:bg-bg-light dark:hover:bg-bg-dark"
          >
            <ArrowRight className="h-4 w-4" />
          </Link>
          <span className="h-12 w-12 rounded-card bg-primary/15 text-primary flex items-center justify-center">
            <Terminal className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-h1 font-bold">المطورين</h1>
            <p className="text-small text-muted-light dark:text-muted-dark mt-0.5">
              أرسل رموز التحقق (OTP) لمستخدمي تطبيقك أو موقعك على واتساب، من رقم الواتساب المربوط بحسابك.
            </p>
          </div>
        </div>
      </div>

      {/* البوابة الثالثة: القالب لم يُعتمد — التجريبي يعمل الآن والحقيقي ينتظر Meta. */}
      {settings.templateStatus !== 'approved' && (
        <div className="rounded-card border border-warning/30 bg-warning/10 px-4 py-3 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-warning flex-shrink-0 mt-0.5" />
          <div className="text-small">
            <b>
              {settings.templateStatus === 'rejected'
                ? 'رفضت Meta قالب رسالة التحقق'
                : settings.templateStatus === 'none'
                ? 'اختر رقم الإرسال لتجهيز قالب رسالة التحقق'
                : 'قالب رسالة التحقق بانتظار موافقة Meta'}
            </b>
            <p className="text-muted-light dark:text-muted-dark mt-0.5 leading-relaxed">
              {settings.templateStatus === 'none' ? 'اختر رقم الإرسال واحفظ الإعدادات، ونرسل القالب لـ Meta للمراجعة. ' : null}
              {settings.templateStatus === 'rejected' ? 'راجع سبب الرفض وأعد إرسال القالب. ' : null}
              لا يمكن إرسال رموز التحقق قبل اعتماد القالب. تابع حالة القالب من{' '}
              <button type="button" className="text-primary font-semibold hover:underline" onClick={goToTemplate}>
                إعدادات OTP
              </button>
              .
            </p>
          </div>
        </div>
      )}

      {otpLimit > 0 && usedPct >= 80 && (
        <div
          className={cn(
            'rounded-card border px-4 py-3 flex items-start gap-3',
            usedPct >= 100 ? 'border-danger/30 bg-danger/10' : 'border-warning/30 bg-warning/10',
          )}
        >
          <Gauge className={cn('h-5 w-5 flex-shrink-0 mt-0.5', usedPct >= 100 ? 'text-danger' : 'text-warning')} />
          <div className="text-small">
            <b>
              {usedPct >= 100
                ? 'انتهت حصة رسائل التحقق لهذا الشهر'
                : `استهلكت ${usedPct}% من حصة رسائل التحقق هذا الشهر`}
            </b>
            <p className="text-muted-light dark:text-muted-dark mt-0.5">
              {otpUsed.toLocaleString('en-US')} من {otpLimit.toLocaleString('en-US')} رسالة.{' '}
              {usedPct >= 100
                ? 'الطلبات الجديدة على مفاتيح Live تُرفض حتى تجديد الدورة أو ترقية الباقة.'
                : 'الحصة تُصفَّر مع بداية الدورة القادمة.'}{' '}
              <Link to="/subscribe" className="text-primary font-semibold hover:underline">
                ترقية الباقة
              </Link>
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="طلبات هذا الشهر"
          value={otpUsed.toLocaleString('en-US')}
          icon={<Send className="h-5 w-5" />}
          iconBg="bg-primary/15"
          iconColor="text-primary"
          hint="طلبات مفاتيح Live هذا الشهر. طلبات Test لا تُحتسب."
        />
        <StatCard
          label="نسبة التسليم"
          value={pct(monthRows.length - failed)}
          icon={<Smartphone className="h-5 w-5" />}
          iconBg="bg-whatsapp/15"
          iconColor="text-whatsapp"
          hint="نسبة الرسائل التي وصلت للمستخدم."
        />
        <StatCard
          label="تم التحقق"
          value={pct(verified)}
          icon={<ShieldCheck className="h-5 w-5" />}
          iconBg="bg-success/15"
          iconColor="text-success"
          hint="نسبة الرموز التي أدخلها المستخدمون بنجاح."
        />
        <StatCard
          label="المتبقي من الحصة"
          value={remaining}
          icon={<Gauge className="h-5 w-5" />}
          iconBg="bg-violet-500/15"
          iconColor="text-violet-600"
          hint={otpLimit === -1 ? 'رسائل غير محدودة في باقتك.' : 'تتجدد الحصة مع بداية كل شهر.'}
        />
      </div>

      <Card className="overflow-clip">
        <div className="px-5 pt-5 pb-3">
          <div
            role="tablist"
            aria-label="أقسام المطورين"
            className="inline-flex flex-wrap p-1 rounded-full bg-bg-light dark:bg-bg-dark border border-border-light dark:border-border-dark"
          >
            {tabs.map(([key, label, icon]) => (
              <button
                key={key}
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={cn(
                  'h-8 px-3.5 rounded-full text-small font-semibold transition-colors whitespace-nowrap inline-flex items-center gap-1.5',
                  tab === key ? 'bg-primary text-white shadow-sm' : 'text-muted-light dark:text-muted-dark hover:text-current',
                )}
                style={tab === key ? { color: '#fff' } : undefined}
              >
                {icon}
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* ── المفاتيح ───────────────────────────────────────────────── */}
        {tab === 'keys' && (
          <div className="space-y-4">
            <div className="px-5 flex items-center justify-between gap-3 flex-wrap">
              <p className="text-small text-muted-light dark:text-muted-dark">أرسل المفتاح مع كل طلب في Header ‏<code dir="ltr">Authorization: Bearer &lt;key&gt;</code></p>
              {canKeys && (
                <Button onClick={() => setCreateOpen(true)} className="text-white">
                  <Plus className="h-4 w-4" /> مفتاح جديد
                </Button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-body">
                <thead className="bg-bg-light dark:bg-bg-dark text-small text-muted-light dark:text-muted-dark">
                  <tr>
                    <th className={TH}>الاسم</th>
                    <th className={TH}>البيئة</th>
                    <th className={TH}>المفتاح</th>
                    <th className={TH}>الصلاحيات</th>
                    <th className={TH}>آخر استخدام</th>
                    <th className={TH}>الحالة</th>
                    {canKeys && <th className={TH}>إجراءات</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-light dark:divide-border-dark">
                  {keys.map((k) => (
                    <tr key={k.id} className={cn(k.revokedAt && 'opacity-60')}>
                      <td className="px-4 py-3 font-semibold">{k.name}</td>
                      <td className="px-4 py-3">
                        {k.env === 'live' ? (
                          <Pill className="bg-primary/15 text-primary">Live</Pill>
                        ) : (
                          <Pill className="bg-muted-light/15 text-muted-light dark:text-muted-dark">Test · مجاني</Pill>
                        )}
                      </td>
                      <td className="px-4 py-3 text-small font-mono" dir="ltr">
                        {k.prefix}••••{k.last3}
                      </td>
                      <td className="px-4 py-3 text-small">{k.scopes.map((s) => SCOPE_LABEL[s]).join(' · ')}</td>
                      <td className="px-4 py-3 text-small whitespace-nowrap">
                        {k.lastUsedAt ? `${formatDate(k.lastUsedAt)} · ${formatTime(k.lastUsedAt)}` : 'لم يُستخدم بعد'}
                      </td>
                      <td className="px-4 py-3">
                        {k.revokedAt ? (
                          <Pill className="bg-danger/10 text-danger">مُلغى</Pill>
                        ) : (
                          <Pill className="bg-success/15 text-success">نشط</Pill>
                        )}
                      </td>
                      {canKeys && (
                        <td className="px-4 py-3">
                          {!k.revokedAt && (
                            <div className="flex items-center gap-1.5">
                              <Button variant="secondary" size="sm" onClick={() => void doRotate(k)}>
                                <RefreshCw className="h-3.5 w-3.5" /> إعادة إنشاء
                              </Button>
                              <Button variant="ghost" size="sm" className="text-danger" onClick={() => void doRevoke(k)}>
                                <XCircle className="h-3.5 w-3.5" /> إلغاء
                              </Button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!canKeys && (
              <p className="text-small text-muted-light dark:text-muted-dark px-5 pb-5">
                ليس لديك صلاحية إدارة المفاتيح.
              </p>
            )}
            <div className="h-1" />
          </div>
        )}

        {/* ── إعدادات OTP ────────────────────────────────────────────── */}
        {tab === 'settings' && (
          <div className="px-5 pb-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
              <div className="space-y-4 min-w-0">
                <SettingsSection icon={<Smartphone className="h-4 w-4" />} title="رقم الإرسال" desc="رقم واتساب الذي تصل منه رسائل التحقق لمستخدميك.">
                    <Select
                      aria-label="رقم الإرسال"
                      value={form.senderChannelId ?? ''}
                      disabled={!canConfigure}
                      onChange={(e) => setForm({ ...form, senderChannelId: e.target.value || null })}
                      tip="الرقم الذي تصل منه رسائل التحقق لمستخدميك."
                    >
                      <option value="">اختر رقماً مربوطاً</option>
                      {waChannels.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} — {c.identifier}
                        </option>
                      ))}
                    </Select>
                </SettingsSection>
                <SettingsSection icon={<KeyRound className="h-4 w-4" />} title="شكل الرمز" desc="عدد خانات الرمز ونوعه كما يظهر في الرسالة.">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Select
                        label="طول الرمز"
                        value={String(form.codeLength)}
                        disabled={!canConfigure}
                        onChange={(e) => setForm({ ...form, codeLength: Number(e.target.value) })}
                      >
                        {[4, 5, 6, 7, 8].map((n) => (
                          <option key={n} value={n}>
                            {n} خانات
                          </option>
                        ))}
                      </Select>
                      <Select
                        label="نوع الرمز"
                        value={form.codeType}
                        disabled={!canConfigure}
                        onChange={(e) => setForm({ ...form, codeType: e.target.value as OtpSettings['codeType'] })}
                      >
                        <option value="numeric">أرقام فقط</option>
                        <option value="alphanumeric">أرقام وحروف</option>
                      </Select>
                  </div>
                </SettingsSection>
                <SettingsSection icon={<ShieldCheck className="h-4 w-4" />} title="الأمان" desc="متى ينتهي الرمز، وكم مرة يُسمح بالمحاولة، والمدة بين طلبين لنفس الرقم.">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <Input
                        label="مدة الصلاحية (دقائق)"
                        type="number"
                        min={1}
                        max={60}
                        value={Math.round(form.ttlSeconds / 60)}
                        disabled={!canConfigure}
                        onChange={(e) => setForm({ ...form, ttlSeconds: Math.max(1, Number(e.target.value)) * 60 })}
                        tip="بعدها ينتهي الرمز ويطلب المستخدم رمزًا جديدًا."
                      />
                      <Input
                        label="أقصى عدد محاولات"
                        type="number"
                        min={1}
                        max={10}
                        value={form.maxAttempts}
                        disabled={!canConfigure}
                        onChange={(e) => setForm({ ...form, maxAttempts: Number(e.target.value) })}
                        tip="بعدها يُلغى الرمز ويطلب المستخدم رمزًا جديدًا."
                      />
                      <Input
                        label="بين طلبين (ثوانٍ)"
                        type="number"
                        min={0}
                        max={600}
                        value={form.cooldownSeconds}
                        disabled={!canConfigure}
                        onChange={(e) => setForm({ ...form, cooldownSeconds: Number(e.target.value) })}
                        tip="تمنع إرسال رموز متكررة لنفس الرقم في وقت قصير."
                      />
                  </div>
                </SettingsSection>
                {canConfigure ? (
                  <div className="flex justify-end pt-1">
                    <Button
                      className="text-white"
                      onClick={() => {
                        if (!form.senderChannelId) return showToast('اختر رقم الإرسال أولاً', 'error');
                        const firstSubmit = settings.templateStatus === 'none';
                        saveSettings(form);
                        setForm(useDeveloperStore.getState().settings);
                        showToast(
                          firstSubmit ? 'تم الحفظ وإرسال قالب رسالة التحقق لـ Meta للمراجعة' : 'تم حفظ إعدادات OTP',
                          'success',
                        );
                      }}
                    >
                      <Check className="h-4 w-4" /> حفظ الإعدادات
                    </Button>
                  </div>
                ) : (
                  <p className="text-small text-muted-light dark:text-muted-dark">
                    ليس لديك صلاحية تعديل الإعدادات.
                  </p>
                )}
              </div>
              <aside className="flex">
                <SettingsSection className="flex-1" icon={<FileCode2 className="h-4 w-4" />} title="قالب رسالة التحقق" desc="يُنشئه Qhub على حسابك في واتساب، ويُرسل إلى Meta للاعتماد.">
                  <div className="flex flex-col xl:flex-row gap-5">
                    <div className="flex-none rounded-xl bg-bg-light dark:bg-bg-dark py-4 px-4 sm:px-6">
                      <PhonePreview
                        sender={waChannels.find((c) => c.id === form.senderChannelId)?.name ?? waChannels[0]?.name ?? 'حسابك'}
                        code={(form.codeType === 'numeric' ? '48291375' : 'A7K2Q9XB').slice(0, form.codeLength)}
                        ttlMin={Math.round(form.ttlSeconds / 60)}
                      />
                      <p className="text-[12px] text-muted-light dark:text-muted-dark text-center mt-3 max-w-[270px] mx-auto">معاينة على جوال المستخدم — تتغير مباشرة مع الإعدادات.</p>
                    </div>
                    <div className="flex-1 min-w-0 space-y-4">
                    <TemplateCard
                      part="status"
                      settings={settings}
                      canConfigure={canConfigure}
                      senderName={waChannels.find((c) => c.id === form.senderChannelId)?.name ?? waChannels[0]?.name ?? 'حسابك'}
                      onResubmit={() => {
                        resubmitTemplate();
                        setForm((f) => ({ ...f, templateStatus: 'pending' }));
                        showToast('تم إرسال القالب لـ Meta للمراجعة', 'success');
                      }}
                    />
                    <TemplateCard
                      part="details"
                      settings={settings}
                      canConfigure={canConfigure}
                      senderName={waChannels.find((c) => c.id === form.senderChannelId)?.name ?? waChannels[0]?.name ?? 'حسابك'}
                      onResubmit={() => {
                        resubmitTemplate();
                        setForm((f) => ({ ...f, templateStatus: 'pending' }));
                        showToast('تم إرسال القالب لـ Meta للمراجعة', 'success');
                      }}
                    />
                    </div>
                  </div>
                </SettingsSection>
              </aside>
            </div>
          </div>
        )}

        {/* ── السجلات ───────────────────────────────────────────────── */}
        {tab === 'logs' &&
          (!canLogs ? (
            <p className="text-small text-muted-light dark:text-muted-dark px-5 pb-5">
              ليس لديك صلاحية عرض السجلات.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="px-5 flex items-end justify-between gap-3 flex-wrap">
                <span />
                <div className="w-full sm:w-56">
                  <Select
                    label="الحالة"
                    value={logFilter}
                    onChange={(e) => setLogFilter(e.target.value as OtpRequestStatus | 'all')}
                  >
                    <option value="all">كل الحالات ({requests.length})</option>
                    {WEBHOOK_EVENTS.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABEL[s]} ({requests.filter((r) => r.status === s).length})
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-body">
                  <thead className="bg-bg-light dark:bg-bg-dark text-small text-muted-light dark:text-muted-dark">
                    <tr>
                      <th className={TH}>Request ID</th>
                      <th className={TH}>الرقم</th>
                      <th className={TH}>المفتاح</th>
                      <th className={TH}>البيئة</th>
                      <th className={TH}>الحالة</th>
                      <th className={TH}>المحاولات</th>
                      <th className={TH}>الوقت</th>
                      <th className={TH}>سبب الفشل</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-light dark:divide-border-dark">
                    {visibleLogs.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-3 text-small font-mono" dir="ltr">
                          {r.id}
                        </td>
                        <td className="px-4 py-3 text-small font-mono whitespace-nowrap" dir="ltr">
                          {r.phoneMasked}
                        </td>
                        <td className="px-4 py-3 text-small">{keyName(r.keyId)}</td>
                        <td className="px-4 py-3 text-small">{r.env === 'live' ? 'Live' : 'Test'}</td>
                        <td className="px-4 py-3">
                          <Pill className={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Pill>
                        </td>
                        <td className="px-4 py-3 text-small tabular-nums">{r.attempts}</td>
                        <td className="px-4 py-3 text-small whitespace-nowrap">
                          {formatDate(r.createdAt)} · {formatTime(r.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-small text-muted-light dark:text-muted-dark">
                          {r.errorMessage ?? '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {visibleLogs.length === 0 && (
                  <p className="text-small text-muted-light dark:text-muted-dark px-5 py-6 text-center">
                    لا توجد طلبات بهذه الحالة.
                  </p>
                )}
              </div>
              <div className="h-1" />
            </div>
          ))}

        {/* ── الويبهوك ──────────────────────────────────────────────── */}
        {tab === 'webhook' && (
          <div className="px-5 pb-5 space-y-4">
            <p className="text-small text-muted-light dark:text-muted-dark">نرسل طلب POST إلى خادمك عند كل تغيّر في حالة رمز التحقق (إرسال، وصول، تحقق، فشل)، فتعرف النتيجة فورًا دون استعلام متكرر.</p>
            <Input
              label="Webhook URL"
              tip="رابط على خادمك يستقبل الإشعارات. يجب أن يبدأ بـ https://"
              placeholder="https://yourapp.com/webhooks/qhub-otp"
              dir="ltr"
              value={hook.url}
              disabled={!canConfigure}
              onChange={(e) => setHook({ ...hook, url: e.target.value })}
            />
            <div className="space-y-1.5">
              <span className="text-small font-medium text-muted-light dark:text-muted-dark">Signing Secret</span>
              <p className="text-[12px] text-muted-light dark:text-muted-dark">مفتاح سري نوقّع به كل إشعار نرسله، ليتحقق خادمك أن الإشعار صادر من Qhub فعلًا. احفظه في خادمك ولا تشاركه.</p>
              <div className="flex items-center gap-2 flex-wrap">
                <code
                  dir="ltr"
                  className="flex-1 min-w-[12rem] h-10 px-3 rounded-input border border-border-light dark:border-border-dark bg-bg-light dark:bg-bg-dark text-small flex items-center overflow-x-auto"
                >
                  {hook.secret || 'لم يُنشأ بعد'}
                </code>
                {canConfigure && (
                  <>
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setHook({ ...hook, secret: generateWebhookSecret() });
                        showToast(hook.secret ? 'تم إنشاء Signing Secret جديد — حدّثه في خادمك' : 'تم إنشاء Signing Secret', 'success');
                      }}
                    >
                      <RefreshCw className="h-4 w-4" /> {hook.secret ? 'إنشاء Secret جديد' : 'إنشاء Secret'}
                    </Button>
                    <Button
                      variant="ghost"
                      disabled={!hook.secret}
                      onClick={() => {
                        void navigator.clipboard?.writeText(hook.secret)?.catch(() => undefined);
                        showToast('تم نسخ Signing Secret', 'success');
                      }}
                    >
                      <Copy className="h-4 w-4" /> نسخ
                    </Button>
                  </>
                )}
              </div>
            </div>
            <div className="space-y-2">
              <span className="text-small font-medium text-muted-light dark:text-muted-dark">الأحداث (Events)</span>
              <div className="flex flex-wrap gap-2">
                {WEBHOOK_EVENTS.map((ev) => {
                  const on = hook.events.includes(ev);
                  return (
                    <button
                      key={ev}
                      type="button"
                      disabled={!canConfigure}
                      onClick={() =>
                        setHook({ ...hook, events: on ? hook.events.filter((e) => e !== ev) : [...hook.events, ev] })
                      }
                      className={cn(
                        'h-9 px-4 rounded-full text-small font-semibold border transition-colors disabled:opacity-60',
                        on
                          ? 'bg-primary/10 border-primary/40 text-primary'
                          : 'border-border-light dark:border-border-dark text-muted-light dark:text-muted-dark',
                      )}
                    >
                      {on && <Check className="h-3.5 w-3.5 inline-block me-1" />}
                      {STATUS_LABEL[ev]} <code dir="ltr" className="ms-1 text-[11px] opacity-70">otp.{ev}</code>
                    </button>
                  );
                })}
              </div>
            </div>
            <label className="flex items-center gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                className="h-4 w-4 accent-[#2563EB]"
                checked={hook.enabled}
                disabled={!canConfigure}
                onChange={(e) => setHook({ ...hook, enabled: e.target.checked })}
              />
              <span className="text-body">تفعيل Webhook</span>
            </label>
            {canConfigure ? (
              <div className="flex justify-end">
                <Button
                  className="text-white"
                  onClick={() => {
                    if (hook.enabled && !/^https:\/\/.+/.test(hook.url.trim()))
                      return showToast('الرابط يجب أن يبدأ بـ https://', 'error');
                    if (hook.enabled && !hook.secret) return showToast('أنشئ Signing Secret قبل التفعيل', 'error');
                    saveWebhook({ ...hook, url: hook.url.trim() });
                    showToast('تم حفظ إعدادات Webhook', 'success');
                  }}
                >
                  <Check className="h-4 w-4" /> حفظ
                </Button>
              </div>
            ) : (
              <p className="text-small text-muted-light dark:text-muted-dark">
                ليس لديك صلاحية تعديل إعدادات Webhook.
              </p>
            )}
          </div>
        )}

        {/* ── التوثيق ── */}
        {tab === 'docs' && (
          <div className="px-5 pb-6 space-y-6">
            <div className="rounded-card border border-border-light dark:border-border-dark p-4 space-y-3">
              <div>
                <b className="text-body">إرسال تجريبي</b>
                <p className="text-small text-muted-light dark:text-muted-dark mt-0.5">أرسل رمزًا تجريبيًا لرقمك للتأكد من الخدمة. لا يُخصم من حصة باقتك.</p>
              </div>
              {!templateReady && (
                <div className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2.5 text-small flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 text-warning flex-shrink-0 mt-0.5" />
                  <span>
                    لم يتم اعتماد القالب من Meta حاليًا، يمكنك متابعة حالة القالب من{' '}
                    <button type="button" className="text-primary font-semibold hover:underline" onClick={goToTemplate}>
                      إعدادات OTP
                    </button>
                    .
                  </span>
                </div>
              )}
              <div className="flex items-end gap-2 flex-wrap">
                <div className="flex-1 min-w-[12rem]">
                  <Input label="رقم الجوال" placeholder="+96891234567" dir="ltr" value={testPhone} onChange={(e) => setTestPhone(e.target.value)} />
                </div>
                <Button className="text-white" onClick={doSendTest} disabled={!templateReady}>
                  <Send className="h-4 w-4" /> إرسال رمز تجريبي
                </Button>
              </div>
            </div>
            <ApiDocs
              ttlSeconds={form.ttlSeconds}
              codeLength={form.codeLength}
              codeType={form.codeType}
              maxAttempts={form.maxAttempts}
              cooldownSeconds={form.cooldownSeconds}
              quota={otpLimit}
            />
          </div>
        )}
      </Card>

      {/* مفتاح جديد */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="مفتاح API جديد"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              إلغاء
            </Button>
            <Button className="text-white" onClick={submitKey}>
              إنشاء المفتاح
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="اسم المفتاح"
            placeholder="تطبيق الجوال — إنتاج"
            value={draftKey.name}
            onChange={(e) => setDraftKey({ ...draftKey, name: e.target.value })}
          />
          <Select
            label="البيئة"
            value={draftKey.env}
            onChange={(e) => setDraftKey({ ...draftKey, env: e.target.value as 'live' | 'test' })}
            tip="مفتاح Test للتجربة أثناء التطوير فقط، ولا يُخصم من حصة الباقة."
          >
            <option value="live">Live — يُخصم من حصة الباقة</option>
            <option value="test">Test — مجاني</option>
          </Select>
          <div className="space-y-2">
            <span className="text-small font-medium text-muted-light dark:text-muted-dark">الصلاحيات</span>
            {ALL_SCOPES.map((s) => (
              <label key={s} className="flex items-center gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[#2563EB]"
                  checked={draftKey.scopes.includes(s)}
                  onChange={(e) =>
                    setDraftKey({
                      ...draftKey,
                      scopes: e.target.checked ? [...draftKey.scopes, s] : draftKey.scopes.filter((x) => x !== s),
                    })
                  }
                />
                <span className="text-body">
                  {SCOPE_LABEL[s]} <code dir="ltr" className="text-small text-muted-light dark:text-muted-dark">{s}</code>
                </span>
              </label>
            ))}
          </div>
        </div>
      </Modal>

      {/* السر — يُعرض مرة واحدة */}
      <Modal
        open={!!justCreated}
        onClose={dismissJustCreated}
        title="انسخ المفتاح الآن"
        size="lg"
        footer={
          <Button className="text-white" onClick={dismissJustCreated}>
            تم النسخ
          </Button>
        }
      >
        {justCreated && (
          <div className="space-y-3">
            <div className="rounded-card border border-warning/30 bg-warning/10 px-4 py-3 flex items-start gap-3 text-small">
              <AlertTriangle className="h-5 w-5 text-warning flex-shrink-0 mt-0.5" />
              <p>
                انسخ مفتاح «{justCreated.name}» واحفظه في مكان آمن، لن يظهر مرة أخرى. إذا فقدته يمكنك إعادة إنشائه للحصول على مفتاح جديد.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <code
                dir="ltr"
                className="flex-1 min-w-0 px-3 py-2.5 rounded-input border border-border-light dark:border-border-dark bg-bg-light dark:bg-bg-dark text-small overflow-x-auto"
              >
                {justCreated.secret}
              </code>
              <Button
                variant="secondary"
                onClick={() => {
                  void navigator.clipboard?.writeText(justCreated.secret)?.catch(() => undefined);
                  showToast('تم نسخ المفتاح', 'success');
                }}
              >
                <Copy className="h-4 w-4" /> نسخ
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

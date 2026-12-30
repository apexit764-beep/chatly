import { useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowDown, ArrowRight, ArrowUp, Plus, X } from 'lucide-react';
import { Button, Card, InfoTip, Modal } from '@components/ui';
import { ChatTemplatePreview } from '@components/chatTemplates/ChatTemplatePreview';
import { ImagePicker } from '@components/chatTemplates/ImagePicker';
import { useChatTemplateStore } from '@/store/useChatTemplateStore';
import { useUIStore } from '@/store/useUIStore';
import { useDataStore } from '@/store/useDataStore';
import { usePermission } from '@/hooks/usePermission';
import { cn } from '@/utils/cn';
import {
  ANSWER_KINDS,
  MAX_BUTTONS,
  MAX_LIST_ITEMS,
  MAX_OPTION_LENGTH,
  MAX_SHOP_ITEMS,
  MAX_SIZES,
  IMAGE_STEPS,
  MIN_OPTIONS,
  STORE_STEP_TYPES,
  newShopItem,
  type CatalogConfig,
  type CheckoutConfig,
  type ShopItem,
  REMINDER_CHOICES,
  STEP_TYPES,
  agentsFor,
  blankTemplate,
  deptOf,
  deptTarget,
  newStep,
  numbersTakenBy,
  validateForPublish,
  type AnswerKind,
  type ChatStep,
  type ChatTemplate,
  type StepTarget,
  type StepType,
} from '@/utils/chatTemplates';

const fieldClass =
  'w-full rounded-input border border-border-light bg-white px-3 py-2 text-body focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10 dark:border-border-dark dark:bg-surface-dark';
const stepTone: Record<StepType, string> = {
  msg: 'border-s-blue-500',
  ask: 'border-s-amber-500',
  btn: 'border-s-green-600',
  list: 'border-s-teal-600',
  agent: 'border-s-violet-600',
  end: 'border-s-red-600',
  catalog: 'border-s-orange-500',
  checkout: 'border-s-emerald-600',
};

type Tab = 'steps' | 'settings';

export default function ChatTemplateEditor(): JSX.Element {
  const { id = 'new' } = useParams();
  const location = useLocation();
  const stored = useChatTemplateStore((s) => s.templates.find((t) => t.id === id));
  const canManage = usePermission().has('chat_templates.manage');
  const initial = useMemo<ChatTemplate | null>(() => {
    if (id === 'new') return (location.state as { draft?: ChatTemplate } | null)?.draft ?? blankTemplate();
    return stored ? (JSON.parse(JSON.stringify(stored)) as ChatTemplate) : null;
    // The draft is read once, when the page opens for this id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  if (!initial || !canManage) return <Navigate to="/chat-templates" replace />;
  return <Editor key={id} initial={initial} isNew={id === 'new'} />;
}

function Editor({ initial, isNew }: { initial: ChatTemplate; isNew: boolean }): JSX.Element {
  const navigate = useNavigate();
  const templates = useChatTemplateStore((s) => s.templates);
  const upsert = useChatTemplateStore((s) => s.upsert);
  const showToast = useUIStore((s) => s.showToast);
  const departments = useDataStore((s) => s.departments);
  const channels = useDataStore((s) => s.channels);
  const numbers = useMemo(() => channels.filter((c) => c.type === 'whatsapp'), [channels]);

  // A number works with one switched-on template; the ones another template holds are locked here
  // and dropped from this template so it never opens holding a number it cannot keep.
  const [draft, setDraft] = useState<ChatTemplate>(() => {
    const held = numbersTakenBy(initial, useChatTemplateStore.getState().templates);
    const channelIds = (initial.channelIds ?? []).filter((c) => !held.has(c));
    const fallbackAgents: Record<string, string> = {};
    channelIds.forEach((c) => { const a = initial.fallbackAgents?.[c]; if (a) fallbackAgents[c] = a; });
    return { ...initial, channelIds, fallbackAgents };
  });
  const taken = useMemo(() => numbersTakenBy(draft, templates), [draft, templates]);
  const freeNumbers = numbers.filter((n) => !taken.has(n.id));
  const numberName = (id: string): string => channels.find((c) => c.id === id)?.name ?? id;
  const agents = useDataStore((s) => s.agents);
  const agentIdsFor = (channelId: string): string[] => agentsFor(agents, channelId).map((a) => a.id);
  const [tab, setTab] = useState<Tab>('steps');
  const [errStep, setErrStep] = useState<string | null>(null);
  const [addAt, setAddAt] = useState<number | null>(null);
  /**
   * What the phone shows: the template as opened, then a copy taken each time «معاينة» is
   * pressed. It does not follow every keystroke.
   */
  const [shown, setShown] = useState<ChatTemplate>(() => JSON.parse(JSON.stringify(draft)) as ChatTemplate);
  const preview = (): void => setShown(JSON.parse(JSON.stringify(draft)) as ChatTemplate);
  // Only what the phone plays counts; saving (status) or picking numbers does not make it stale.
  const playKey = (t: ChatTemplate): string => JSON.stringify([t.steps, t.retry, t.remind]);
  const stale = useMemo(() => playKey(draft) !== playKey(shown), [draft, shown]);

  const published = draft.status === 'published';
  const patch = (p: Partial<ChatTemplate>): void => setDraft((d) => ({ ...d, ...p }));
  /** Picks the numbers; a number taken off loses its staff member. */
  const setNumbers = (channelIds: string[]): void => setDraft((d) => {
    const fallbackAgents: Record<string, string> = {};
    channelIds.forEach((c) => { const a = d.fallbackAgents?.[c]; if (a) fallbackAgents[c] = a; });
    return { ...d, channelIds, fallbackAgents };
  });
  const patchStep = (stepId: string, p: Partial<ChatStep>): void => {
    setDraft((d) => ({ ...d, steps: d.steps.map((s) => (s.id === stepId ? { ...s, ...p } : s)) }));
    if (errStep === stepId) setErrStep(null);
  };

  useEffect(() => {
    if (!errStep) return;
    document.getElementById(`step_${errStep}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [errStep, tab]);

  const commit = (status: ChatTemplate['status']): void => {
    upsert({ ...draft, status });
    setDraft((d) => ({ ...d, status }));
    if (isNew) navigate(`/chat-templates/${draft.id}`, { replace: true });
  };

  const saveDraft = (): void => {
    if (!draft.name.trim()) { showToast('أدخل اسم القالب', 'error'); return; }
    commit('draft');
    showToast('تم حفظ القالب كمسودة', 'success');
  };

  const publish = (): void => {
    const issue = validateForPublish(draft, templates, departments.map((d) => d.id), numberName, agentIdsFor);
    if (issue) {
      setTab(issue.tab);
      setErrStep(issue.stepId ?? null);
      showToast(issue.message, 'error');
      return;
    }
    commit('published');
    showToast(published ? 'تم حفظ التعديلات' : 'تم نشر القالب', 'success');
  };

  const move = (i: number, dir: -1 | 1): void => {
    setDraft((d) => {
      const steps = [...d.steps];
      [steps[i], steps[i + dir]] = [steps[i + dir], steps[i]];
      return { ...d, steps };
    });
  };

  const removeStep = (stepId: string): void => {
    setDraft((d) => {
      const fix = (g: StepTarget, fallback: StepTarget): StepTarget => (g === stepId ? fallback : g);
      return {
        ...d,
        steps: d.steps
          .filter((s) => s.id !== stepId)
          .map((s) => ({
            ...s,
            go: fix(s.go, 'next'),
            opts: s.opts?.map((o) => ({ ...o, go: fix(o.go, 'next') })),
            shop: s.shop ? { ...s.shop, moreGo: s.shop.moreGo === stepId ? undefined : s.shop.moreGo } : undefined,
          })),
      };
    });
  };

  const addStep = (pos: number, type: StepType): void => {
    const step = newStep(type);
    setDraft((d) => {
      const steps = [...d.steps];
      steps.splice(pos, 0, step);
      return { ...d, steps };
    });
    setAddAt(null);
    setTimeout(() => {
      const el = document.getElementById(`step_${step.id}`);
      el?.scrollIntoView({ block: 'center' });
      el?.querySelector('textarea')?.focus();
    }, 50);
  };

  /**
   * The targets a step can lead to: other steps, hand-over to any staff member or to one
   * department, end and the next step. `value` keeps a deleted department visible.
   */
  const targetOptions = (current: string, value?: StepTarget): JSX.Element[] => {
    const gone = deptOf(value);
    return [
      <option key="next" value="next">الخطوة التالية</option>,
      ...draft.steps
        .filter((s) => s.id !== current)
        .map((s) => <option key={s.id} value={s.id}>{`الخطوة ${draft.steps.indexOf(s) + 1}: ${STEP_TYPES[s.type].title}`}</option>),
      <option key="agent" value="agent">تحويل لموظف</option>,
      ...departments.map((d) => <option key={d.id} value={deptTarget(d.id)}>{`تحويل لقسم: ${d.name}`}</option>),
      ...(gone && !departments.some((d) => d.id === gone) ? [<option key="gone" value={value}>قسم محذوف — اختر قسمًا آخر</option>] : []),
      <option key="end" value="end">إنهاء القالب</option>,
    ];
  };

  const small = 'rounded-input border border-border-light bg-white px-2.5 py-1.5 text-small dark:border-border-dark dark:bg-surface-dark';
  const tick = (on: boolean, label: string, onChange: (v: boolean) => void): JSX.Element => (
    <label className="flex cursor-pointer items-center gap-2 text-small">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-[var(--color-primary,#2563eb)]" />
      {label}
    </label>
  );

  const catalogEditor = (s: ChatStep, c: CatalogConfig): JSX.Element => {
    const setShop = (p: Partial<CatalogConfig>): void => patchStep(s.id, { shop: { ...c, ...p } });
    const setItem = (k: number, p: Partial<ShopItem>): void => setShop({ items: c.items.map((it, j) => (j === k ? { ...it, ...p } : it)) });
    const num = (v: string): number | null => (v.trim() === '' ? null : Math.max(0, Math.floor(Number(v)) || 0));
    return (
      <div className="mt-3 space-y-3">
        <div>
          <div className="mb-1 flex items-center justify-between">
            <b className="text-small">الأصناف</b>
            <span className="text-[11.5px] text-muted-light dark:text-muted-dark">{c.items.length}/{MAX_SHOP_ITEMS}</span>
          </div>
          <p className="mb-2 text-[11.5px] leading-relaxed text-muted-light dark:text-muted-dark">مع صورة لكل صنف تظهر الأصناف ككاروسيل يقلّب فيه العميل، وبدون صور تظهر كقائمة. الصنف الذي نفد مخزونه لا يظهر.</p>
          <div className="space-y-2">
            {c.items.map((it, k) => (
              <div key={it.id} className="rounded-card border border-border-light bg-bg-light/50 p-3 dark:border-border-dark dark:bg-bg-dark/40">
                <div className="flex gap-3">
                  <ImagePicker variant="item" value={it.image} onChange={(image) => setItem(k, { image })} />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex items-center gap-2">
                      <input value={it.title} placeholder="اسم الصنف" onChange={(e) => setItem(k, { title: e.target.value })} className={cn(small, 'min-w-0 flex-1 font-semibold')} />
                      <button
                        type="button"
                        aria-label="حذف الصنف"
                        onClick={() => {
                          if (c.items.length <= 1) { showToast('أضف صنفًا واحدًا على الأقل', 'error'); return; }
                          setShop({ items: c.items.filter((_, j) => j !== k) });
                        }}
                        className="flex h-7 w-7 flex-none items-center justify-center rounded-lg border border-border-light text-danger dark:border-border-dark"
                      ><X className="h-3.5 w-3.5" /></button>
                    </div>
                    <input value={it.desc} placeholder="وصف قصير (مكونات، خامة، لون…)" onChange={(e) => setItem(k, { desc: e.target.value })} className={cn(small, 'w-full')} />
                    <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted-light dark:text-muted-dark">
                      السعر
                      <input type="number" min={0} step="0.01" value={it.price || ''} onChange={(e) => setItem(k, { price: Number(e.target.value) || 0 })} className={cn(small, 'w-24 tabular-nums')} />
                      {c.currency}
                      {!it.sizes?.length && (
                        <>
                          <span className="ms-2">المخزون</span>
                          <input type="number" min={0} value={it.stock ?? ''} placeholder="غير محدود" onChange={(e) => setItem(k, { stock: num(e.target.value) })} className={cn(small, 'w-28 tabular-nums')} />
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <div className="mt-2 border-t border-dashed border-border-light pt-2 dark:border-border-dark">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-bold">المقاسات</span>
                    <button
                      type="button"
                      disabled={(it.sizes?.length ?? 0) >= MAX_SIZES}
                      onClick={() => setItem(k, { sizes: [...(it.sizes ?? []), { label: '', stock: null }] })}
                      className="text-[12px] font-semibold text-primary disabled:opacity-40"
                    >+ إضافة مقاس</button>
                  </div>
                  {!it.sizes?.length ? (
                    <p className="text-[11.5px] text-muted-light dark:text-muted-dark">اختياري. كل مقاس بمخزونه، والمقاس الذي نفد لا يظهر للعميل.</p>
                  ) : (
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {it.sizes.map((z, zi) => {
                        const setSize = (p: Partial<typeof z>): void => setItem(k, { sizes: it.sizes!.map((x, xi) => (xi === zi ? { ...x, ...p } : x)) });
                        return (
                          <div key={zi} className={cn('flex items-center gap-1 rounded-lg border border-border-light bg-white p-1 dark:border-border-dark dark:bg-surface-dark', z.stock === 0 && 'opacity-60')}>
                            <input value={z.label} placeholder="المقاس" onChange={(e) => setSize({ label: e.target.value })} className="w-14 rounded border border-border-light px-1.5 py-0.5 text-center text-small dark:border-border-dark dark:bg-surface-dark" />
                            <input type="number" min={0} value={z.stock ?? ''} placeholder="∞" title="المخزون (فارغ = غير محدود)" onChange={(e) => setSize({ stock: num(e.target.value) })} className="w-14 rounded border border-border-light px-1.5 py-0.5 text-center text-small tabular-nums dark:border-border-dark dark:bg-surface-dark" />
                            <button type="button" aria-label="حذف المقاس" onClick={() => setItem(k, { sizes: it.sizes!.filter((_, xi) => xi !== zi) })} className="px-1 text-danger"><X className="h-3 w-3" /></button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
          <Button type="button" variant="secondary" size="sm" className="mt-2" disabled={c.items.length >= MAX_SHOP_ITEMS} onClick={() => setShop({ items: [...c.items, newShopItem()] })}>
            <Plus className="h-3.5 w-3.5" /> إضافة صنف
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-[12px] text-muted-light dark:text-muted-dark">
            زر الاختيار على كل صنف
            <input value={c.pickLabel} maxLength={MAX_OPTION_LENGTH} onChange={(e) => setShop({ pickLabel: e.target.value })} className={cn(small, 'mt-1 w-full')} />
          </label>
          <label className="text-[12px] text-muted-light dark:text-muted-dark">
            العملة
            <input value={c.currency} maxLength={6} onChange={(e) => setShop({ currency: e.target.value })} className={cn(small, 'mt-1 w-full')} />
          </label>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {tick(c.askQty, 'اسأل عن الكمية', (askQty) => setShop({ askQty }))}
          {tick(c.cart, 'سلة مشتريات (يضيف العميل أكثر من صنف)', (cart) => setShop({ cart }))}
        </div>
        {c.cart && (
          <div className="flex flex-wrap items-center gap-2 text-small text-muted-light dark:text-muted-dark">
            زر «أضف صنفًا آخر» يذهب إلى:
            <select value={c.moreGo ?? ''} onChange={(e) => setShop({ moreGo: e.target.value || undefined })} className="min-w-[190px] rounded-input border border-border-light bg-white px-2 py-1.5 text-small dark:border-border-dark dark:bg-surface-dark">
              <option value="">نفس الأصناف</option>
              {draft.steps.filter((x) => x.id !== s.id).map((x) => <option key={x.id} value={x.id}>{`الخطوة ${draft.steps.indexOf(x) + 1}: ${STEP_TYPES[x.type].title}`}</option>)}
            </select>
          </div>
        )}
      </div>
    );
  };

  const checkoutEditor = (s: ChatStep, c: CheckoutConfig): JSX.Element => {
    const setCo = (p: Partial<CheckoutConfig>): void => patchStep(s.id, { checkout: { ...c, ...p } });
    return (
      <div className="space-y-3">
        <p className="text-[12px] leading-relaxed text-muted-light dark:text-muted-dark">يرسل ملخص السلة، ثم يطلب الموقع وطريقة الدفع، ويؤكد الطلب برقم. ويصل الطلب كاملًا لفريقك كملاحظة في المحادثة.</p>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {tick(c.askLocation, 'اطلب موقع التوصيل', (askLocation) => setCo({ askLocation }))}
          {tick(c.cod, 'الدفع عند الاستلام', (cod) => setCo({ cod }))}
        </div>
        <label className="block text-[12px] text-muted-light dark:text-muted-dark">
          رابط الدفع الإلكتروني (اختياري)
          <input dir="ltr" value={c.payUrl} placeholder="https://" onChange={(e) => setCo({ payUrl: e.target.value })} className={cn(small, 'mt-1 w-full text-start')} />
        </label>
        <label className="block text-[12px] text-muted-light dark:text-muted-dark">
          رسالة تأكيد الطلب
          <input value={c.doneText} onChange={(e) => setCo({ doneText: e.target.value })} className={cn(small, 'mt-1 w-full')} />
          <span className="mt-1 block text-[11px]">{'{order} رقم الطلب · {total} الإجمالي'}</span>
        </label>
      </div>
    );
  };

  const stepCard = (s: ChatStep, i: number): JSX.Element => {
    const hasOptions = s.type === 'btn' || s.type === 'list';
    const max = s.type === 'btn' ? MAX_BUTTONS : MAX_LIST_ITEMS;
    const opts = s.opts ?? [];
    const setOpt = (j: number, p: Partial<(typeof opts)[number]>): void =>
      patchStep(s.id, { opts: opts.map((o, k) => (k === j ? { ...o, ...p } : o)) });
    const goSelect = 'min-w-[190px] rounded-input border border-border-light bg-white px-2 py-1.5 text-small dark:border-border-dark dark:bg-surface-dark';
    return (
      <div
        id={`step_${s.id}`}
        className={cn(
          'rounded-card border border-border-light border-s-[5px] bg-white p-4 dark:border-border-dark dark:bg-surface-dark',
          stepTone[s.type],
          errStep === s.id && 'ring-2 ring-danger/40 border-danger',
        )}
      >
        <div className="mb-2.5 flex items-center gap-2">
          <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-gray-900 text-[12px] font-bold text-white" style={{ color: '#fff' }}>{i + 1}</span>
          <span className="text-body font-bold">{STEP_TYPES[s.type].title}</span>
          <span className="flex-1" />
          <button type="button" title="لأعلى" disabled={i === 0} onClick={() => move(i, -1)} className="flex h-7 w-7 items-center justify-center rounded-lg border border-border-light disabled:opacity-30 dark:border-border-dark"><ArrowUp className="h-3.5 w-3.5" /></button>
          <button type="button" title="لأسفل" disabled={i === draft.steps.length - 1} onClick={() => move(i, 1)} className="flex h-7 w-7 items-center justify-center rounded-lg border border-border-light disabled:opacity-30 dark:border-border-dark"><ArrowDown className="h-3.5 w-3.5" /></button>
          <button type="button" title="حذف الخطوة" onClick={() => removeStep(s.id)} className="flex h-7 w-7 items-center justify-center rounded-lg border border-border-light text-danger dark:border-border-dark"><X className="h-3.5 w-3.5" /></button>
        </div>

        {s.type !== 'checkout' && (
          <textarea
            rows={2}
            value={s.text}
            placeholder={s.type === 'agent' ? 'رسالة قبل التحويل (اختياري)' : s.type === 'catalog' ? 'رسالة فوق الأصناف، مثل: اختر من المنيو 👇' : 'نص الرسالة'}
            onChange={(e) => patchStep(s.id, { text: e.target.value })}
            className={cn(fieldClass, 'resize-y leading-relaxed')}
          />
        )}
        {IMAGE_STEPS.includes(s.type) && <ImagePicker value={s.image} onChange={(image) => patchStep(s.id, { image })} />}
        {s.type === 'list' && (
          <p className="mt-1.5 text-[11.5px] text-muted-light dark:text-muted-dark">واتساب لا يسمح بإرفاق صورة مع قائمة الاختيارات. لإرسال صورة، أضف قبلها خطوة «رسالة نصية» بصورة.</p>
        )}
        {s.type === 'catalog' && s.shop && catalogEditor(s, s.shop)}
        {s.type === 'checkout' && s.checkout && checkoutEditor(s, s.checkout)}
        {s.text.includes('{') && !s.text.includes('{اسم العميل}') && (
          <p className="mt-1 text-[11.5px] text-warning">المتغير الوحيد المتاح هو {'{اسم العميل}'}.</p>
        )}

        {s.type === 'ask' && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-small text-muted-light dark:text-muted-dark">
            نوع الإجابة:
            <select value={s.valid} onChange={(e) => patchStep(s.id, { valid: e.target.value as AnswerKind })} className={goSelect}>
              {Object.entries(ANSWER_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
        )}

        {s.type === 'list' && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-small text-muted-light dark:text-muted-dark">
            نص زر القائمة:
            <input
              value={s.btnLabel ?? ''}
              maxLength={MAX_OPTION_LENGTH}
              placeholder="مثال: عرض الخيارات"
              onChange={(e) => patchStep(s.id, { btnLabel: e.target.value })}
              className="w-[200px] rounded-input border border-border-light bg-white px-2 py-1.5 text-small dark:border-border-dark dark:bg-surface-dark"
            />
          </div>
        )}

        {hasOptions && (
          <div className="mt-3">
            <div className="mb-1 grid grid-cols-[1fr_52px_190px_28px] gap-2 text-[11.5px] font-bold text-muted-light dark:text-muted-dark">
              <span>نص الخيار</span><span /><span>بعد اختياره يذهب إلى</span><span />
            </div>
            {opts.map((o, j) => (
              <div key={j} className="mb-1.5 grid grid-cols-[1fr_52px_190px_28px] items-center gap-2">
                <input
                  value={o.label}
                  placeholder={`الخيار ${j + 1}`}
                  onChange={(e) => setOpt(j, { label: e.target.value })}
                  className="rounded-input border border-border-light bg-white px-2.5 py-1.5 text-small dark:border-border-dark dark:bg-surface-dark"
                />
                <span className={cn('text-center text-[11px] tabular-nums', o.label.length > MAX_OPTION_LENGTH ? 'font-bold text-danger' : 'text-muted-light dark:text-muted-dark')}>
                  {o.label.length}/{MAX_OPTION_LENGTH}
                </span>
                <select value={o.go} onChange={(e) => setOpt(j, { go: e.target.value })} className={cn(goSelect, 'min-w-0')}>{targetOptions(s.id, o.go)}</select>
                <button
                  type="button"
                  aria-label="حذف الخيار"
                  onClick={() => {
                    if (opts.length <= MIN_OPTIONS) { showToast('يجب أن تحتوي الخطوة على خيارين على الأقل', 'error'); return; }
                    patchStep(s.id, { opts: opts.filter((_, k) => k !== j) });
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-border-light dark:border-border-dark"
                ><X className="h-3.5 w-3.5" /></button>
              </div>
            ))}
            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" size="sm" disabled={opts.length >= max} onClick={() => patchStep(s.id, { opts: [...opts, { label: '', go: 'next' }] })}>
                <Plus className="h-3.5 w-3.5" /> إضافة خيار
              </Button>
              <span className="text-[11.5px] text-muted-light dark:text-muted-dark">{opts.length}/{max}</span>
            </div>
          </div>
        )}

        {(s.type === 'msg' || s.type === 'ask' || s.type === 'catalog' || s.type === 'checkout') && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-small text-muted-light dark:text-muted-dark">
            بعدها يذهب إلى:
            <select value={s.go} onChange={(e) => patchStep(s.id, { go: e.target.value })} className={goSelect}>{targetOptions(s.id, s.go)}</select>
          </div>
        )}
        {s.type === 'agent' && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-small text-muted-light dark:text-muted-dark">
            تُحوَّل المحادثة إلى:
            <select value={s.dept ?? ''} onChange={(e) => patchStep(s.id, { dept: e.target.value || undefined })} className={goSelect}>
              <option value="">أي موظف متاح</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{`قسم ${d.name}`}</option>)}
              {s.dept && !departments.some((d) => d.id === s.dept) && <option value={s.dept}>قسم محذوف — اختر قسمًا آخر</option>}
            </select>
          </div>
        )}
      </div>
    );
  };

  const addButton = (pos: number): JSX.Element => (
    <div className="my-1.5 flex justify-center">
      <button type="button" onClick={() => setAddAt(pos)} className="rounded-full border border-dashed border-gray-400 bg-bg-light px-3.5 py-1 text-[12px] text-muted-light hover:text-current dark:bg-bg-dark dark:text-muted-dark">
        + إضافة خطوة هنا
      </button>
    </div>
  );

  const check = 'mt-1 h-4 w-4 flex-none accent-[var(--color-primary,#2563eb)]';

  return (
    <div className="page-fade p-4 lg:p-6">
      <button type="button" onClick={() => navigate('/chat-templates')} className="mb-2 inline-flex items-center gap-1 text-small text-muted-light hover:text-current dark:text-muted-dark">
        <ArrowRight className="h-4 w-4" /> قوالب المحادثة
      </button>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-[260px] flex-1 items-center gap-2">
          <input
            value={draft.name}
            onChange={(e) => patch({ name: e.target.value })}
            placeholder="اسم القالب"
            aria-label="اسم القالب"
            className={cn(fieldClass, 'max-w-[340px] text-[15px] font-bold')}
          />
          <span className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-bold', published ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning')}>
            {published ? 'منشور' : 'مسودة'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {!published && <Button variant="secondary" onClick={saveDraft} className="rounded-full px-5 text-small font-bold">حفظ كمسودة</Button>}
          {/* Same pill as «قالب جديد», the module's main button. */}
          <button
            type="button"
            onClick={publish}
            className="flex h-10 items-center gap-2 rounded-full bg-gradient-to-l from-primary to-primary-dark px-5 text-small font-bold text-white shadow-sm transition-shadow hover:shadow-md"
            style={{ color: '#fff' }}
          >
            {published ? 'حفظ التعديلات ونشرها' : 'نشر'}
          </button>
        </div>
      </div>

      <div className="mb-4 flex gap-1 border-b border-border-light dark:border-border-dark">
        {([['steps', '01 الخطوات'], ['settings', '02 الإعدادات']] as const).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={cn('-mb-px border-b-[3px] px-4 py-2.5 text-body font-bold', tab === k ? 'border-current' : 'border-transparent text-muted-light dark:text-muted-dark')}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex flex-col items-start gap-5 xl:flex-row">
        <div className="min-w-0 w-full flex-1">
          {tab === 'steps' ? (
            draft.steps.length === 0 ? (
              <Card className="p-8 text-center">
                <p className="mb-1.5 font-bold">ابدأ بإضافة أول خطوة</p>
                <p className="mb-4 text-small text-muted-light dark:text-muted-dark">كل خطوة تظهر تحت السابقة، والقالب يمشي من أعلى لأسفل.</p>
                <Button onClick={() => setAddAt(0)}><Plus className="h-4 w-4" /> إضافة خطوة</Button>
              </Card>
            ) : (
              draft.steps.map((s, i) => (
                <div key={s.id}>
                  {stepCard(s, i)}
                  {addButton(i + 1)}
                </div>
              ))
            )
          ) : (
            <div className="space-y-4">
              <Card className="p-5">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <h3 className="text-body font-bold">الأرقام التي يعمل عليها القالب</h3>
                  {freeNumbers.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setNumbers(draft.channelIds.length === freeNumbers.length ? [] : freeNumbers.map((n) => n.id))}
                      className="text-small font-semibold text-primary"
                    >
                      {draft.channelIds.length === freeNumbers.length ? 'إلغاء تحديد الكل' : 'تحديد الكل'}
                    </button>
                  )}
                </div>
                <p className="mb-3 text-[12px] text-muted-light dark:text-muted-dark">يُرسل القالب تلقائيًا مع أول رسالة من العميل على الأرقام المحددة. يمكنك اختيار أكثر من رقم، ولكل رقم قالب مفعّل واحد فقط. ولكل رقم تختاره، حدّد الموظف الذي تُحوَّل له المحادثة إذا رد العميل بغير الخيارات مرتين.</p>
                {numbers.length === 0 ? (
                  <p className="rounded-card border border-warning/30 bg-warning/5 px-3 py-2 text-small text-warning">لا يوجد رقم واتساب مربوط. اربط رقمًا من القنوات أولًا.</p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {numbers.map((n) => {
                      const on = draft.channelIds.includes(n.id);
                      const holder = taken.get(n.id);
                      const can = agentsFor(agents, n.id);
                      const agentId = draft.fallbackAgents?.[n.id] ?? '';
                      const agentGone = !!agentId && !can.some((a) => a.id === agentId);
                      return (
                        <div
                          key={n.id}
                          title={holder ? `الرقم مستخدم في قالب «${holder.name}». أوقفه أو أزل الرقم منه أولًا.` : undefined}
                          className={cn(
                            'rounded-card border border-border-light p-3 dark:border-border-dark',
                            holder && 'bg-bg-light opacity-60 dark:bg-bg-dark',
                            on && 'border-primary/50 bg-primary/5',
                          )}
                        >
                        <label className={cn('flex gap-3', holder ? 'cursor-not-allowed' : 'cursor-pointer')}>
                          <input
                            type="checkbox"
                            className={cn(check, holder && 'cursor-not-allowed')}
                            checked={on}
                            disabled={!!holder}
                            onChange={(e) => setNumbers(e.target.checked ? [...draft.channelIds, n.id] : draft.channelIds.filter((x) => x !== n.id))}
                          />
                          <div className="min-w-0">
                            <b className="block truncate text-small">{n.name}</b>
                            <small dir="ltr" className="block text-end text-muted-light dark:text-muted-dark">{n.identifier}</small>
                            {n.status !== 'connected' && <small className="block text-warning">الرقم غير متصل حاليًا</small>}
                            {holder && <small className="block text-muted-light dark:text-muted-dark">{`مستخدم في قالب «${holder.name}»`}</small>}
                          </div>
                        </label>
                        {on && (
                          <div className="mt-3 border-t border-dashed border-border-light pt-3 dark:border-border-dark">
                            <label htmlFor={`fa_${n.id}`} className="mb-1 block text-[12px] text-muted-light dark:text-muted-dark">إذا رد العميل بغير الخيارات مرتين، تُحوَّل المحادثة إلى:</label>
                            <select
                              id={`fa_${n.id}`}
                              value={agentId}
                              onChange={(e) => patch({ fallbackAgents: { ...draft.fallbackAgents, [n.id]: e.target.value } })}
                              className={cn('w-full rounded-input border border-border-light bg-white px-2 py-1.5 text-small dark:border-border-dark dark:bg-surface-dark', agentGone && 'border-danger/60')}
                            >
                              <option value="" disabled>اختر الموظف</option>
                              {can.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                              {agentGone && <option value={agentId}>موظف لم يعد متاحًا — اختر موظفًا آخر</option>}
                            </select>
                            {can.length === 0 && <small className="mt-1 block text-warning">لا يوجد موظف لديه صلاحية على هذا الرقم</small>}
                          </div>
                        )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>

              <Card className="p-5">
                <h3 className="mb-3 text-body font-bold">عند الرد بغير الخيارات</h3>
                <label className="mb-1 block text-small font-bold" htmlFor="retry">رسالة إعادة الاختيار</label>
                <input id="retry" value={draft.retry} onChange={(e) => patch({ retry: e.target.value })} className={fieldClass} />
                <p className="mt-1.5 text-[12px] text-muted-light dark:text-muted-dark">تُرسل مع الخيارات مرة أخرى. وإذا تكرر الرد بغير الخيارات مرتين، تُحوَّل المحادثة للموظف المحدد للرقم في بطاقة الأرقام.</p>
              </Card>

              <Card className="p-5">
                <h3 className="mb-3 text-body font-bold">عند عدم رد العميل</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-small font-bold" htmlFor="timeout">إرسال تذكير بعد</label>
                    <select id="timeout" value={draft.timeout} onChange={(e) => patch({ timeout: Number(e.target.value) })} className={fieldClass}>
                      {REMINDER_CHOICES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-small font-bold" htmlFor="remind">نص التذكير</label>
                    <input id="remind" value={draft.remind} onChange={(e) => patch({ remind: e.target.value })} className={fieldClass} />
                  </div>
                </div>
                <p className="mt-1.5 text-[12px] text-muted-light dark:text-muted-dark">يُرسل التذكير مرة واحدة. وإذا لم يرد العميل بعده، يتوقف القالب وتبقى المحادثة متاحة للموظفين.</p>
              </Card>
            </div>
          )}
        </div>

        <div className="w-full flex-none xl:sticky xl:top-20 xl:w-[360px]">
          <ChatTemplatePreview template={shown} onPreview={preview} stale={stale} />
        </div>
      </div>

      <Modal open={addAt !== null} onClose={() => setAddAt(null)} title="إضافة خطوة" size="md">
        {([
          ['خطوات المحادثة', (Object.keys(STEP_TYPES) as StepType[]).filter((k) => !STORE_STEP_TYPES.includes(k))],
          ['خطوات المتجر', STORE_STEP_TYPES],
        ] as Array<[string, StepType[]]>).map(([group, types]) => (
          <div key={group} className="mb-3">
            <b className="mb-1.5 block text-[12px] text-muted-light dark:text-muted-dark">{group}</b>
            <div className="grid gap-2 sm:grid-cols-2">
              {types.map((k) => (
                <button key={k} type="button" onClick={() => addStep(addAt ?? 0, k)} className={cn('rounded-card border border-border-light p-3 text-start hover:bg-bg-light dark:border-border-dark dark:hover:bg-bg-dark', STORE_STEP_TYPES.includes(k) && 'border-orange-300/60 bg-orange-50/40 dark:bg-orange-500/5')}>
                  <b className="mb-0.5 block text-small">{STEP_TYPES[k].title}</b>
                  <small className="text-[11.5px] leading-relaxed text-muted-light dark:text-muted-dark">{STEP_TYPES[k].hint}</small>
                </button>
              ))}
            </div>
          </div>
        ))}
        <InfoTip>{'يمكنك استخدام {اسم العميل} داخل أي نص ليُستبدل باسم العميل.'}</InfoTip>
      </Modal>
    </div>
  );
}

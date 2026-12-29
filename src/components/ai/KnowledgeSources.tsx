import { useState } from 'react';
import { ArrowRight, Check, ChevronLeft, ClipboardList, Link2, Loader2, MessagesSquare, Plus, RefreshCw, X } from 'lucide-react';
import { Button, Drawer, Hint, useConfirm } from '@components/ui';
import { useAiKnowledgeStore, type KnowledgeSource } from '@/store/useAiKnowledgeStore';
import { useUIStore } from '@/store/useUIStore';
import { cn } from '@/utils/cn';
import type { Channel } from '@/types';

/** The guided questions. Each answer becomes one knowledge item. */
export const INTERVIEW: { id: string; q: string; placeholder: string }[] = [
  { id: 'about', q: 'ما نشاط شركتك وما الذي تقدّمه؟', placeholder: 'مثال: متجر إلكتروني لبيع العطور والبخور في عُمان.' },
  { id: 'products', q: 'ما المنتجات أو الخدمات الأساسية وأسعارها؟', placeholder: 'اكتب كل منتج أو خدمة وسعرها في سطر.' },
  { id: 'hours', q: 'ما مواعيد العمل؟ وأين تقع فروعكم؟', placeholder: 'مثال: من السبت إلى الخميس، 9 صباحًا حتى 10 مساءً. الفرع الرئيسي في الخوير.' },
  { id: 'delivery', q: 'هل تقدّمون التوصيل؟ ما المدة والتكلفة والمناطق؟', placeholder: 'مثال: داخل مسقط خلال يومين بتكلفة 2 ر.ع، ومجانًا فوق 20 ر.ع.' },
  { id: 'payment', q: 'ما طرق الدفع المتاحة؟', placeholder: 'مثال: بطاقة، تحويل بنكي، الدفع عند الاستلام.' },
  { id: 'returns', q: 'ما سياسة الاسترجاع والاستبدال؟', placeholder: 'مثال: الاسترجاع خلال 7 أيام بشرط أن يكون المنتج مغلقًا.' },
  { id: 'faq', q: 'ما الأسئلة التي يسألها عملاؤك كثيرًا؟ وما إجاباتها؟', placeholder: 'اكتب السؤال وإجابته.' },
  { id: 'tone', q: 'كيف تحب أن يرد المساعد على عملائك؟', placeholder: 'مثال: بأسلوب ودود ومختصر، ويخاطب العميل باسمه.' },
];

/** Demo: what analysing an account's past WhatsApp conversations finds. */
const HISTORY_FINDINGS: { q: string; a: string; count: number }[] = [
  { q: 'كم مدة التوصيل داخل مسقط؟', a: 'من يوم إلى يومين عمل، والتوصيل مجاني للطلبات فوق 20 ر.ع.', count: 23 },
  { q: 'هل يوجد دفع عند الاستلام؟', a: 'نعم، داخل مسقط فقط، برسوم 1 ر.ع.', count: 17 },
  { q: 'ما مواعيد العمل؟', a: 'من السبت إلى الخميس، من 9 صباحًا حتى 10 مساءً.', count: 14 },
  { q: 'هل يمكن استبدال المنتج؟', a: 'نعم، خلال 7 أيام من الاستلام إذا كان المنتج مغلقًا.', count: 9 },
  { q: 'هل لديكم فرع في صلالة؟', a: 'لا يوجد فرع في صلالة حاليًا، ونوصّل إليها خلال 3 أيام.', count: 6 },
];

const PERIODS: [number, string][] = [[1, 'آخر شهر'], [3, 'آخر 3 أشهر'], [6, 'آخر 6 أشهر']];

const SOURCE_META: Record<KnowledgeSource, { label: string; Icon: typeof Link2; tone: string }> = {
  history: { label: 'المحادثات السابقة', Icon: MessagesSquare, tone: 'bg-success/10 text-success' },
  interview: { label: 'الأسئلة الموجّهة', Icon: ClipboardList, tone: 'bg-primary/10 text-primary' },
  link: { label: 'الروابط', Icon: Link2, tone: 'bg-violet-500/10 text-violet-600' },
};

const hostOf = (url: string): string => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };
const isUrl = (v: string): boolean => { try { const u = new URL(v.trim()); return u.protocol === 'https:' || u.protocol === 'http:'; } catch { return false; } };
const fmt = (iso: string): string => new Date(iso).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });

/** Demo: what reading a page finds. */
function readPage(url: string): { q: string; a: string }[] {
  const host = hostOf(url);
  if (/instagram|facebook|tiktok|x\.com|twitter/.test(host)) {
    return [
      { q: `ما حساب الشركة على ${host}؟`, a: `حسابنا الرسمي: ${url}` },
      { q: 'ما العروض الحالية؟', a: 'خصم 15% على الطلب الأول باستخدام الكود WELCOME15.' },
    ];
  }
  return [
    { q: 'ما الذي تقدّمه الشركة؟', a: `ملخص من صفحة ${host}: منصة لإدارة محادثات العملاء من كل القنوات في مكان واحد.` },
    { q: 'كيف أتواصل مع الشركة؟', a: `عبر نموذج التواصل في ${host}، أو من خلال واتساب.` },
    { q: 'هل توجد فترة تجريبية؟', a: 'نعم، 14 يومًا مجانًا لكل الباقات.' },
  ];
}

type Draft = { q: string; a: string; count?: number; pick: boolean };

/** How an accepted question/answer is written into the company-knowledge text. */
export const toText = (items: { q: string; a: string }[]): string => items.map((i) => `سؤال: ${i.q}\nالجواب: ${i.a.trim()}`).join('\n\n');

interface Props {
  open: boolean;
  onClose: () => void;
  scope: string;
  account: Channel | null;
  /** The current company-knowledge text, so questions already in it are not offered again. */
  current: string;
  /** Adds accepted knowledge to the end of the company-knowledge text. */
  onAppend: (text: string) => void;
}

/**
 * «توليد بالذكاء الاصطناعي»: a side drawer with three sources — past WhatsApp chats (Coexistence with
 * imported history only), guided questions and links. Each makes a draft the user reviews;
 * what they accept is written into the company-knowledge text field.
 */
export function KnowledgeSourcesDrawer({ open, onClose, scope, account, current, onAppend }: Props): JSX.Element {
  const [view, setView] = useState<KnowledgeSource | null>(null);
  const links = useAiKnowledgeStore((s) => s.links.filter((l) => l.scope === scope));
  const showToast = useUIStore((s) => s.showToast);
  const close = (): void => { setView(null); onClose(); };
  const append = (items: { q: string; a: string }[]): void => {
    if (!items.length) return;
    onAppend(toText(items));
    showToast(`أُضيفت ${items.length} معلومة إلى معرفة الشركة`, 'success');
    close();
  };

  const coex = account?.type === 'whatsapp' ? account.coexistence : undefined;
  const historyBlock = !account
    ? 'اختر حساب واتساب من الأعلى ليتعلّم المساعد من محادثاته السابقة.'
    : account.type !== 'whatsapp' || !coex
      ? 'متاح فقط لأرقام واتساب المربوطة بطريقة Coexistence (التطبيق والـ API معًا).'
      : !coex.history
        ? 'لم تُستورد المحادثات السابقة عند ربط هذا الرقم، لذلك لا يمكن التعلّم منها.'
        : null;

  const cards: { key: KnowledgeSource; title: string; desc: string; block: string | null }[] = [
    { key: 'history', title: 'من محادثاتك السابقة', desc: 'يستخرج الأسئلة التي يكررها عملاؤك على واتساب وإجابات فريقك عليها.', block: historyBlock },
    { key: 'interview', title: 'أسئلة موجّهة', desc: `أجب عن ${INTERVIEW.length} أسئلة قصيرة عن شركتك.`, block: null },
    { key: 'link', title: 'روابط', desc: links.length ? `${links.length} رابط · أضف موقعك أو حساباتك على السوشيال ميديا.` : 'أضف رابط موقعك أو حساباتك على السوشيال ميديا.', block: null },
  ];
  const titles: Record<KnowledgeSource, string> = { history: 'من محادثاتك السابقة', interview: 'أسئلة موجّهة', link: 'روابط' };

  return (
    <Drawer
      open={open}
      onClose={close}
      width="w-[520px]"
      title={view ? titles[view] : 'توليد بالذكاء الاصطناعي'}
      description={view ? undefined : 'اختر مصدرًا يولّد منه المساعد المعرفة، وراجعها قبل إضافتها إلى معرفة الشركة.'}
    >
      {view && (
        <button type="button" onClick={() => setView(null)} className="inline-flex items-center gap-1 text-small font-semibold text-primary hover:underline mb-4">
          <ArrowRight className="h-4 w-4" /> كل المصادر
        </button>
      )}
      {!view && (
        <ul className="space-y-3">
          {cards.map(({ key, title, desc, block }) => {
            const { Icon, tone } = SOURCE_META[key];
            const row = (
              <button
                type="button"
                disabled={!!block}
                onClick={() => setView(key)}
                className={cn(
                  'w-full text-start rounded-xl border p-4 flex items-center gap-3 transition-colors',
                  block ? 'border-border-light dark:border-border-dark bg-bg-light/60 dark:bg-bg-dark/60 opacity-60 cursor-not-allowed' : 'border-border-light dark:border-border-dark hover:border-primary/50 hover:bg-primary/[0.03]'
                )}
              >
                <span className={cn('h-10 w-10 rounded-xl flex items-center justify-center flex-shrink-0', block ? 'bg-border-light/60 dark:bg-border-dark text-muted-light' : tone)}><Icon className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <b className="text-small block">{title}</b>
                  <span className="text-[12px] text-muted-light dark:text-muted-dark leading-relaxed block mt-0.5">{block ? 'غير متاح لهذا الحساب' : desc}</span>
                </span>
                {!block && <ChevronLeft className="h-4 w-4 text-muted-light flex-shrink-0" />}
              </button>
            );
            return <li key={key}>{block ? <Hint className="block" text={block}>{row}</Hint> : row}</li>;
          })}
        </ul>
      )}
      {view === 'history' && <HistoryView scope={scope} current={current} onAdd={append} />}
      {view === 'interview' && <InterviewView scope={scope} onAdd={append} />}
      {view === 'link' && <LinksView scope={scope} onAdd={append} />}
    </Drawer>
  );
}

/** A draft list the user ticks and edits. */
function DraftList({ drafts, setDrafts }: { drafts: Draft[]; setDrafts: (d: Draft[]) => void }): JSX.Element {
  const patch = (i: number, p: Partial<Draft>): void => setDrafts(drafts.map((d, j) => (j === i ? { ...d, ...p } : d)));
  return (
    <ul className="space-y-2">
      {drafts.map((d, i) => (
        <li key={i} className={cn('rounded-xl border p-3 flex gap-3', d.pick ? 'border-primary/40 bg-primary/[0.03]' : 'border-border-light dark:border-border-dark')}>
          <button type="button" role="checkbox" aria-checked={d.pick} aria-label={d.q} onClick={() => patch(i, { pick: !d.pick })} className={cn('h-5 w-5 mt-0.5 rounded border-2 flex items-center justify-center flex-shrink-0', d.pick ? 'bg-primary border-primary text-white' : 'border-border-light dark:border-border-dark')}>{d.pick && <Check className="h-3.5 w-3.5" />}</button>
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="text-small font-semibold flex items-center gap-2 flex-wrap">{d.q}{d.count ? <span className="text-[11px] font-normal text-muted-light dark:text-muted-dark">تكرر {d.count} مرة</span> : null}</p>
            <textarea value={d.a} onChange={(e) => patch(i, { a: e.target.value })} rows={2} aria-label={`إجابة: ${d.q}`} className="w-full p-2 rounded-lg border border-border-light dark:border-border-dark bg-transparent text-small focus:outline-none focus:border-primary resize-y" />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** The add bar under a review list. */
function AddBar({ drafts, onAdd, onCancel, cancelLabel = 'إلغاء' }: { drafts: Draft[]; onAdd: (i: { q: string; a: string }[]) => void; onCancel: () => void; cancelLabel?: string }): JSX.Element {
  const picked = drafts.filter((d) => d.pick && d.a.trim());
  return (
    <div className="sticky bottom-0 -mx-5 -mb-5 mt-4 px-5 py-3 border-t border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark flex items-center justify-end gap-2">
      <Button variant="ghost" onClick={onCancel}>{cancelLabel}</Button>
      <Button disabled={!picked.length} onClick={() => onAdd(picked)}>إضافة المحدد ({picked.length})</Button>
    </div>
  );
}

function HistoryView({ scope, current, onAdd }: { scope: string; current: string; onAdd: (i: { q: string; a: string }[]) => void }): JSX.Element {
  const [months, setMonths] = useState(3);
  const [phase, setPhase] = useState<'setup' | 'running' | 'review'>('setup');
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const run = (): void => {
    setPhase('running');
    window.setTimeout(() => {
      setDrafts(HISTORY_FINDINGS.filter((f) => !current.includes(f.q)).map((f) => ({ ...f, count: Math.max(1, Math.round((f.count * months) / 3)), pick: true })));
      useAiKnowledgeStore.getState().markAnalyzed(scope);
      setPhase('review');
    }, 1600);
  };
  if (phase === 'running') return <p className="flex items-center justify-center gap-2 py-16 text-small text-muted-light dark:text-muted-dark"><Loader2 className="h-5 w-5 animate-spin text-primary" /> جارٍ تحليل المحادثات...</p>;
  if (phase === 'review') {
    return drafts.length === 0
      ? <p className="text-small text-muted-light dark:text-muted-dark text-center py-10">لم نجد أسئلة جديدة في هذه الفترة. كل الأسئلة المتكررة موجودة في معرفة الشركة.</p>
      : (
        <div className="space-y-3">
          <p className="text-small text-muted-light dark:text-muted-dark">وجدنا {drafts.length} أسئلة متكررة. راجع الإجابات، وألغِ تحديد ما لا تريده.</p>
          <DraftList drafts={drafts} setDrafts={setDrafts} />
          <AddBar drafts={drafts} onAdd={onAdd} onCancel={() => setPhase('setup')} cancelLabel="رجوع" />
        </div>
      );
  }
  return (
    <div className="space-y-5">
      <p className="text-small text-muted-light dark:text-muted-dark leading-relaxed">نقرأ محادثات واتساب التي استُوردت عند ربط الرقم، ونستخرج الأسئلة التي يكررها عملاؤك وإجابات فريقك عليها. تُحذف أسماء العملاء وأرقامهم، ولا يُضاف شيء قبل مراجعتك.</p>
      <div>
        <span className="text-small font-semibold block mb-1.5">الفترة</span>
        <div className="flex gap-2 flex-wrap">
          {PERIODS.map(([m, l]) => <button key={m} type="button" onClick={() => setMonths(m)} className={cn('h-9 px-4 rounded-full border text-small font-semibold', months === m ? 'border-primary bg-primary/5 text-primary' : 'border-border-light dark:border-border-dark')}>{l}</button>)}
        </div>
      </div>
      <Button onClick={run}>تحليل المحادثات</Button>
    </div>
  );
}

function InterviewView({ scope, onAdd }: { scope: string; onAdd: (i: { q: string; a: string }[]) => void }): JSX.Element {
  const saved = useAiKnowledgeStore((s) => s.interview[scope]);
  const [answers, setAnswers] = useState<Record<string, string>>(saved ?? {});
  const [step, setStep] = useState(0);
  const cur = INTERVIEW[step];
  const last = step === INTERVIEW.length - 1;
  const answered = INTERVIEW.filter((q) => answers[q.id]?.trim());
  const finish = (): void => {
    useAiKnowledgeStore.setState((s) => ({ interview: { ...s.interview, [scope]: answers } }));
    onAdd(answered.map((q) => ({ q: q.q, a: answers[q.id] })));
  };
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1" aria-label={`السؤال ${step + 1} من ${INTERVIEW.length}`}>
        {INTERVIEW.map((q, i) => (
          <button key={q.id} type="button" onClick={() => setStep(i)} title={q.q} className={cn('h-1.5 flex-1 rounded-full', i === step ? 'bg-primary' : answers[q.id]?.trim() ? 'bg-success' : 'bg-border-light dark:bg-border-dark')} />
        ))}
      </div>
      <p className="text-[12px] text-muted-light dark:text-muted-dark">السؤال {step + 1} من {INTERVIEW.length} · يمكنك تخطّي أي سؤال</p>
      <label className="block">
        <span className="text-body font-bold block mb-2">{cur.q}</span>
        <textarea autoFocus value={answers[cur.id] ?? ''} onChange={(e) => setAnswers({ ...answers, [cur.id]: e.target.value })} placeholder={cur.placeholder} className="w-full min-h-[150px] p-3 rounded-xl border border-border-light dark:border-border-dark bg-bg-light dark:bg-bg-dark text-small focus:outline-none focus:border-primary resize-y leading-relaxed" />
      </label>
      <div className="flex items-center justify-end gap-2">
        {step > 0 && <Button variant="ghost" onClick={() => setStep(step - 1)}>السابق</Button>}
        {!last && <Button variant="secondary" onClick={() => setStep(step + 1)}>{answers[cur.id]?.trim() ? 'التالي' : 'تخطّي'}</Button>}
        <Button disabled={!answered.length} onClick={finish}>إضافة الإجابات ({answered.length})</Button>
      </div>
    </div>
  );
}

function LinksView({ scope, onAdd }: { scope: string; onAdd: (i: { q: string; a: string }[]) => void }): JSX.Element {
  const links = useAiKnowledgeStore((s) => s.links.filter((l) => l.scope === scope));
  const [url, setUrl] = useState('');
  const [err, setErr] = useState('');
  const [review, setReview] = useState<{ url: string; drafts: Draft[] } | null>(null);
  const { confirm } = useConfirm();
  const st = useAiKnowledgeStore.getState();

  const read = (u: string, id?: string): void => {
    const linkId = id ?? st.addLink(scope, u);
    if (id) st.setLink(id, { status: 'reading' });
    window.setTimeout(() => {
      if (/fail|localhost/.test(u)) { st.setLink(linkId, { status: 'failed' }); return; }
      st.setLink(linkId, { status: 'done', readAt: new Date().toISOString() });
      setReview({ url: u, drafts: readPage(u).map((d) => ({ ...d, pick: true })) });
    }, 1500);
  };
  const add = (): void => {
    const v = url.trim();
    if (!isUrl(v)) return setErr('اكتب رابطًا صحيحًا يبدأ بـ https://');
    if (links.some((l) => l.url === v)) return setErr('هذا الرابط مضاف بالفعل.');
    setErr(''); setUrl(''); read(v);
  };

  if (review) {
    return (
      <div className="space-y-3">
        <p className="text-small text-muted-light dark:text-muted-dark">هذا ما وجدناه في <b dir="ltr">{hostOf(review.url)}</b>. عدّل أو ألغِ تحديد ما لا تريده.</p>
        <DraftList drafts={review.drafts} setDrafts={(d) => setReview({ ...review, drafts: d })} />
        <AddBar drafts={review.drafts} onAdd={onAdd} onCancel={() => setReview(null)} cancelLabel="تجاهل" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-small text-muted-light dark:text-muted-dark leading-relaxed">أضف رابط موقعك أو صفحة منتجاتك أو حساباتك على السوشيال ميديا. نقرأ الصفحة ونعرض عليك ما وجدناه قبل إضافته.</p>
      <div>
        <div className="flex gap-2">
          <input dir="ltr" value={url} onChange={(e) => { setUrl(e.target.value); setErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} placeholder="https://example.com" aria-label="الرابط" className={cn('flex-1 min-w-0 h-10 px-3 rounded-lg border bg-transparent text-small focus:outline-none focus:border-primary', err ? 'border-danger' : 'border-border-light dark:border-border-dark')} />
          <Button onClick={add}><Plus className="h-4 w-4" /> قراءة</Button>
        </div>
        {err && <p className="text-[12px] text-danger mt-1.5">{err}</p>}
      </div>
      {links.length > 0 && (
        <ul className="divide-y divide-border-light dark:divide-border-dark rounded-xl border border-border-light dark:border-border-dark">
          {links.map((l) => (
            <li key={l.id} className="flex items-center gap-3 px-3 py-2.5">
              <Link2 className="h-4 w-4 text-muted-light flex-shrink-0" />
              <span className="min-w-0 flex-1">
                <a href={l.url} target="_blank" rel="noreferrer" dir="ltr" className="block truncate text-small font-semibold hover:text-primary text-start">{l.url}</a>
                <span className={cn('text-[11px]', l.status === 'failed' ? 'text-danger' : 'text-muted-light dark:text-muted-dark')}>
                  {l.status === 'reading' ? 'جارٍ القراءة...' : l.status === 'failed' ? 'تعذّرت قراءة الصفحة. تأكد أن الرابط عام ويفتح بدون تسجيل دخول.' : `تمت القراءة ${l.readAt ? fmt(l.readAt) : ''}`}
                </span>
              </span>
              {l.status === 'reading' ? <Loader2 className="h-4 w-4 animate-spin text-primary" /> : (
                <button type="button" onClick={() => read(l.url, l.id)} title="قراءة من جديد" aria-label="قراءة من جديد" className="h-8 w-8 rounded-full text-muted-light hover:text-primary hover:bg-primary/5 inline-flex items-center justify-center"><RefreshCw className="h-4 w-4" /></button>
              )}
              <button
                type="button"
                title="حذف الرابط"
                aria-label="حذف الرابط"
                onClick={async () => { if (await confirm({ title: 'حذف الرابط؟', message: 'يُحذف من القائمة فقط، وتبقى المعلومات التي أضفتها منه في معرفة الشركة.', confirmText: 'حذف', variant: 'danger' })) st.removeLink(l.id); }}
                className="h-8 w-8 rounded-full text-muted-light hover:text-danger hover:bg-danger/5 inline-flex items-center justify-center"
              ><X className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

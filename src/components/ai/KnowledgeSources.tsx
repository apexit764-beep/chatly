import { useMemo, useState } from 'react';
import { Check, ClipboardList, Link2, Loader2, MessagesSquare, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { Button, Hint, Modal, useConfirm } from '@components/ui';
import { useAiKnowledgeStore, type KnowledgeItem, type KnowledgeSource } from '@/store/useAiKnowledgeStore';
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

/**
 * «مصادر المعرفة»: three ways to feed the assistant besides writing by hand —
 * past WhatsApp conversations (Coexistence with history only), guided questions, and links.
 * Every source makes a draft the user reviews; accepted items join the knowledge list.
 */
export function KnowledgeSources({ scope, account }: { scope: string; account: Channel | null }): JSX.Element {
  const all = useAiKnowledgeStore((s) => s.items);
  const links = useAiKnowledgeStore((s) => s.links);
  const items = useMemo(() => all.filter((i) => i.scope === scope), [all, scope]);
  const myLinks = links.filter((l) => l.scope === scope);
  const [open, setOpen] = useState<KnowledgeSource | null>(null);
  const [filter, setFilter] = useState<KnowledgeSource | 'all'>('all');
  const [editing, setEditing] = useState<KnowledgeItem | null>(null);

  const coex = account?.type === 'whatsapp' ? account.coexistence : undefined;
  const historyBlock = !account
    ? 'اختر حساب واتساب من الأعلى ليتعلّم المساعد من محادثاته السابقة.'
    : account.type !== 'whatsapp' || !coex
      ? 'متاح فقط لأرقام واتساب المربوطة بطريقة Coexistence (التطبيق والـ API معًا).'
      : !coex.history
        ? 'لم تُستورد المحادثات السابقة عند ربط هذا الرقم، لذلك لا يمكن التعلّم منها.'
        : null;

  const count = (s: KnowledgeSource): number => items.filter((i) => i.source === s).length;
  const cards: { key: KnowledgeSource; title: string; desc: string; block: string | null; meta: string }[] = [
    { key: 'history', title: 'من محادثاتك السابقة', desc: 'يحلّل محادثات واتساب السابقة ويستخرج الأسئلة المتكررة وإجاباتكم عليها.', block: historyBlock, meta: count('history') ? `${count('history')} عنصر` : 'لم تُحلَّل بعد' },
    { key: 'interview', title: 'أسئلة موجّهة', desc: 'أجب عن أسئلة قصيرة عن شركتك، ويحوّل المساعد إجاباتك إلى معرفة.', block: null, meta: count('interview') ? `${count('interview')} إجابة` : `${INTERVIEW.length} أسئلة` },
    { key: 'link', title: 'روابط', desc: 'أضف رابط موقعك أو صفحاتك على السوشيال ميديا أو أي رابط آخر، ويقرؤه المساعد.', block: null, meta: myLinks.length ? `${myLinks.length} رابط` : 'لا توجد روابط' },
  ];

  const shown = filter === 'all' ? items : items.filter((i) => i.source === filter);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {cards.map(({ key, title, desc, block, meta }) => {
          const { Icon, tone } = SOURCE_META[key];
          const body = (
            <button
              type="button"
              disabled={!!block}
              onClick={() => setOpen(key)}
              className={cn(
                'w-full h-full text-start rounded-xl border p-4 flex flex-col gap-2 transition-colors',
                block ? 'border-border-light dark:border-border-dark bg-bg-light/60 dark:bg-bg-dark/60 opacity-60 cursor-not-allowed' : 'border-border-light dark:border-border-dark hover:border-primary/50 hover:bg-primary/[0.03]'
              )}
            >
              <span className="flex items-center gap-2">
                <span className={cn('h-8 w-8 rounded-lg flex items-center justify-center flex-shrink-0', block ? 'bg-border-light/60 dark:bg-border-dark text-muted-light' : tone)}><Icon className="h-4 w-4" /></span>
                <b className="text-small">{title}</b>
              </span>
              <span className="text-[12px] text-muted-light dark:text-muted-dark leading-relaxed flex-1">{desc}</span>
              <span className="flex items-center justify-between text-[12px]">
                <span className="text-muted-light dark:text-muted-dark">{block ? 'غير متاح' : meta}</span>
                {!block && <span className="font-semibold text-primary">{key === 'history' ? (count('history') ? 'تحليل من جديد' : 'تحليل') : key === 'interview' ? (count('interview') ? 'تعديل الإجابات' : 'ابدأ') : 'إدارة الروابط'}</span>}
              </span>
            </button>
          );
          return block ? <Hint key={key} className="block h-full" text={block}>{body}</Hint> : <div key={key}>{body}</div>;
        })}
      </div>

      <div className="rounded-xl border border-border-light dark:border-border-dark">
        <div className="flex items-center justify-between gap-3 flex-wrap px-4 py-3 border-b border-border-light dark:border-border-dark">
          <b className="text-small">قائمة المعرفة <span className="text-muted-light dark:text-muted-dark font-normal">({items.length})</span></b>
          <div role="group" aria-label="المصدر" className="flex items-center gap-1 flex-wrap">
            {(['all', 'history', 'interview', 'link'] as const).map((k) => (
              <button key={k} type="button" onClick={() => setFilter(k)} className={cn('h-7 px-2.5 rounded-full text-[12px] font-semibold', filter === k ? 'bg-primary text-white' : 'text-muted-light dark:text-muted-dark hover:bg-bg-light dark:hover:bg-bg-dark')}>
                {k === 'all' ? 'الكل' : SOURCE_META[k].label}
              </button>
            ))}
          </div>
        </div>
        {shown.length === 0 ? (
          <p className="text-small text-muted-light dark:text-muted-dark text-center py-8 px-4">لا توجد معرفة من {filter === 'all' ? 'المصادر' : `«${SOURCE_META[filter].label}»`} بعد. اختر مصدرًا من الأعلى للبدء.</p>
        ) : (
          <ul className="divide-y divide-border-light dark:divide-border-dark">
            {shown.map((i) => <ItemRow key={i.id} item={i} onEdit={() => setEditing(i)} />)}
          </ul>
        )}
      </div>

      {open === 'history' && <HistoryModal scope={scope} onClose={() => setOpen(null)} />}
      {open === 'interview' && <InterviewModal scope={scope} onClose={() => setOpen(null)} />}
      {open === 'link' && <LinksModal scope={scope} onClose={() => setOpen(null)} />}
      {editing && <EditModal item={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function SwitchBtn({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }): JSX.Element {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={cn('relative h-5 w-9 rounded-full transition-colors flex-shrink-0', on ? 'bg-primary' : 'bg-border-light dark:bg-border-dark')}>
      <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all', on ? 'start-0.5' : 'start-[18px]')} />
    </button>
  );
}

function ItemRow({ item, onEdit }: { item: KnowledgeItem; onEdit: () => void }): JSX.Element {
  const { updateItem, removeItem } = useAiKnowledgeStore.getState();
  const { confirm } = useConfirm();
  const { label, Icon, tone } = SOURCE_META[item.source];
  const sub = item.source === 'history' && item.count ? `تكرر ${item.count} مرة` : item.source === 'link' && item.url ? hostOf(item.url) : null;
  return (
    <li className={cn('flex items-start gap-3 px-4 py-3', !item.on && 'opacity-60')}>
      <Hint text={label}><span className={cn('h-7 w-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5', tone)}><Icon className="h-3.5 w-3.5" /></span></Hint>
      <div className="min-w-0 flex-1">
        <p className="text-small font-semibold">{item.q}</p>
        <p className="text-small text-muted-light dark:text-muted-dark mt-0.5 leading-relaxed whitespace-pre-line">{item.a}</p>
        {sub && <p className="text-[11px] text-muted-light dark:text-muted-dark mt-1">{sub}</p>}
      </div>
      <div className="flex items-center gap-1 flex-shrink-0">
        <SwitchBtn on={item.on} onChange={(v) => updateItem(item.id, { on: v })} label={item.on ? 'إيقاف استخدام هذه المعلومة' : 'تفعيل هذه المعلومة'} />
        <button type="button" onClick={onEdit} title="تعديل" aria-label="تعديل" className="h-8 w-8 rounded-full text-muted-light hover:text-primary hover:bg-primary/5 inline-flex items-center justify-center"><Pencil className="h-4 w-4" /></button>
        <button
          type="button"
          title="حذف"
          aria-label="حذف"
          onClick={async () => { if (await confirm({ title: 'حذف هذه المعلومة؟', message: 'لن يستخدمها المساعد بعد الآن.', confirmText: 'حذف', variant: 'danger' })) removeItem(item.id); }}
          className="h-8 w-8 rounded-full text-muted-light hover:text-danger hover:bg-danger/5 inline-flex items-center justify-center"
        ><Trash2 className="h-4 w-4" /></button>
      </div>
    </li>
  );
}

function EditModal({ item, onClose }: { item: KnowledgeItem; onClose: () => void }): JSX.Element {
  const [q, setQ] = useState(item.q);
  const [a, setA] = useState(item.a);
  const ok = q.trim() && a.trim();
  return (
    <Modal open onClose={onClose} title="تعديل المعلومة" size="md" footer={<><Button variant="ghost" onClick={onClose}>إلغاء</Button><Button disabled={!ok} onClick={() => { useAiKnowledgeStore.getState().updateItem(item.id, { q: q.trim(), a: a.trim() }); onClose(); }}>حفظ</Button></>}>
      <div className="space-y-3">
        <label className="block"><span className="text-small font-semibold block mb-1.5">السؤال</span><input value={q} onChange={(e) => setQ(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-border-light dark:border-border-dark bg-transparent text-small focus:outline-none focus:border-primary" /></label>
        <label className="block"><span className="text-small font-semibold block mb-1.5">الإجابة</span><textarea value={a} onChange={(e) => setA(e.target.value)} className="w-full min-h-[110px] p-3 rounded-lg border border-border-light dark:border-border-dark bg-transparent text-small focus:outline-none focus:border-primary resize-y" /></label>
        {!ok && <p className="text-[12px] text-danger">اكتب السؤال والإجابة.</p>}
      </div>
    </Modal>
  );
}

/** A draft list the user ticks, edits and adds. */
function DraftList({ drafts, setDrafts }: { drafts: { q: string; a: string; count?: number; pick: boolean }[]; setDrafts: (d: { q: string; a: string; count?: number; pick: boolean }[]) => void }): JSX.Element {
  const patch = (i: number, p: Partial<{ a: string; pick: boolean }>): void => setDrafts(drafts.map((d, j) => (j === i ? { ...d, ...p } : d)));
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

function HistoryModal({ scope, onClose }: { scope: string; onClose: () => void }): JSX.Element {
  const [months, setMonths] = useState(3);
  const [phase, setPhase] = useState<'setup' | 'running' | 'review'>('setup');
  const [drafts, setDrafts] = useState<{ q: string; a: string; count?: number; pick: boolean }[]>([]);
  const existing = useAiKnowledgeStore((s) => s.items.filter((i) => i.scope === scope && i.source === 'history').map((i) => i.q));
  const showToast = useUIStore((s) => s.showToast);
  const run = (): void => {
    setPhase('running');
    window.setTimeout(() => {
      setDrafts(HISTORY_FINDINGS.filter((f) => !existing.includes(f.q)).map((f) => ({ ...f, count: Math.max(1, Math.round((f.count * months) / 3)), pick: true })));
      useAiKnowledgeStore.getState().markAnalyzed(scope);
      setPhase('review');
    }, 1600);
  };
  const picked = drafts.filter((d) => d.pick && d.a.trim());
  const add = (): void => {
    useAiKnowledgeStore.getState().addItems(scope, picked.map((d) => ({ source: 'history', q: d.q, a: d.a.trim(), count: d.count })));
    showToast(`أُضيفت ${picked.length} معلومة إلى معرفة المساعد`, 'success');
    onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="التعلّم من محادثاتك السابقة"
      size="lg"
      footer={phase === 'review' ? <><Button variant="ghost" onClick={onClose}>إلغاء</Button><Button disabled={!picked.length} onClick={add}>إضافة المحدد ({picked.length})</Button></> : phase === 'setup' ? <><Button variant="ghost" onClick={onClose}>إلغاء</Button><Button onClick={run}>تحليل المحادثات</Button></> : undefined}
    >
      {phase === 'setup' && (
        <div className="space-y-4">
          <p className="text-small text-muted-light dark:text-muted-dark leading-relaxed">يقرأ المساعد محادثات واتساب التي استُوردت عند ربط الرقم، ويستخرج الأسئلة التي يكررها عملاؤك وإجابات فريقك عليها. تُحذف أسماء العملاء وأرقامهم قبل الحفظ، ولا يُضاف شيء قبل مراجعتك.</p>
          <div>
            <span className="text-small font-semibold block mb-1.5">الفترة</span>
            <div className="flex gap-2 flex-wrap">
              {PERIODS.map(([m, l]) => <button key={m} type="button" onClick={() => setMonths(m)} className={cn('h-9 px-4 rounded-full border text-small font-semibold', months === m ? 'border-primary bg-primary/5 text-primary' : 'border-border-light dark:border-border-dark')}>{l}</button>)}
            </div>
          </div>
        </div>
      )}
      {phase === 'running' && <p className="flex items-center justify-center gap-2 py-10 text-small text-muted-light dark:text-muted-dark"><Loader2 className="h-5 w-5 animate-spin text-primary" /> جارٍ تحليل المحادثات...</p>}
      {phase === 'review' && (
        drafts.length === 0
          ? <p className="text-small text-muted-light dark:text-muted-dark text-center py-8">لم نجد أسئلة جديدة في هذه الفترة. كل الأسئلة المتكررة مضافة بالفعل.</p>
          : <div className="space-y-3"><p className="text-small text-muted-light dark:text-muted-dark">وجدنا {drafts.length} أسئلة متكررة. راجع الإجابات، وألغِ تحديد ما لا تريده.</p><DraftList drafts={drafts} setDrafts={setDrafts} /></div>
      )}
    </Modal>
  );
}

function InterviewModal({ scope, onClose }: { scope: string; onClose: () => void }): JSX.Element {
  const saved = useAiKnowledgeStore((s) => s.interview[scope]);
  const [answers, setAnswers] = useState<Record<string, string>>(saved ?? {});
  const [step, setStep] = useState(0);
  const showToast = useUIStore((s) => s.showToast);
  const cur = INTERVIEW[step];
  const last = step === INTERVIEW.length - 1;
  const done = INTERVIEW.filter((q) => answers[q.id]?.trim()).length;
  const finish = (): void => {
    useAiKnowledgeStore.getState().saveInterview(scope, answers, INTERVIEW);
    showToast(`حُفظت ${done} إجابة في معرفة المساعد`, 'success');
    onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="أسئلة موجّهة"
      size="lg"
      footer={
        <>
          {step > 0 && <Button variant="ghost" onClick={() => setStep(step - 1)}>السابق</Button>}
          {!last && <Button variant="secondary" onClick={() => setStep(step + 1)}>{answers[cur.id]?.trim() ? 'التالي' : 'تخطّي'}</Button>}
          <Button disabled={!done} onClick={finish}>{last ? 'حفظ الإجابات' : `حفظ (${done})`}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-1" aria-label={`السؤال ${step + 1} من ${INTERVIEW.length}`}>
          {INTERVIEW.map((q, i) => (
            <button key={q.id} type="button" onClick={() => setStep(i)} title={q.q} className={cn('h-1.5 flex-1 rounded-full', i === step ? 'bg-primary' : answers[q.id]?.trim() ? 'bg-success' : 'bg-border-light dark:bg-border-dark')} />
          ))}
        </div>
        <p className="text-[12px] text-muted-light dark:text-muted-dark">السؤال {step + 1} من {INTERVIEW.length}</p>
        <label className="block">
          <span className="text-body font-bold block mb-2">{cur.q}</span>
          <textarea autoFocus value={answers[cur.id] ?? ''} onChange={(e) => setAnswers({ ...answers, [cur.id]: e.target.value })} placeholder={cur.placeholder} className="w-full min-h-[150px] p-3 rounded-xl border border-border-light dark:border-border-dark bg-bg-light dark:bg-bg-dark text-small focus:outline-none focus:border-primary resize-y leading-relaxed" />
        </label>
        <p className="text-[12px] text-muted-light dark:text-muted-dark">يمكنك تخطّي أي سؤال والعودة إليه لاحقًا.</p>
      </div>
    </Modal>
  );
}

function LinksModal({ scope, onClose }: { scope: string; onClose: () => void }): JSX.Element {
  const links = useAiKnowledgeStore((s) => s.links.filter((l) => l.scope === scope));
  const [url, setUrl] = useState('');
  const [err, setErr] = useState('');
  const [review, setReview] = useState<{ url: string; drafts: { q: string; a: string; pick: boolean }[] } | null>(null);
  const showToast = useUIStore((s) => s.showToast);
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
  const picked = review?.drafts.filter((d) => d.pick && d.a.trim()) ?? [];

  if (review) {
    return (
      <Modal open onClose={() => setReview(null)} title={`ما وجدناه في ${hostOf(review.url)}`} size="lg" footer={<><Button variant="ghost" onClick={() => setReview(null)}>تجاهل</Button><Button disabled={!picked.length} onClick={() => { st.addItems(scope, picked.map((d) => ({ source: 'link', q: d.q, a: d.a.trim(), url: review.url }))); showToast(`أُضيفت ${picked.length} معلومة إلى معرفة المساعد`, 'success'); setReview(null); }}>إضافة المحدد ({picked.length})</Button></>}>
        <div className="space-y-3">
          <p className="text-small text-muted-light dark:text-muted-dark">راجع ما استخرجه المساعد من الصفحة، وعدّل أو ألغِ تحديد ما لا تريده.</p>
          <DraftList drafts={review.drafts} setDrafts={(d) => setReview({ ...review, drafts: d as { q: string; a: string; pick: boolean }[] })} />
        </div>
      </Modal>
    );
  }

  return (
    <Modal open onClose={onClose} title="روابط" size="lg" footer={<Button variant="ghost" onClick={onClose}>إغلاق</Button>}>
      <div className="space-y-4">
        <p className="text-small text-muted-light dark:text-muted-dark leading-relaxed">أضف رابط موقعك أو صفحة منتجاتك أو حساباتك على السوشيال ميديا. يقرأ المساعد الصفحة ويعرض عليك ما وجده قبل إضافته.</p>
        <div>
          <div className="flex gap-2">
            <input dir="ltr" value={url} onChange={(e) => { setUrl(e.target.value); setErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} placeholder="https://example.com" aria-label="الرابط" className={cn('flex-1 h-10 px-3 rounded-lg border bg-transparent text-small focus:outline-none focus:border-primary', err ? 'border-danger' : 'border-border-light dark:border-border-dark')} />
            <Button onClick={add}><Plus className="h-4 w-4" /> إضافة</Button>
          </div>
          {err && <p className="text-[12px] text-danger mt-1.5">{err}</p>}
        </div>
        {links.length === 0 ? (
          <p className="text-small text-muted-light dark:text-muted-dark text-center py-6">لا توجد روابط بعد.</p>
        ) : (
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
                  onClick={async () => { if (await confirm({ title: 'حذف الرابط؟', message: 'تُحذف معه المعلومات التي أُضيفت منه.', confirmText: 'حذف', variant: 'danger' })) st.removeLink(l.id); }}
                  className="h-8 w-8 rounded-full text-muted-light hover:text-danger hover:bg-danger/5 inline-flex items-center justify-center"
                ><X className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

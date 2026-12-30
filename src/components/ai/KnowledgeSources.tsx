import { useEffect, useState } from 'react';
import { AlertTriangle, Check, ClipboardList, Link2, ListChecks, Loader2, Lock, MessagesSquare, Plus, RefreshCw, Sparkles, X } from 'lucide-react';
import { Button, Drawer, Hint, Modal, useConfirm } from '@components/ui';
import { useAiKnowledgeStore } from '@/store/useAiKnowledgeStore';
import { useUIStore } from '@/store/useUIStore';
import { cn } from '@/utils/cn';
import type { Channel } from '@/types';

/** The guided questions. Each answer becomes one knowledge item. */
export const INTERVIEW: { id: string; q: string; placeholder: string }[] = [
  { id: 'about', q: 'ما نشاط شركتك؟ ومن عملاؤك؟', placeholder: 'مثال: عيادة أسنان في مسقط لكل أفراد العائلة، أو مكتب عقارات للبيع والإيجار، أو متجر إلكتروني للعطور.' },
  { id: 'products', q: 'ما المنتجات أو الخدمات التي تقدّمها؟ وما أسعارها؟', placeholder: 'اكتب كل منتج أو خدمة وسعرها في سطر، أو اكتب «السعر حسب الطلب».' },
  { id: 'order', q: 'كيف يطلب العميل أو يحجز؟', placeholder: 'مثال: يحجز موعدًا عبر واتساب، أو يطلب من الموقع، أو يزور الفرع مباشرة.' },
  { id: 'timing', q: 'كم يستغرق تقديم الخدمة أو التوصيل؟', placeholder: 'مثال: أقرب موعد خلال 24 ساعة، أو التوصيل خلال يومين، أو التسليم خلال أسبوع.' },
  { id: 'hours', q: 'ما مواعيد العمل؟ وما العنوان أو المناطق التي تخدمها؟', placeholder: 'مثال: من الأحد إلى الخميس، 9 صباحًا حتى 6 مساءً. الفرع في الخوير، ونخدم كل محافظة مسقط.' },
  { id: 'payment', q: 'ما طرق الدفع المتاحة؟', placeholder: 'مثال: بطاقة، تحويل بنكي، نقدًا عند الاستلام، أو دفعة مقدّمة والباقي عند التسليم.' },
  { id: 'returns', q: 'ما سياسة الإلغاء أو الاسترجاع أو الضمان؟', placeholder: 'مثال: الإلغاء مجاني قبل الموعد بـ 24 ساعة، أو الاسترجاع خلال 7 أيام، أو ضمان سنة.' },
  { id: 'faq', q: 'ما الأسئلة التي يسألها عملاؤك كثيرًا؟ وما إجاباتها؟', placeholder: 'اكتب كل سؤال وإجابته في سطر.' },
];

/** Demo: what analysing an account's past WhatsApp conversations finds. */
const HISTORY_FINDINGS: { q: string; a: string; count: number }[] = [
  { q: 'كم مدة التوصيل داخل مسقط؟', a: 'من يوم إلى يومين عمل، والتوصيل مجاني للطلبات فوق 20 ر.ع.', count: 23 },
  { q: 'هل يوجد دفع عند الاستلام؟', a: 'نعم، داخل مسقط فقط، برسوم 1 ر.ع.', count: 17 },
  { q: 'ما مواعيد العمل؟', a: 'من السبت إلى الخميس، من 9 صباحًا حتى 10 مساءً.', count: 14 },
  { q: 'هل يمكن استبدال المنتج؟', a: 'نعم، خلال 7 أيام من الاستلام إذا كان المنتج مغلقًا.', count: 9 },
  { q: 'هل لديكم فرع في صلالة؟', a: 'لا يوجد فرع في صلالة حاليًا، ونوصّل إليها خلال 3 أيام.', count: 6 },
];

type Src = 'history' | 'interview' | 'link';

/** Demo: conversations per month on each account. The backend counts the real ones for the chosen period. */
const DEMO_MONTHLY: Record<string, number> = { ch1: 140, ch2: 60, ch3: 5, ch4: 25, ch5: 0, ch6: 45, ch7: 90, ch8: 0 };
/** Demo: WhatsApp history imported through Coexistence when the number was linked. */
const DEMO_IMPORTED: Record<string, number> = { ch1: 820 };
const conversationsIn = (accountId: string | null, months: number): number => {
  const ids = accountId ? [accountId] : Object.keys(DEMO_MONTHLY);
  return ids.reduce((n, id) => n + (DEMO_MONTHLY[id] ?? 0) * months + (DEMO_IMPORTED[id] ?? 0), 0);
};
const LOW_VOLUME = 20;

const PERIODS: [number, string][] = [[1, 'آخر شهر'], [3, 'آخر 3 أشهر'], [6, 'آخر 6 أشهر']];

const SOURCE_META: Record<Src, { label: string; Icon: typeof Link2; tone: string }> = {
  history: { label: 'المحادثات', Icon: MessagesSquare, tone: 'bg-success/10 text-success' },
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

type Draft = { id: string; src: Src; q: string; a: string; count?: number; pick: boolean; link?: string };

/** «معلومة واحدة / معلومتان / 3 معلومات / 11 معلومة». */
const infoCount = (n: number): string => (n === 1 ? 'معلومة واحدة' : n === 2 ? 'معلومتان' : n <= 10 ? `${n} معلومات` : `${n} معلومة`);

/** How an accepted question/answer is written into the company-knowledge text. */
export const toText = (items: { q: string; a: string }[]): string => items.map((i) => `سؤال: ${i.q}\nالجواب: ${i.a.trim()}`).join('\n\n');

const did = (): string => Math.random().toString(36).slice(2, 9);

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

const STEPS: { key: Src | 'review'; label: string; Icon: typeof Link2 }[] = [
  { key: 'history', label: 'المحادثات', Icon: MessagesSquare },
  { key: 'interview', label: 'أسئلة موجّهة', Icon: ClipboardList },
  { key: 'link', label: 'روابط', Icon: Link2 },
  { key: 'review', label: 'المراجعة', Icon: ListChecks },
];

/**
 * «توليد بالذكاء الاصطناعي»: a four-step flow in a side drawer — past WhatsApp chats (Coexistence
 * with imported history only), guided questions, links, then one review of everything found.
 * Any step can be skipped. What the user accepts is written at the end of the company-knowledge text.
 */
export function KnowledgeSourcesDrawer(props: Props): JSX.Element {
  // A fresh flow every time the drawer opens.
  return <Drawer open={props.open} onClose={props.onClose} width="w-[560px]" title="توليد بالذكاء الاصطناعي" description="مرّ على المصادر واحدًا تلو الآخر، أو تخطَّ ما لا تحتاجه، ثم راجع كل شيء قبل إضافته.">{props.open ? <Flow {...props} /> : null}</Drawer>;
}

function Flow({ onClose, scope, account, current, onAppend }: Props): JSX.Element {
  const [step, setStep] = useState(0);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const showToast = useUIStore((s) => s.showToast);
  const known = (q: string): boolean => current.includes(q) || drafts.some((d) => d.q === q);
  const put = (src: Src, items: Omit<Draft, 'id' | 'src' | 'pick'>[]): void =>
    setDrafts((ds) => [...ds.filter((d) => d.src !== src || src === 'link'), ...items.filter((i) => !current.includes(i.q)).map((i) => ({ ...i, id: did(), src, pick: true }))]);
  const patch = (id: string, p: Partial<Draft>): void => setDrafts((ds) => ds.map((d) => (d.id === id ? { ...d, ...p } : d)));
  const picked = drafts.filter((d) => d.pick && d.a.trim());
  const countOf = (src: Src): number => drafts.filter((d) => d.src === src).length;
  // «التالي» as soon as one guided question has an answer, even one already in the text.
  const savedAnswers = useAiKnowledgeStore((s) => s.interview[scope]);
  const answeredCount = INTERVIEW.filter((q) => savedAnswers?.[q.id]?.trim()).length;

  const [months, setMonths] = useState(3);
  const [hist, setHist] = useState<'setup' | 'running' | 'done'>('setup');
  const accId = account?.id ?? null;
  const imported = account?.type === 'whatsapp' && account.coexistence?.history ? DEMO_IMPORTED[account.id] ?? 0 : 0;
  const volume = conversationsIn(accId, months) - (accId && !imported ? DEMO_IMPORTED[accId] ?? 0 : 0);
  const noChats = conversationsIn(accId, 6) - (accId && !imported ? DEMO_IMPORTED[accId] ?? 0 : 0) === 0;
  const analyse = (): void => {
    setHist('running');
    window.setTimeout(() => {
      const few = volume < LOW_VOLUME;
      const found = (few ? HISTORY_FINDINGS.slice(0, 2) : HISTORY_FINDINGS)
        .map((f) => ({ q: f.q, a: f.a, count: Math.max(2, Math.round(f.count * Math.min(1, volume / 400) * (months / 3) + (few ? 0 : f.count / 2))) }));
      put('history', found);
      useAiKnowledgeStore.getState().markAnalyzed(scope);
      setHist('done');
    }, 1600);
  };

  const cur = STEPS[step].key;
  const finish = (): void => {
    onAppend(toText(picked));
    showToast(`أُضيفت ${picked.length} معلومة إلى معرفة الشركة`, 'success');
    onClose();
  };

  return (
    <div className="flex flex-col min-h-full">
      <ol className="flex items-center mb-5" aria-label="خطوات التوليد">
        {STEPS.map(({ key, label, Icon }, i) => {
          const done = i < step;
          const active = i === step;
          const n = key === 'review' ? 0 : countOf(key);
          const locked = key === 'history' && noChats;
          return (
            <li key={key} className="flex items-center flex-1 last:flex-none">
              <button type="button" onClick={() => setStep(i)} aria-current={active ? 'step' : undefined} className="flex flex-col items-center gap-1 min-w-[64px]">
                <span className={cn('h-9 w-9 rounded-full flex items-center justify-center border-2', locked ? (active ? 'border-muted-light bg-bg-light dark:bg-bg-dark text-muted-light' : 'border-border-light dark:border-border-dark bg-bg-light dark:bg-bg-dark text-muted-light') : active ? 'border-primary bg-primary text-white' : done ? 'border-primary bg-primary/10 text-primary' : 'border-border-light dark:border-border-dark text-muted-light')}>
                  {locked ? <Lock className="h-4 w-4" /> : done && n > 0 ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                </span>
                <span className={cn('text-[11px] font-semibold whitespace-nowrap', active && !locked ? 'text-primary' : 'text-muted-light dark:text-muted-dark')}>{label}{n > 0 && key !== 'review' ? ` (${n})` : ''}</span>
              </button>
              {i < STEPS.length - 1 && <span className={cn('h-0.5 flex-1 mx-1 -mt-5 rounded-full', i < step ? 'bg-primary' : 'bg-border-light dark:bg-border-dark')} />}
            </li>
          );
        })}
      </ol>

      <div className="flex-1">
        {cur === 'history' && (noChats
          ? (
            <div className="rounded-xl border border-border-light dark:border-border-dark bg-bg-light dark:bg-bg-dark p-4 flex gap-3">
              <MessagesSquare className="h-5 w-5 text-muted-light flex-shrink-0 mt-0.5" />
              <p className="text-small text-muted-light dark:text-muted-dark leading-relaxed">
                <b className="text-current block mb-0.5">{accId ? 'لا توجد محادثات على هذا الحساب بعد' : 'لا توجد محادثات على حساباتك بعد'}</b>
                بعد أن يبدأ عملاؤك بمراسلتك، ارجع إلى هذه الخطوة ليتعلّم المساعد منها. يمكنك الآن تخطّيها والإكمال بالمصادر الأخرى.
              </p>
            </div>
          )
          : <HistoryStep phase={hist} account={account} months={months} setMonths={(m) => { setMonths(m); if (hist === 'done') setHist('setup'); }} volumeOf={(m) => conversationsIn(accId, m) - (accId && !imported ? DEMO_IMPORTED[accId] ?? 0 : 0)} imported={imported} drafts={drafts.filter((d) => d.src === 'history')} patch={patch} onRerun={analyse} />)}
        {cur === 'interview' && <InterviewStep scope={scope} onChange={(items) => put('interview', items)} />}
        {cur === 'link' && <LinksStep scope={scope} known={known} drafts={drafts.filter((d) => d.src === 'link')} onFound={(f, link) => setDrafts((ds) => [...ds, ...f.filter((i) => !known(i.q)).map((i) => ({ ...i, id: did(), src: 'link' as const, pick: true, link }))])} onRemove={(id) => setDrafts((ds) => ds.filter((d) => d.id !== id))} />}
        {cur === 'review' && (drafts.length === 0
          ? <p className="text-small text-muted-light dark:text-muted-dark text-center py-12">لم تولّد أي معرفة بعد. ارجع إلى أحد المصادر، أو أغلق النافذة.</p>
          : (
            <div className="space-y-5">
              <p className="text-small text-muted-light dark:text-muted-dark">راجع كل ما جمعناه قبل إضافته في آخر «معرفة الشركة». يمكنك إلغاء تحديد ما وجدناه في المحادثات، أو إزالة أي معلومة.</p>
              {(['history', 'interview', 'link'] as const).filter((s2) => countOf(s2)).map((s2) => (
                <section key={s2} className="space-y-2">
                  <h4 className="text-[12px] font-bold text-muted-light dark:text-muted-dark flex items-center gap-1.5">{(() => { const I = SOURCE_META[s2].Icon; return <I className="h-3.5 w-3.5" />; })()}{SOURCE_META[s2].label}</h4>
                  {s2 === 'history'
                    ? <DraftList drafts={drafts.filter((d) => d.src === s2)} patch={patch} />
                    : <ApprovedList drafts={drafts.filter((d) => d.src === s2)} onRemove={(id) => setDrafts((ds) => ds.filter((d) => d.id !== id))} />}
                </section>
              ))}
            </div>
          ))}
      </div>

      <div className="sticky -bottom-5 z-10 -mx-5 -mb-5 mt-5 px-5 py-3 border-t border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark flex items-center gap-2">
        {step > 0 && <Button variant="ghost" onClick={() => setStep(step - 1)}>السابق</Button>}
        <span className="flex-1" />
        {cur !== 'review' ? (
          <>
            {cur === 'history' && !noChats && hist !== 'done' ? (
              <>
                <Button variant="ghost" disabled={hist === 'running'} onClick={() => setStep(step + 1)}>تخطّي</Button>
                <Button disabled={hist === 'running'} onClick={analyse}>{hist === 'running' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} تحليل المحادثات</Button>
              </>
            ) : <Button onClick={() => setStep(step + 1)}>{(cur === 'interview' ? answeredCount : countOf(cur)) ? 'التالي' : 'تخطّي'}</Button>}
          </>
        ) : (
          <Button disabled={!picked.length} onClick={finish}>إضافة إلى معرفة الشركة ({picked.length})</Button>
        )}
      </div>
    </div>
  );
}

/** Knowledge already approved: shown as is, with a remove button. */
function ApprovedList({ drafts, onRemove }: { drafts: Draft[]; onRemove: (id: string) => void }): JSX.Element {
  return (
    <ul className="rounded-xl border border-border-light dark:border-border-dark divide-y divide-border-light dark:divide-border-dark">
      {drafts.map((d) => (
        <li key={d.id} className="flex items-start gap-2 px-3 py-2.5">
          <Check className="h-4 w-4 text-success flex-shrink-0 mt-0.5" />
          <span className="min-w-0 flex-1">
            <b className="text-small block">{d.q}</b>
            <span className="text-[12px] text-muted-light dark:text-muted-dark whitespace-pre-line">{d.a}</span>
          </span>
          <button type="button" onClick={() => onRemove(d.id)} title="إزالة" aria-label={`إزالة: ${d.q}`} className="h-7 w-7 rounded-full text-muted-light hover:text-danger hover:bg-danger/5 inline-flex items-center justify-center flex-shrink-0"><X className="h-3.5 w-3.5" /></button>
        </li>
      ))}
    </ul>
  );
}

/** Drafts the user ticks and edits. */
function DraftList({ drafts, patch }: { drafts: Draft[]; patch: (id: string, p: Partial<Draft>) => void }): JSX.Element {
  return (
    <ul className="space-y-2">
      {drafts.map((d) => (
        <li key={d.id} className={cn('rounded-xl border p-3 flex gap-3', d.pick ? 'border-primary/40 bg-primary/[0.03]' : 'border-border-light dark:border-border-dark')}>
          <button type="button" role="checkbox" aria-checked={d.pick} aria-label={d.q} onClick={() => patch(d.id, { pick: !d.pick })} className={cn('h-5 w-5 mt-0.5 rounded border-2 flex items-center justify-center flex-shrink-0', d.pick ? 'bg-primary border-primary text-white' : 'border-border-light dark:border-border-dark')}>{d.pick && <Check className="h-3.5 w-3.5" />}</button>
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="text-small font-semibold flex items-center gap-2 flex-wrap">{d.q}{d.count ? <span className="text-[11px] font-normal text-muted-light dark:text-muted-dark">تكرر {d.count} مرة</span> : null}</p>
            <textarea value={d.a} onChange={(e) => patch(d.id, { a: e.target.value })} rows={2} aria-label={`إجابة: ${d.q}`} className="w-full p-2 rounded-lg border border-border-light dark:border-border-dark bg-transparent text-small focus:outline-none focus:border-primary resize-y" />
          </div>
        </li>
      ))}
    </ul>
  );
}

function HistoryStep({ phase, account, months, setMonths, volumeOf, imported, drafts, patch, onRerun }: { phase: 'setup' | 'running' | 'done'; account: Channel | null; months: number; setMonths: (m: number) => void; volumeOf: (m: number) => number; imported: number; drafts: Draft[]; patch: (id: string, p: Partial<Draft>) => void; onRerun: () => void }): JSX.Element {
  const n = (v: number): string => v.toLocaleString('en-US');
  const volume = volumeOf(months);
  if (phase === 'running') return <p className="flex items-center justify-center gap-2 py-16 text-small text-muted-light dark:text-muted-dark"><Loader2 className="h-5 w-5 animate-spin text-primary" /> جارٍ تحليل {n(volume)} محادثة...</p>;
  if (phase === 'done') {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-small text-muted-light dark:text-muted-dark">{drafts.length ? `وجدنا ${drafts.length} أسئلة متكررة في ${n(volume)} محادثة:` : 'لم نجد أسئلة جديدة. كل الأسئلة المتكررة موجودة في معرفة الشركة.'}</p>
          <button type="button" onClick={onRerun} className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary hover:underline flex-shrink-0"><RefreshCw className="h-3.5 w-3.5" /> تحليل من جديد</button>
        </div>
        {drafts.length > 0 && <DraftList drafts={drafts} patch={patch} />}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <p className="text-small text-muted-light dark:text-muted-dark leading-relaxed">
        نقرأ {account ? 'محادثات هذا الحساب' : 'محادثات كل حساباتك'}، ونستخرج الأسئلة التي يكررها عملاؤك وإجابات فريقك عليها. تُحذف أسماء العملاء وأرقامهم.
      </p>
      <div>
        <span className="text-small font-semibold block mb-2">الفترة</span>
        <div role="radiogroup" aria-label="الفترة" className="grid grid-cols-3 gap-2">
          {PERIODS.map(([m, l]) => (
            <button key={m} type="button" role="radio" aria-checked={months === m} onClick={() => setMonths(m)} className={cn('rounded-xl border-2 px-3 py-2.5 text-start transition-colors', months === m ? 'border-primary bg-primary/5' : 'border-border-light dark:border-border-dark hover:border-primary/40')}>
              <b className={cn('text-small block', months === m && 'text-primary')}>{l}</b>
              <span className="text-[11px] text-muted-light dark:text-muted-dark">{n(volumeOf(m))} محادثة</span>
            </button>
          ))}
        </div>
      </div>
      {imported > 0 && <p className="text-[12px] text-muted-light dark:text-muted-dark flex items-start gap-1.5"><MessagesSquare className="h-3.5 w-3.5 mt-0.5 flex-shrink-0 text-success" /> يشمل العدد {n(imported)} محادثة واتساب سابقة استُوردت عند ربط الرقم.</p>}
      {volume < LOW_VOLUME && <p className="text-[12px] text-warning flex items-start gap-1.5"><AlertTriangle className="h-3.5 w-3.5 mt-0.5 flex-shrink-0" /> عدد المحادثات قليل، لذلك قد تكون النتائج قليلة. جرّب فترة أطول.</p>}
    </div>
  );
}

function InterviewStep({ scope, onChange }: { scope: string; onChange: (items: { q: string; a: string }[]) => void }): JSX.Element {
  const saved = useAiKnowledgeStore((s) => s.interview[scope]);
  const [answers, setAnswers] = useState<Record<string, string>>(saved ?? {});
  const set = (id: string, v: string): void => {
    const next = { ...answers, [id]: v };
    setAnswers(next);
    useAiKnowledgeStore.setState((s) => ({ interview: { ...s.interview, [scope]: next } }));
    onChange(INTERVIEW.filter((q) => next[q.id]?.trim()).map((q) => ({ q: q.q, a: next[q.id] })));
  };
  const answered = INTERVIEW.filter((q) => answers[q.id]?.trim()).length;
  // Answers saved from an earlier visit count as drafts straight away.
  useEffect(() => {
    if (answered) onChange(INTERVIEW.filter((q) => answers[q.id]?.trim()).map((q) => ({ q: q.q, a: answers[q.id] })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="space-y-4">
      <p className="text-small text-muted-light dark:text-muted-dark">أجب عمّا تريد. ما تجيب عنه يُعتمد، والأسئلة الفارغة تُتخطّى ولا تُضاف. ({answered} من {INTERVIEW.length})</p>
      {INTERVIEW.map((q, i) => (
        <label key={q.id} className="block">
          <span className="text-small font-bold block mb-1.5">{i + 1}. {q.q}</span>
          <textarea value={answers[q.id] ?? ''} onChange={(e) => set(q.id, e.target.value)} placeholder={q.placeholder} rows={2} className="w-full p-2.5 rounded-xl border border-border-light dark:border-border-dark bg-bg-light dark:bg-bg-dark text-small focus:outline-none focus:border-primary resize-y leading-relaxed" />
        </label>
      ))}
    </div>
  );
}

function LinksStep({ scope, known, drafts, onFound, onRemove }: { scope: string; known: (q: string) => boolean; drafts: Draft[]; onFound: (f: { q: string; a: string }[], link: string) => void; onRemove: (id: string) => void }): JSX.Element {
  const links = useAiKnowledgeStore((s) => s.links.filter((l) => l.scope === scope));
  const [url, setUrl] = useState('');
  const [err, setErr] = useState('');
  const { confirm } = useConfirm();
  const st = useAiKnowledgeStore.getState();
  // After a page is read, what we found waits in a popup for the user to approve.
  const [review, setReview] = useState<{ url: string; drafts: Draft[] } | null>(null);
  const approve = (): void => {
    if (!review) return;
    onFound(review.drafts.filter((d) => d.pick && d.a.trim()).map(({ q, a }) => ({ q, a })), review.url);
    setReview(null);
  };
  const reviewPatch = (id: string, p: Partial<Draft>): void => setReview((r) => (r ? { ...r, drafts: r.drafts.map((d) => (d.id === id ? { ...d, ...p } : d)) } : r));
  const approvable = review?.drafts.filter((d) => d.pick && d.a.trim()).length ?? 0;

  const read = (u: string, id?: string): void => {
    const linkId = id ?? st.addLink(scope, u);
    if (id) st.setLink(id, { status: 'reading' });
    window.setTimeout(() => {
      if (/fail|localhost/.test(u)) { st.setLink(linkId, { status: 'failed' }); return; }
      st.setLink(linkId, { status: 'done', readAt: new Date().toISOString() });
      const found = readPage(u).filter((f) => !known(f.q) && !drafts.some((d) => d.q === f.q));
      setReview({ url: u, drafts: found.map((f) => ({ ...f, id: did(), src: 'link' as const, pick: true })) });
    }, 1500);
  };
  const add = (): void => {
    const v = url.trim();
    if (!isUrl(v)) return setErr('اكتب رابطًا صحيحًا يبدأ بـ https://');
    if (links.some((l) => l.url === v)) return setErr('هذا الرابط مضاف بالفعل. اقرأه من جديد من القائمة.');
    setErr(''); setUrl(''); read(v);
  };

  return (
    <div className="space-y-4">
      <p className="text-small text-muted-light dark:text-muted-dark leading-relaxed">أضف رابط موقعك أو صفحة منتجاتك أو حساباتك على السوشيال ميديا، ونقرأ الصفحة.</p>
      <div>
        <div className="flex gap-2">
          <input dir="ltr" value={url} onChange={(e) => { setUrl(e.target.value); setErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} placeholder="https://example.com" aria-label="الرابط" className={cn('flex-1 min-w-0 h-10 px-3 rounded-lg border bg-transparent text-small focus:outline-none focus:border-primary', err ? 'border-danger' : 'border-border-light dark:border-border-dark')} />
          <Button onClick={add}><Plus className="h-4 w-4" /> قراءة</Button>
        </div>
        {err && <p className="text-[12px] text-danger mt-1.5">{err}</p>}
      </div>
      {links.length > 0 && (
        <ul className="space-y-2">
          {links.map((l) => {
            const mine = drafts.filter((d) => d.link === l.url);
            return (
              <li key={l.id} className="rounded-xl border border-border-light dark:border-border-dark overflow-hidden">
                <div className="flex items-center gap-3 px-3 py-2.5">
                  <Link2 className="h-4 w-4 text-muted-light flex-shrink-0" />
                  <span className="min-w-0 flex-1">
                    <a href={l.url} target="_blank" rel="noreferrer" dir="ltr" className="block truncate text-small font-semibold hover:text-primary text-start">{l.url}</a>
                    <span className={cn('text-[11px] flex items-center gap-1.5 flex-wrap', l.status === 'failed' ? 'text-danger' : 'text-muted-light dark:text-muted-dark')}>
                      {l.status === 'reading' ? 'جارٍ القراءة...' : l.status === 'failed' ? 'تعذّرت قراءة الصفحة. تأكد أن الرابط عام ويفتح بدون تسجيل دخول.' : <>تمت القراءة {l.readAt ? fmt(l.readAt) : ''}{mine.length > 0 && <><span aria-hidden>·</span><span className="text-success font-semibold">اعتمدت {infoCount(mine.length)}</span></>}</>}
                    </span>
                  </span>
                  {l.status === 'reading' ? <Loader2 className="h-4 w-4 animate-spin text-primary" /> : (
                    <button type="button" onClick={() => read(l.url, l.id)} title="قراءة من جديد" aria-label="قراءة من جديد" className="h-8 w-8 rounded-full text-muted-light hover:text-primary hover:bg-primary/5 inline-flex items-center justify-center"><RefreshCw className="h-4 w-4" /></button>
                  )}
                  <button
                    type="button"
                    title="حذف الرابط"
                    aria-label="حذف الرابط"
                    onClick={async () => { if (await confirm({ title: 'حذف الرابط؟', message: 'يُحذف الرابط وما اعتمدته منه في هذه الخطوة. ما أضفته سابقًا إلى معرفة الشركة يبقى كما هو.', confirmText: 'حذف', variant: 'danger' })) { mine.forEach((d) => onRemove(d.id)); st.removeLink(l.id); } }}
                    className="h-8 w-8 rounded-full text-muted-light hover:text-danger hover:bg-danger/5 inline-flex items-center justify-center"
                  ><X className="h-4 w-4" /></button>
                </div>
                {mine.length > 0 && (
                  <ul className="border-t border-border-light dark:border-border-dark bg-bg-light/60 dark:bg-bg-dark/40 divide-y divide-border-light dark:divide-border-dark">
                    {mine.map((d) => (
                      <li key={d.id} className="flex items-start gap-2 ps-10 pe-3 py-2">
                        <Check className="h-3.5 w-3.5 text-success flex-shrink-0 mt-1" />
                        <span className="min-w-0 flex-1">
                          <b className="text-[13px] block">{d.q}</b>
                          <span className="text-[12px] text-muted-light dark:text-muted-dark whitespace-pre-line">{d.a}</span>
                        </span>
                        <button type="button" onClick={() => onRemove(d.id)} title="إزالة" aria-label={`إزالة: ${d.q}`} className="h-7 w-7 rounded-full text-muted-light hover:text-danger hover:bg-danger/5 inline-flex items-center justify-center flex-shrink-0"><X className="h-3.5 w-3.5" /></button>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {review && (
        <Modal
          open
          onClose={() => setReview(null)}
          title={`ما وجدناه في ${hostOf(review.url)}`}
          size="lg"
          footer={<><Button variant="ghost" onClick={() => setReview(null)}>تجاهل</Button><Button disabled={!approvable} onClick={approve}>اعتماد ({approvable})</Button></>}
        >
          {review.drafts.length === 0
            ? <p className="text-small text-muted-light dark:text-muted-dark text-center py-8">لم نجد في هذه الصفحة معلومات جديدة. كل ما فيها موجود في معرفة الشركة.</p>
            : (
              <div className="space-y-3">
                <p className="text-small text-muted-light dark:text-muted-dark">راجع ما وجدناه، وعدّل الإجابات أو ألغِ تحديد ما لا تريده. يُعتمد المحدد فقط.</p>
                <DraftList drafts={review.drafts} patch={reviewPatch} />
              </div>
            )}
        </Modal>
      )}
    </div>
  );
}

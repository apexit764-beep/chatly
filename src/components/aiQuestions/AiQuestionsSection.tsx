import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAiQuestionsAccess } from '@/hooks/useAiQuestionsAccess';
import { MessageCircleQuestion, Search, Repeat, ExternalLink, Pencil, Trash2, SlidersHorizontal, Check, ChevronDown, X, Hourglass, CheckCircle2 } from 'lucide-react';
import { Button, ChannelIcon, Drawer, useConfirm } from '@components/ui';
import { useDataStore } from '@/store/useDataStore';
import { useInboxStore } from '@/store/useInboxStore';
import { useUIStore } from '@/store/useUIStore';
import {
  useAiQuestionsStore,
  MIN_WAIT_MINUTES,
  MAX_WAIT_MINUTES,
  type AiQuestion,
} from '@/store/useAiQuestionsStore';
import { cn } from '@/utils/cn';
import { timeAgo } from '@/utils/format';

type StatusFilter = 'all' | 'pending' | 'answered';

const FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'الكل' },
  { key: 'pending', label: 'بانتظار الإجابة' },
  { key: 'answered', label: 'تمت الإجابة' },
];

function times(n: number): string {
  if (n === 2) return 'تكرر مرتين';
  if (n >= 3 && n <= 10) return `تكرر ${n} مرات`;
  return `تكرر ${n} مرة`;
}

/**
 * «أسئلة تحتاج إجابة» in the top bar, for staff whose role holds the permission: an icon with the count
 * of questions waiting on their accounts. It opens a side panel with the accounts as chips (each with its
 * own count) and the list of the chosen account. A question notification (link `?aiq=<id>` on any page)
 * opens it straight away on that question's account with the card highlighted.
 */
export function AiQuestionsHeaderButton(): JSX.Element | null {
  const access = useAiQuestionsAccess();
  const questions = useAiQuestionsStore((s) => s.questions);
  const channels = useDataStore((s) => s.channels);
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [channelId, setChannelId] = useState<string | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);

  const accounts = useMemo(() => channels.filter((c) => access.channelIds.includes(c.id)), [channels, access.channelIds]);
  const firstWithPending = accounts.find((c) => access.pendingOn(c.id) > 0)?.id ?? accounts[0]?.id ?? null;

  // A notification link: open on the question's account and mark its card, then drop the parameter.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const id = params.get('aiq');
    if (!id) return;
    const q = questions.find((x) => x.id === id);
    if (q && access.channelIds.includes(q.channelId)) {
      setChannelId(q.channelId);
      setHighlightId(id);
      setOpen(true);
    }
    params.delete('aiq');
    const rest = params.toString();
    navigate({ pathname: location.pathname, search: rest ? `?${rest}` : '' }, { replace: true });
  }, [location.search]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!access.allowed || accounts.length === 0) return null;
  const current = channelId && accounts.some((c) => c.id === channelId) ? channelId : firstWithPending;
  const pending = access.pending;

  return (
    <>
      <button
        type="button"
        onClick={() => { setChannelId(firstWithPending); setHighlightId(null); setOpen(true); }}
        title={pending ? `أسئلة تحتاج إجابة — ${pending} بانتظار الإجابة` : 'أسئلة تحتاج إجابة'}
        aria-label="أسئلة تحتاج إجابة"
        className={cn(
          'relative h-9 w-9 rounded-lg flex items-center justify-center transition-colors',
          open ? 'bg-primary/10 text-primary dark:text-[#60A5FA]' : 'text-muted-light dark:text-muted-dark hover:bg-bg-light dark:hover:bg-bg-dark hover:text-current',
        )}
      >
        <MessageCircleQuestion className="h-[18px] w-[18px]" />
        {pending > 0 && (
          <span className="absolute -top-0.5 -end-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-danger text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-surface-dark">
            {pending}
          </span>
        )}
      </button>
      <Drawer open={open} onClose={() => setOpen(false)} title="أسئلة تحتاج إجابة" description="أسئلة لم يعرف المساعد إجابتها في حساباتك. إجابتك تصل للعميل ويتعلمها المساعد للمرات القادمة." side="end" width="w-[560px]">
        {current && (
          <AiQuestionsList
            key={current}
            channelId={current}
            highlightId={highlightId}
            accountFilter={
              accounts.length > 1 ? (
                <AccountFilter
                  accounts={accounts}
                  current={current}
                  pendingOn={access.pendingOn}
                  onPick={(id) => { setChannelId(id); setHighlightId(null); }}
                />
              ) : null
            }
          />
        )}
      </Drawer>
    </>
  );
}

/** The account picker: a filter icon inside the search box, as in the Inbox list. */
function AccountFilter({
  accounts,
  current,
  pendingOn,
  onPick,
}: {
  accounts: { id: string; name: string; type: Parameters<typeof ChannelIcon>[0]['type'] }[];
  current: string;
  pendingOn: (id: string) => number;
  onPick: (id: string) => void;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const cur = accounts.find((c) => c.id === current);
  const otherPending = accounts.filter((c) => c.id !== current).reduce((n, c) => n + pendingOn(c.id), 0);
  return (
    <div className="relative flex-shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        title="الحساب"
        className="h-[26px] max-w-[170px] ps-1.5 pe-2 rounded-md flex items-center gap-1.5 bg-primary/10 text-primary text-[12px] font-semibold relative"
      >
        <SlidersHorizontal className="h-3.5 w-3.5 flex-shrink-0" strokeWidth={1.75} />
        <span className="truncate">{cur?.name}</span>
        {otherPending > 0 && (
          <span className="absolute -top-1 -end-1 h-3.5 min-w-3.5 px-1 bg-danger text-white text-[9px] font-bold rounded-full flex items-center justify-center" title={`${otherPending} بانتظار الإجابة في حسابات أخرى`}>
            {otherPending}
          </span>
        )}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div role="menu" className="absolute end-0 mt-1 w-60 max-h-72 overflow-y-auto bg-white dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-card shadow-card-hover py-1 z-20">
            {accounts.map((c) => {
              const n = pendingOn(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={c.id === current}
                  onClick={() => { onPick(c.id); setOpen(false); }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-small hover:bg-bg-light dark:hover:bg-bg-dark text-start"
                >
                  <ChannelIcon type={c.type} size={14} plain />
                  <span className="flex-1 truncate">{c.name}</span>
                  {n > 0 && <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-danger text-white text-[10.5px] font-bold tabular-nums inline-flex items-center justify-center">{n}</span>}
                  {c.id === current && <Check className="h-3.5 w-3.5 text-primary" />}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

function AiQuestionsList({ channelId, highlightId, accountFilter }: { channelId: string; highlightId?: string | null; accountFilter?: React.ReactNode }): JSX.Element {
  const questions = useAiQuestionsStore((s) => s.questions);
  const showToast = useUIStore((s) => s.showToast);

  const [filter, setFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');

  const mine = useMemo(() => questions.filter((q) => q.channelId === channelId), [questions, channelId]);
  const pending = mine.filter((q) => q.status === 'pending').length;
  const shown = useMemo(() => {
    const q = query.trim();
    return mine
      .filter((x) => filter === 'all' || x.status === filter)
      .filter((x) => !q || x.text.includes(q))
      .sort((a, b) => (a.status === b.status ? b.lastAskedAt.localeCompare(a.lastAskedAt) : a.status === 'pending' ? -1 : 1));
  }, [mine, filter, query]);

  return (
    <>
      <div className="space-y-3">
        {/* Search, then status tabs — same look as the Inbox list */}
        <div className="h-10 flex items-center gap-2 ps-3 pe-1.5 rounded-[10px] bg-bg-light dark:bg-bg-dark border border-transparent focus-within:border-primary">
          <Search className="h-4 w-4 flex-shrink-0 text-muted-light dark:text-muted-dark" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث في الأسئلة..."
            className="flex-1 min-w-0 h-full bg-transparent text-small focus:outline-none focus-visible:!outline-0"
          />
          {accountFilter && <span className="w-px h-4 bg-border-light dark:bg-border-dark flex-shrink-0" />}
          {accountFilter}
        </div>
        <div role="tablist" aria-label="الحالة" className="flex -mx-5 border-b border-border-light dark:border-border-dark">
          {FILTERS.map((f) => {
            const on = filter === f.key;
            const count = f.key === 'all' ? mine.length : mine.filter((x) => x.status === f.key).length;
            return (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setFilter(f.key)}
                className={cn('flex-auto h-9 px-2 -mb-px border-b-2 inline-flex items-center justify-center gap-1.5 text-[13px] font-semibold transition-colors whitespace-nowrap flex-shrink-0', on ? 'border-primary text-primary dark:text-[#60A5FA] dark:border-[#60A5FA]' : 'border-transparent text-muted-light dark:text-muted-dark hover:text-current')}
              >
                {f.label}
                {count > 0 && (
                  <span className={cn('min-w-[18px] h-[18px] px-1.5 rounded-full text-[10.5px] font-bold tabular-nums inline-flex items-center justify-center', on ? 'bg-primary text-white' : 'bg-bg-light dark:bg-bg-dark text-muted-light dark:text-muted-dark')}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {shown.length === 0 ? (
          <p className="text-small text-muted-light dark:text-muted-dark text-center py-6 rounded-xl border border-dashed border-border-light dark:border-border-dark">
            {mine.length === 0 ? 'لا توجد أسئلة في هذا الحساب.' : 'لا توجد أسئلة مطابقة.'}
          </p>
        ) : (
          <div className="space-y-3">
            {shown.map((q) => <QuestionCard key={q.id} q={q} highlighted={q.id === highlightId} />)}
          </div>
        )}
      </div>
    </>
  );
}

function QuestionCard({ q, highlighted }: { q: AiQuestion; highlighted: boolean }): JSX.Element {
  const answer = useAiQuestionsStore((s) => s.answer);
  const editAnswer = useAiQuestionsStore((s) => s.editAnswer);
  const deleteAnswer = useAiQuestionsStore((s) => s.deleteAnswer);
  const channel = useDataStore((s) => s.channels.find((c) => c.id === q.channelId));
  const conversationExists = useDataStore((s) => s.conversations.some((c) => c.id === q.conversationId));
  const setSelectedId = useInboxStore((s) => s.setSelectedId);
  const showToast = useUIStore((s) => s.showToast);
  const { confirm } = useConfirm();
  const navigate = useNavigate();
  const ref = useRef<HTMLDivElement>(null);

  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  // Cards open with the chevron; the one a notification points at opens by itself.
  const [open, setOpen] = useState(highlighted);

  useEffect(() => {
    if (!highlighted) return;
    setOpen(true);
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [highlighted]);

  const save = (): void => {
    if (!draft.trim()) return;
    const waiting = q.waits.length;
    if (editing) {
      editAnswer(q.id, draft);
      setEditing(false);
      showToast('تم تعديل الإجابة', 'success');
    } else {
      answer(q.id, draft);
      showToast(waiting > 0 ? 'تم حفظ الإجابة، وأرسلها المساعد للعميل' : 'تم حفظ الإجابة، وسيستخدمها المساعد في المرات القادمة', 'success');
    }
    setDraft('');
  };

  const remove = async (): Promise<void> => {
    const ok = await confirm({
      title: 'حذف الإجابة؟',
      message: 'سيعود السؤال إلى «بانتظار الإجابة»، ولن يستخدم المساعد هذه الإجابة بعد الآن.',
      confirmText: 'حذف الإجابة',
      variant: 'danger',
    });
    if (!ok) return;
    deleteAnswer(q.id);
    showToast('تم حذف الإجابة', 'success');
  };

  const openConversation = (): void => {
    if (!q.conversationId) return;
    setSelectedId(q.conversationId);
    navigate('/inbox');
  };

  const pending = q.status === 'pending';
  const showEditor = pending || editing;
  const left = useWaitCountdown(pending ? q.waits : []);

  return (
    <div
      ref={ref}
      className={cn(
        'rounded-xl border p-4 transition-shadow',
        highlighted ? 'border-primary ring-2 ring-primary/25' : 'border-border-light dark:border-border-dark',
      )}
    >
      {/* Row 1: question + open-conversation icon; how often it was asked and the status at the end */}
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0 flex items-center gap-1 flex-wrap">
          <p className="text-small font-bold leading-6">{q.text}</p>
          {conversationExists && (
            <button
              onClick={openConversation}
              title="عرض المحادثة"
              aria-label="عرض المحادثة"
              className="flex-shrink-0 h-6 w-6 rounded-md inline-flex items-center justify-center text-primary hover:bg-primary/10"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="flex-shrink-0 flex items-center gap-1.5">
          {q.count > 1 && (
            <HoverTip tip={times(q.count)}>
              <span aria-label={times(q.count)} className="inline-flex items-center gap-1 h-6 px-2 rounded-full bg-primary/10 text-primary text-[11px] font-bold tabular-nums whitespace-nowrap">
                <Repeat className="h-3 w-3" />
                {q.count}
              </span>
            </HoverTip>
          )}
          {pending ? (
            <HoverTip
              tip={
                left !== null ? (
                  <>
                    <b className="block">بانتظار الإجابة</b>
                    {q.waits.length > 1 ? `${q.waits.length} عملاء ينتظرون الإجابة الآن.` : 'عميل ينتظر الإجابة الآن.'} إن لم يُجب أحد خلال {mmss(left)} تُحوَّل المحادثة لموظف.
                  </>
                ) : (
                  <>
                    <b className="block">بانتظار الإجابة</b>
                    لا ينتظر أي عميل الآن. إجابتك يستخدمها المساعد في المرات القادمة.
                  </>
                )
              }
            >
              <span
                aria-label={left !== null ? `بانتظار الإجابة، يُحوَّل لموظف خلال ${mmss(left)}` : 'بانتظار الإجابة'}
                className={cn(
                  'h-6 inline-flex items-center gap-1 px-2 rounded-full text-[11px] font-bold tabular-nums whitespace-nowrap',
                  left !== null ? 'bg-danger/10 text-danger' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
                )}
              >
                <Hourglass className={cn('h-3 w-3', left !== null && 'animate-pulse')} />
                {left !== null ? mmss(left) : 'بانتظار'}
              </span>
            </HoverTip>
          ) : (
            <HoverTip tip={<><b className="block">تمت الإجابة</b>أجاب {q.answeredBy}{q.answeredAt ? ` · ${timeAgo(q.answeredAt)}` : ''}، ويستخدم المساعد هذه الإجابة.</>}>
              <span aria-label="تمت الإجابة" className="h-6 inline-flex items-center gap-1 px-2 rounded-full bg-success/15 text-success text-[11px] font-bold whitespace-nowrap">
                <CheckCircle2 className="h-3 w-3" />
                تمت
              </span>
            </HoverTip>
          )}
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={open ? 'إخفاء' : pending ? 'كتابة الإجابة' : 'عرض الإجابة'}
            title={open ? 'إخفاء' : pending ? 'كتابة الإجابة' : 'عرض الإجابة'}
            className="h-6 w-6 rounded-md inline-flex items-center justify-center text-muted-light dark:text-muted-dark hover:bg-bg-light dark:hover:bg-bg-dark hover:text-current"
          >
            <ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} />
          </button>
        </div>
      </div>
      {/* Row 2: where and when */}
      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-light dark:text-muted-dark">
        {channel && (
          <>
            <ChannelIcon type={channel.type} size={11} plain />
            <span className="truncate">{channel.name}</span>
            <span aria-hidden>·</span>
          </>
        )}
        <span className="whitespace-nowrap">آخر سؤال {timeAgo(q.lastAskedAt)}</span>
      </div>

      {open && !pending && !editing && q.answer && (
        <div className="mt-3 rounded-lg bg-success/5 border border-success/20 p-3">
          <p className="text-small leading-relaxed whitespace-pre-line">{q.answer}</p>
          <div className="mt-2 flex items-center gap-1 flex-wrap">
            <span className="flex-1 text-[11px] text-muted-light dark:text-muted-dark">
              أجاب {q.answeredBy} · {q.answeredAt ? timeAgo(q.answeredAt) : ''}
            </span>
            <button
              type="button"
              onClick={() => { setDraft(q.answer ?? ''); setEditing(true); setOpen(true); }}
              title="تعديل الإجابة"
              aria-label="تعديل الإجابة"
              className="h-8 w-8 rounded-full inline-flex items-center justify-center text-muted-light dark:text-muted-dark hover:bg-primary/10 hover:text-primary transition-colors"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => { void remove(); }}
              title="حذف الإجابة"
              aria-label="حذف الإجابة"
              className="h-8 w-8 rounded-full inline-flex items-center justify-center text-muted-light dark:text-muted-dark hover:bg-danger/10 hover:text-danger transition-colors"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {open && showEditor && (
        <div className="mt-3 relative">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); } }}
            placeholder="اكتب الإجابة"
            rows={3}
            autoFocus={highlighted || editing}
            className="w-full p-3 pe-12 rounded-lg bg-bg-light dark:bg-bg-dark border border-border-light dark:border-border-dark text-small focus:outline-none focus:border-primary resize-none"
          />
          {/* Save is an icon inside the box, not a full button */}
          <div className="absolute end-2 bottom-3 flex items-center gap-1">
            {editing && (
              <button
                type="button"
                onClick={() => { setEditing(false); setDraft(''); }}
                title="إلغاء"
                aria-label="إلغاء"
                className="h-8 w-8 rounded-full inline-flex items-center justify-center text-muted-light dark:text-muted-dark hover:bg-border-light dark:hover:bg-border-dark"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={save}
              disabled={!draft.trim()}
              title="حفظ الإجابة (Ctrl + Enter)"
              aria-label="حفظ الإجابة"
              className="h-8 w-8 rounded-full inline-flex items-center justify-center bg-primary text-white shadow-sm hover:bg-primary-dark disabled:bg-border-light disabled:text-muted-light dark:disabled:bg-border-dark dark:disabled:text-muted-dark disabled:shadow-none transition-colors"
            >
              <Check className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** A short badge whose full meaning shows on hover or keyboard focus. */
function HoverTip({ tip, children, className }: { tip: React.ReactNode; children: React.ReactNode; className?: string }): JSX.Element {
  return (
    <span tabIndex={0} className={cn('relative group/tip inline-flex outline-none', className)}>
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute top-full end-0 mt-1.5 z-30 w-max max-w-[16rem] rounded-lg bg-[#111827] text-white text-[11.5px] leading-5 font-medium px-2.5 py-1.5 shadow-lg opacity-0 translate-y-0.5 transition-all group-hover/tip:opacity-100 group-hover/tip:translate-y-0 group-focus/tip:opacity-100 group-focus/tip:translate-y-0"
      >
        {tip}
      </span>
    </span>
  );
}

/** «3:42» left until the earliest waiting customer is handed to a person; null when nobody waits. */
function useWaitCountdown(waits: { deadline: string }[]): number | null {
  const next = waits.reduce<number | null>((m, w) => {
    const t = +new Date(w.deadline);
    return t > Date.now() && (m === null || t < m) ? t : m;
  }, null);
  const [, tick] = useState(0);
  useEffect(() => {
    if (next === null) return;
    const id = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [next]);
  return next === null ? null : Math.max(0, Math.ceil((next - Date.now()) / 1000));
}

const mmss = (sec: number): string => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/**
 * «مدة الانتظار قبل التحويل» for one account: how long the assistant waits for a
 * colleague to answer a question it does not know before it hands the
 * conversation over. Lives in AI settings › التحويل, under «عند عجز المساعد عن الإجابة».
 */
export function AiQuestionsWaitSetting({ channelId }: { channelId: string }): JSX.Element {
  const waitMinutes = useAiQuestionsStore((s) => s.waitMinutes);
  const waitFor = useAiQuestionsStore((s) => s.waitFor);
  const setWaitMinutes = useAiQuestionsStore((s) => s.setWaitMinutes);
  const showToast = useUIStore((s) => s.showToast);
  const [wait, setWait] = useState(String(waitFor(channelId)));
  useEffect(() => { setWait(String(waitFor(channelId))); }, [channelId, waitMinutes, waitFor]);

  const waitNum = Number(wait);
  const waitValid = Number.isInteger(waitNum) && waitNum >= MIN_WAIT_MINUTES && waitNum <= MAX_WAIT_MINUTES;
  const saveWait = (): void => {
    if (!waitValid) return;
    setWaitMinutes(channelId, waitNum);
    showToast('تم حفظ مدة الانتظار', 'success');
  };

  const enabledFor = useAiQuestionsStore((s) => s.enabledFor);
  const setEnabled = useAiQuestionsStore((s) => s.setEnabled);
  const on = enabledFor[channelId] ?? enabledFor.__default__ ?? true;
  const toggle = (): void => {
    setEnabled(channelId, !on);
    showToast(!on ? 'تم تفعيل «أسئلة تحتاج إجابة»' : 'تم إيقاف «أسئلة تحتاج إجابة»', 'success');
  };

  return (
    <div className="mt-2 rounded-lg bg-bg-light dark:bg-bg-dark p-3">
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-small font-semibold">أسئلة تحتاج إجابة</p>
          <p className="text-[11px] text-muted-light dark:text-muted-dark mt-0.5 leading-relaxed">
            {on
              ? 'قبل التحويل، يُرسل السؤال لموظفي الحساب. إذا أجاب أحدهم خلال المدة، يرسل المساعد الإجابة للعميل ويتعلمها.'
              : 'موقوف: يحوّل المساعد المحادثة لموظف مباشرة دون تسجيل السؤال.'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="أسئلة تحتاج إجابة"
          onClick={toggle}
          className={cn('relative h-6 w-11 rounded-full transition-colors flex-shrink-0', on ? 'bg-primary' : 'bg-border-light dark:bg-border-dark')}
        >
          <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-all', on ? 'start-0.5' : 'end-0.5')} />
        </button>
      </div>
      {on && (
        <div className="mt-3 pt-3 border-t border-border-light dark:border-border-dark">
      <div className="flex items-center gap-2 flex-wrap text-small">
        <span className="font-semibold">مدة الانتظار قبل التحويل</span>
        <input
          type="number"
          min={MIN_WAIT_MINUTES}
          max={MAX_WAIT_MINUTES}
          value={wait}
          onChange={(e) => setWait(e.target.value)}
          aria-label="مدة الانتظار قبل التحويل بالدقائق"
          className={cn(
            'h-8 w-16 px-2 rounded-lg bg-surface-light dark:bg-surface-dark border text-small tabular-nums text-center focus:outline-none focus:border-primary',
            waitValid ? 'border-border-light dark:border-border-dark' : 'border-danger',
          )}
        />
        <span className="text-muted-light dark:text-muted-dark">دقيقة</span>
        <Button size="sm" className="h-8 ms-auto" onClick={saveWait} disabled={!waitValid || waitNum === waitFor(channelId)}>حفظ</Button>
      </div>
      {!waitValid
        ? <p className="text-[11px] text-danger mt-1">أدخل رقمًا من {MIN_WAIT_MINUTES} إلى {MAX_WAIT_MINUTES}.</p>
        : <p className="text-[11px] text-muted-light dark:text-muted-dark mt-1 leading-relaxed">إذا لم يجب أحد خلال هذه المدة، تُحوَّل المحادثة لموظف.</p>}
        </div>
      )}
    </div>
  );
}

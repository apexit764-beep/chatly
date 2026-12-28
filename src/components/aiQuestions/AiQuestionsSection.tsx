import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAiQuestionsAccess } from '@/hooks/useAiQuestionsAccess';
import { MessageCircleQuestion, Search, Repeat, ExternalLink, Pencil, Trash2 } from 'lucide-react';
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
      <Drawer open={open} onClose={() => setOpen(false)} title="أسئلة تحتاج إجابة" side="end" width="w-[560px]">
        <p className="text-[12px] text-muted-light dark:text-muted-dark leading-relaxed mb-3">
          أسئلة لم يعرف المساعد إجابتها في حساباتك. إجابتك تصل للعميل ويتعلمها المساعد للمرات القادمة.
        </p>
        {accounts.length > 1 && (
          <div className="flex gap-1 overflow-x-auto scrollbar-thin -mx-5 px-4 mb-3 border-b border-border-light dark:border-border-dark" role="tablist" aria-label="الحسابات">
            {[...accounts].sort((a, b) => access.pendingOn(b.id) - access.pendingOn(a.id)).map((c) => {
              const active = c.id === current;
              const n = access.pendingOn(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => { setChannelId(c.id); setHighlightId(null); }}
                  className={cn(
                    'h-9 px-2 -mb-px border-b-2 inline-flex items-center justify-center gap-1.5 text-[13px] font-semibold transition-colors whitespace-nowrap flex-shrink-0',
                    active ? 'border-primary text-primary dark:text-[#60A5FA] dark:border-[#60A5FA]' : 'border-transparent text-muted-light dark:text-muted-dark hover:text-current',
                  )}
                >
                  <ChannelIcon type={c.type} size={14} plain />
                  {c.name}
                  {n > 0 && <span className={cn('min-w-[18px] h-[18px] px-1.5 rounded-full text-[10.5px] font-bold tabular-nums inline-flex items-center justify-center', active ? 'bg-primary text-white' : 'bg-bg-light dark:bg-bg-dark text-muted-light dark:text-muted-dark')}>{n}</span>}
                </button>
              );
            })}
          </div>
        )}
        {current && <AiQuestionsList key={current} channelId={current} highlightId={highlightId} />}
      </Drawer>
    </>
  );
}

function AiQuestionsList({ channelId, highlightId }: { channelId: string; highlightId?: string | null }): JSX.Element {
  const questions = useAiQuestionsStore((s) => s.questions);
  const waitMinutes = useAiQuestionsStore((s) => s.waitMinutes[channelId]);
  const waitFor = useAiQuestionsStore((s) => s.waitFor);
  const setWaitMinutes = useAiQuestionsStore((s) => s.setWaitMinutes);
  const showToast = useUIStore((s) => s.showToast);

  const [filter, setFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');
  const [wait, setWait] = useState(String(waitFor(channelId)));
  useEffect(() => { setWait(String(waitFor(channelId))); }, [channelId, waitMinutes, waitFor]);

  const mine = useMemo(() => questions.filter((q) => q.channelId === channelId), [questions, channelId]);
  const pending = mine.filter((q) => q.status === 'pending').length;
  const shown = useMemo(() => {
    const q = query.trim();
    return mine
      .filter((x) => filter === 'all' || x.status === filter)
      .filter((x) => !q || x.text.includes(q))
      .sort((a, b) => (a.status === b.status ? b.lastAskedAt.localeCompare(a.lastAskedAt) : a.status === 'pending' ? -1 : 1));
  }, [mine, filter, query]);

  const waitNum = Number(wait);
  const waitValid = Number.isInteger(waitNum) && waitNum >= MIN_WAIT_MINUTES && waitNum <= MAX_WAIT_MINUTES;
  const saveWait = (): void => {
    if (!waitValid) return;
    setWaitMinutes(channelId, waitNum);
    showToast('تم حفظ مدة الانتظار', 'success');
  };

  return (
    <>
      <div className="space-y-3">
        {/* Wait before hand-over — one line */}
        <div>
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
                'h-8 w-16 px-2 rounded-lg bg-bg-light dark:bg-bg-dark border text-small tabular-nums text-center focus:outline-none focus:border-primary',
                waitValid ? 'border-border-light dark:border-border-dark' : 'border-danger',
              )}
            />
            <span className="text-muted-light dark:text-muted-dark">دقيقة</span>
            <Button size="sm" className="h-8 ms-auto" onClick={saveWait} disabled={!waitValid || waitNum === waitFor(channelId)}>حفظ</Button>
          </div>
          {!waitValid && <span className="block text-[11px] text-danger mt-1">أدخل رقمًا من {MIN_WAIT_MINUTES} إلى {MAX_WAIT_MINUTES}.</span>}
        </div>

        {/* Search, then status tabs — same look as the Inbox list */}
        <div className="h-8 flex items-center gap-1.5 ps-2.5 pe-1 rounded-[10px] bg-bg-light dark:bg-bg-dark border border-transparent focus-within:border-primary">
          <Search className="h-3.5 w-3.5 flex-shrink-0 text-muted-light dark:text-muted-dark" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث في الأسئلة..."
            className="flex-1 min-w-0 h-full bg-transparent text-small focus:outline-none focus-visible:!outline-0"
          />
        </div>
        <div role="tablist" aria-label="الحالة" className="flex border-b border-border-light dark:border-border-dark">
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

  useEffect(() => {
    if (highlighted) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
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

  return (
    <div
      ref={ref}
      className={cn(
        'rounded-xl border p-4 transition-shadow',
        highlighted ? 'border-primary ring-2 ring-primary/25' : 'border-border-light dark:border-border-dark',
      )}
    >
      <div className="flex items-start gap-2">
        <p className="flex-1 min-w-0 text-small font-bold leading-relaxed">{q.text}</p>
        <span className={cn(
          'flex-shrink-0 text-[11px] font-bold px-2 py-0.5 rounded-full',
          pending ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300' : 'bg-success/15 text-success',
        )}>
          {pending ? 'بانتظار الإجابة' : 'تمت الإجابة'}
        </span>
      </div>
      <div className="mt-1.5 flex items-center gap-3 flex-wrap text-[12px] text-muted-light dark:text-muted-dark">
        {q.count > 1 && (
          <span className="inline-flex items-center gap-1 font-semibold text-primary">
            <Repeat className="h-3.5 w-3.5" />
            {times(q.count)}
          </span>
        )}
        {channel && (
          <span className="inline-flex items-center gap-1">
            <ChannelIcon type={channel.type} size={14} />
            {channel.name}
          </span>
        )}
        <span>آخر سؤال {timeAgo(q.lastAskedAt)}</span>
        {conversationExists && (
          <button onClick={openConversation} className="inline-flex items-center gap-1 text-primary font-semibold hover:underline">
            <ExternalLink className="h-3.5 w-3.5" />
            عرض المحادثة
          </button>
        )}
      </div>

      {!pending && !editing && q.answer && (
        <div className="mt-3 rounded-lg bg-success/5 border border-success/20 p-3">
          <p className="text-small leading-relaxed whitespace-pre-line">{q.answer}</p>
          <div className="mt-2 flex items-center gap-2 flex-wrap">
            <span className="flex-1 text-[11px] text-muted-light dark:text-muted-dark">
              أجاب {q.answeredBy} · {q.answeredAt ? timeAgo(q.answeredAt) : ''}
            </span>
            <Button size="sm" variant="ghost" onClick={() => { setDraft(q.answer ?? ''); setEditing(true); }}>
              <Pencil className="h-3.5 w-3.5" />
              تعديل
            </Button>
            <Button size="sm" variant="ghost" className="text-danger" onClick={() => { void remove(); }}>
              <Trash2 className="h-3.5 w-3.5" />
              حذف الإجابة
            </Button>
          </div>
        </div>
      )}

      {showEditor && (
        <div className="mt-3 space-y-2">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="اكتب الإجابة"
            rows={3}
            autoFocus={highlighted || editing}
            className="w-full p-3 rounded-lg bg-bg-light dark:bg-bg-dark border border-border-light dark:border-border-dark text-small focus:outline-none focus:border-primary resize-y"
          />
          <div className="flex items-center gap-2 justify-end">
            {editing && <Button size="sm" variant="secondary" onClick={() => { setEditing(false); setDraft(''); }}>إلغاء</Button>}
            <Button size="sm" onClick={save} disabled={!draft.trim()}>حفظ الإجابة</Button>
          </div>
        </div>
      )}
    </div>
  );
}

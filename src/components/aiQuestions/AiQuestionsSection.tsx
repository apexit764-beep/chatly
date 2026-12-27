import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageCircleQuestion, Search, Repeat, ExternalLink, Pencil, Trash2 } from 'lucide-react';
import { Button, ChannelIcon, Modal, useConfirm } from '@components/ui';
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
 * «أسئلة تحتاج إجابة» for one connected account: what the assistant could not
 * answer, waiting for a staff member's answer, which the assistant then sends
 * and keeps for next time.
 */
/**
 * «أسئلة تحتاج إجابة» as a button (with the pending count) that opens the list in a
 * pop-up. The question notification opens it straight away with its card highlighted.
 */
export function AiQuestionsButton({ channelId, highlightId }: { channelId: string; highlightId?: string | null }): JSX.Element {
  const questions = useAiQuestionsStore((s) => s.questions);
  const channelName = useDataStore((s) => s.channels.find((c) => c.id === channelId)?.name ?? '');
  const pending = questions.filter((q) => q.channelId === channelId && q.status === 'pending').length;
  const linked = !!highlightId && questions.some((q) => q.id === highlightId && q.channelId === channelId);
  const [open, setOpen] = useState(linked);
  useEffect(() => { if (linked) setOpen(true); }, [linked, highlightId]);

  return (
    <div className="flex justify-end">
      <button
        onClick={() => setOpen(true)}
        className="h-10 px-4 rounded-full border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark hover:border-primary/50 text-small font-semibold inline-flex items-center gap-2 transition-colors"
      >
        <MessageCircleQuestion className="h-4 w-4 text-primary" />
        أسئلة تحتاج إجابة
        {pending > 0 && (
          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-danger text-white text-[11px] font-bold inline-flex items-center justify-center" aria-label={`${pending} بانتظار الإجابة`}>
            {pending}
          </span>
        )}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={`أسئلة تحتاج إجابة — ${channelName}`} size="xl">
        <p className="text-small text-muted-light dark:text-muted-dark leading-relaxed mb-4">
          أسئلة لم يعرف المساعد إجابتها في هذا الحساب. إجابتك تصل للعميل ويتعلمها المساعد للمرات القادمة.
        </p>
        <AiQuestionsList channelId={channelId} highlightId={linked ? highlightId : null} />
      </Modal>
    </div>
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
      <div className="space-y-4">
        {/* Wait before hand-over */}
        <div className="rounded-xl border border-border-light dark:border-border-dark p-3 flex items-end gap-2 flex-wrap">
          <label className="flex-1 min-w-[200px]">
            <span className="block text-small font-semibold mb-1">مدة الانتظار قبل التحويل</span>
            <span className="flex items-center gap-2">
              <input
                type="number"
                min={MIN_WAIT_MINUTES}
                max={MAX_WAIT_MINUTES}
                value={wait}
                onChange={(e) => setWait(e.target.value)}
                className={cn(
                  'h-10 w-24 px-3 rounded-lg bg-bg-light dark:bg-bg-dark border text-small tabular-nums focus:outline-none focus:border-primary',
                  waitValid ? 'border-border-light dark:border-border-dark' : 'border-danger',
                )}
              />
              <span className="text-small text-muted-light dark:text-muted-dark">دقيقة</span>
            </span>
            {!waitValid && <span className="block text-[11px] text-danger mt-1">أدخل رقمًا من {MIN_WAIT_MINUTES} إلى {MAX_WAIT_MINUTES}.</span>}
          </label>
          <Button size="sm" onClick={saveWait} disabled={!waitValid || waitNum === waitFor(channelId)}>حفظ</Button>
        </div>

        {/* Filter + search */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-lg border border-border-light dark:border-border-dark p-0.5">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                aria-pressed={filter === f.key}
                className={cn(
                  'h-8 px-3 rounded-md text-[12px] font-semibold transition-colors',
                  filter === f.key ? 'bg-primary text-white' : 'text-muted-light dark:text-muted-dark hover:text-current',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="relative flex-1 min-w-[180px]">
            <Search className="h-4 w-4 absolute top-1/2 -translate-y-1/2 start-3 text-muted-light dark:text-muted-dark" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث في الأسئلة"
              className="h-9 w-full ps-9 pe-3 rounded-lg bg-bg-light dark:bg-bg-dark border border-border-light dark:border-border-dark text-small focus:outline-none focus:border-primary"
            />
          </div>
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

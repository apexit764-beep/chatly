import { useMemo, useState } from 'react';
import { Plus, Search, Sparkles } from 'lucide-react';
import { Card } from '@components/ui';
import { AssistantChatView } from '@components/assistant/AssistantChatView';
import { useAssistantChat } from '@components/assistant/useAssistantChat';
import { usePermission } from '@/hooks/usePermission';
import { formatDate, formatTime } from '@/utils/format';
import { cn } from '@/utils/cn';
import type { AssistantSession } from '@/store/useAssistantStore';

export default function Assistant(): JSX.Element {
  const { has } = usePermission();
  const chat = useAssistantChat();
  const [q, setQ] = useState('');
  const groups = useMemo(() => {
    const term = q.trim();
    const list = term ? chat.history.filter((s) => s.title.includes(term) || s.msgs.some((m) => (m.r === 'u' ? m.t : m.a.intro ?? '').includes(term))) : chat.history;
    return groupByDay(list);
  }, [chat.history, q]);

  if (!has('ai.view')) {
    return (
      <div className="page-fade space-y-5 p-4 lg:p-6">
        <h1 className="text-h1 font-extrabold">مساعدك الذكي</h1>
        <Card className="p-8 text-center text-muted-light dark:text-muted-dark">ليست لديك صلاحية لعرض هذه المعلومات.</Card>
      </div>
    );
  }

  return (
    <div className="page-fade flex h-full min-h-0 flex-col gap-4 p-4 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 flex-none items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-md">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-h1 font-extrabold">مساعدك الذكي</h1>
              {chat.live && (
                <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-bold text-success">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success" />
                  {chat.live.label}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-small text-muted-light dark:text-muted-dark">اسأل عن بيانات حسابك وموظفيك وعملائك وحملاتك</p>
          </div>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 gap-3.5">
        <aside className="hidden w-[290px] flex-none flex-col overflow-hidden rounded-card border border-border-light bg-white dark:border-border-dark dark:bg-surface-dark md:flex">
          <div className="space-y-3 border-b border-border-light p-3 dark:border-border-dark">
            <button type="button" onClick={chat.newChat} className="flex w-full items-center justify-center gap-1.5 rounded-[10px] bg-gradient-to-l from-primary to-primary-dark py-2.5 text-small font-bold text-white shadow-sm transition-shadow hover:shadow-md" style={{ color: '#fff' }}>
              <Plus className="h-4 w-4" /> محادثة جديدة
            </button>
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-light dark:text-muted-dark" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="ابحث في المحادثات"
                aria-label="ابحث في المحادثات"
                className="h-9 w-full rounded-lg bg-bg-light ps-9 pe-3 text-[13px] outline-none focus:ring-2 focus:ring-primary/20 dark:bg-bg-dark"
              />
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {chat.history.length === 0 ? (
              <p className="py-8 text-center text-small text-muted-light dark:text-muted-dark">لا توجد محادثات بعد.</p>
            ) : groups.length === 0 ? (
              <p className="py-8 text-center text-small text-muted-light dark:text-muted-dark">لا توجد محادثات بهذا البحث.</p>
            ) : (
              groups.map(([label, list]) => (
                <section key={label}>
                  <h3 className="sticky top-0 z-[1] border-y border-border-light bg-bg-light px-4 py-1.5 text-[11px] font-bold text-muted-light first:border-t-0 dark:border-border-dark dark:bg-bg-dark dark:text-muted-dark">{label}</h3>
                  <ul className="divide-y divide-border-light dark:divide-border-dark">
                    {list.map((s) => {
                      const on = s.id === chat.session?.id;
                      return (
                        <li key={s.id}>
                          <button
                            type="button"
                            onClick={() => chat.open(s.id)}
                            aria-current={on ? 'true' : undefined}
                            className={cn('relative flex w-full gap-3 px-4 py-3 text-start transition-colors', on ? 'bg-primary/10' : 'hover:bg-bg-light dark:hover:bg-bg-dark')}
                          >
                            {on && <span className="absolute inset-y-0 start-0 w-[3px] bg-primary" />}
                            <span
                              className={cn(
                                'flex h-9 w-9 flex-none items-center justify-center rounded-full',
                                on ? 'bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white' : 'bg-violet-500/10 text-violet-500',
                              )}
                            >
                              <Sparkles className="h-4 w-4" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center justify-between gap-2">
                                <span className={cn('truncate text-[13.5px] font-bold', on && 'text-primary')}>{s.title}</span>
                                <span className="flex-none text-[11px] tabular-nums text-muted-light dark:text-muted-dark">{whenShort(s.createdAt)}</span>
                              </span>
                              {lastReply(s) && <span className="mt-0.5 block truncate text-[12px] text-muted-light dark:text-muted-dark">{lastReply(s)}</span>}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))
            )}
          </div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-card border border-border-light bg-white dark:border-border-dark dark:bg-surface-dark">
          <AssistantChatView idPrefix="assistant_page" wide />
        </div>
      </div>
    </div>
  );
}

const DAY = 86_400_000;
const dayStart = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Conversations under «اليوم / أمس / هذا الأسبوع / هذا الشهر / أقدم», newest first, empty groups dropped. */
function groupByDay<T extends { createdAt: string }>(list: T[]): [string, T[]][] {
  const today = dayStart(new Date());
  const label = (iso: string): string => {
    const d = dayStart(new Date(iso));
    if (d >= today) return 'اليوم';
    if (d >= today - DAY) return 'أمس';
    if (d >= today - 6 * DAY) return 'هذا الأسبوع';
    if (d >= today - 29 * DAY) return 'هذا الشهر';
    return 'أقدم';
  };
  const out: [string, T[]][] = [];
  [...list]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .forEach((s) => {
      const l = label(s.createdAt);
      const g = out.find(([k]) => k === l);
      if (g) g[1].push(s);
      else out.push([l, [s]]);
    });
  return out;
}

/** Today → the time; earlier → a short date. */
function whenShort(iso: string): string {
  return dayStart(new Date(iso)) >= dayStart(new Date()) ? formatTime(iso) : formatDate(iso).replace(/\s*\d{4}$/, '');
}

/** The assistant's latest reply, as a one-line preview under the title. */
function lastReply(s: AssistantSession): string {
  for (let i = s.msgs.length - 1; i >= 0; i--) {
    const m = s.msgs[i];
    if (m.r === 'a' && m.a.intro) return m.a.intro.replace(/[:：.]\s*$/, '');
  }
  return '';
}

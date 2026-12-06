import { MessageSquareText, Plus, Sparkles } from 'lucide-react';
import { Card } from '@components/ui';
import { AssistantChatView } from '@components/assistant/AssistantChatView';
import { useAssistantChat } from '@components/assistant/useAssistantChat';
import { usePermission } from '@/hooks/usePermission';
import { formatDate, formatTime } from '@/utils/format';
import { cn } from '@/utils/cn';

export default function Assistant(): JSX.Element {
  const { has } = usePermission();
  const chat = useAssistantChat();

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
        <aside className="hidden w-[260px] flex-none flex-col overflow-y-auto rounded-card border border-border-light bg-white p-3 dark:border-border-dark dark:bg-surface-dark md:flex">
          <button type="button" onClick={chat.newChat} className="mb-4 flex w-full items-center justify-center gap-1.5 rounded-[10px] bg-gradient-to-l from-primary to-primary-dark py-2.5 text-small font-bold text-white shadow-sm transition-shadow hover:shadow-md" style={{ color: '#fff' }}>
            <Plus className="h-4 w-4" /> محادثة جديدة
          </button>
          {chat.history.length === 0 ? (
            <p className="py-6 text-center text-small text-muted-light dark:text-muted-dark">لا توجد محادثات بعد.</p>
          ) : (
            <div className="space-y-4">
              {groupByDay(chat.history).map(([label, list]) => (
                <section key={label}>
                  <div className="mb-1.5 flex items-center gap-2 px-1">
                    <span className="text-[11px] font-bold text-muted-light dark:text-muted-dark">{label}</span>
                    <span className="rounded-full bg-bg-light px-1.5 text-[10px] font-semibold text-muted-light dark:bg-bg-dark dark:text-muted-dark">{list.length}</span>
                    <span className="h-px flex-1 bg-border-light dark:bg-border-dark" />
                  </div>
                  <ul className="divide-y divide-border-light/70 dark:divide-border-dark/70">
                    {list.map((s) => {
                      const on = s.id === chat.session?.id;
                      return (
                        <li key={s.id} className="py-0.5">
                          <button
                            type="button"
                            onClick={() => chat.open(s.id)}
                            aria-current={on ? 'true' : undefined}
                            className={cn(
                              'relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-start transition-colors',
                              on ? 'bg-primary/10' : 'hover:bg-bg-light dark:hover:bg-bg-dark',
                            )}
                          >
                            {on && <span className="absolute inset-y-2 start-0 w-[3px] rounded-full bg-primary" />}
                            <MessageSquareText className={cn('h-4 w-4 flex-none', on ? 'text-primary' : 'text-muted-light dark:text-muted-dark')} />
                            <span className={cn('min-w-0 flex-1 truncate text-small', on ? 'font-bold text-primary' : 'font-medium')}>{s.title}</span>
                            <span className="flex-none text-[11px] tabular-nums text-muted-light dark:text-muted-dark">{whenShort(s.createdAt)}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          )}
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

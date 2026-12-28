import { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, PhoneCall, PhoneMissed, Search } from 'lucide-react';
import { Avatar } from '@components/ui';
import { useDataStore } from '@/store/useDataStore';
import { useAuthStore } from '@/store/useAuthStore';
import { myAgentId, newMissed, useInternalCallStore } from '@/store/useInternalCallStore';
import { CallColleagueButton } from '@components/internalCalls/InternalCallParts';
import { formatDate, formatTime } from '@/utils/format';
import { cn } from '@/utils/cn';
import type { Agent } from '@/types';

type Tab = 'team' | 'log';
const STATUS_LABEL: Record<string, string> = { online: 'متاح', busy: 'مشغول', away: 'بعيد', offline: 'غير متصل' };
const ORDER: Record<string, number> = { online: 0, away: 1, busy: 2, offline: 3 };
const CALL_STATUS = { answered: 'تم الرد', missed: 'لم يُرد', declined: 'مرفوضة' } as const;
const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/**
 * «المكالمات الداخلية» in the top bar — open to every staff member, whatever their role, so anyone can
 * call a colleague without access to «فريق العمل». A red count shows calls they missed.
 */
export function InternalCallsMenu(): JSX.Element {
  useAuthStore((s) => s.user?.agentId);
  const agents = useDataStore((s) => s.agents);
  const log = useInternalCallStore((s) => s.log);
  const seenAt = useInternalCallStore((s) => s.seenAt);
  const markSeen = useInternalCallStore((s) => s.markSeen);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('team');
  const [q, setQ] = useState('');
  const missed = newMissed(log, seenAt);
  const me = myAgentId();

  const colleagues = useMemo(() => {
    const term = q.trim().toLowerCase();
    return agents
      .filter((a: Agent) => !a.isAi && a.id !== me && a.invitationStatus === 'active')
      .filter((a) => !term || a.name.toLowerCase().includes(term))
      .sort((a, b) => (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9) || a.name.localeCompare(b.name, 'ar'));
  }, [agents, me, q]);
  const rows = useMemo(() => log.filter((l) => agents.some((a) => a.id === l.peerId)), [log, agents]);
  const deptName = useDataStore((s) => s.departments);

  // Opening the log clears the red count.
  useEffect(() => { if (open && tab === 'log' && missed) markSeen(); }, [open, tab, missed, markSeen]);

  const toggle = (): void => {
    setOpen((o) => !o);
    setTab(missed ? 'log' : 'team');
    setQ('');
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={toggle}
        title={missed ? `المكالمات الداخلية — ${missed} لم يُرد عليها` : 'المكالمات الداخلية'}
        aria-label="المكالمات الداخلية"
        className={cn(
          'relative h-9 w-9 rounded-lg flex items-center justify-center transition-colors',
          open ? 'bg-success/10 text-success' : 'text-muted-light dark:text-muted-dark hover:bg-bg-light dark:hover:bg-bg-dark hover:text-current',
        )}
      >
        <PhoneCall className="h-[18px] w-[18px]" />
        {missed > 0 && (
          <span className="absolute -top-0.5 -end-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-danger text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-surface-dark">
            {missed}
          </span>
        )}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute end-0 top-full mt-2 w-[360px] max-w-[92vw] max-sm:fixed max-sm:inset-x-3 max-sm:top-14 max-sm:mt-0 max-sm:w-auto max-sm:max-w-none bg-white dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-card shadow-card-hover z-40 overflow-hidden">
            <div className="px-4 pt-3 pb-2 border-b border-border-light dark:border-border-dark">
              <p className="font-bold text-body">المكالمات الداخلية</p>
              <p className="text-[12px] text-muted-light dark:text-muted-dark">مكالمات صوتية مجانية مع زملائك من المتصفح.</p>
              <div className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-bg-light dark:bg-bg-dark p-1">
                {(['team', 'log'] as Tab[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setTab(k)}
                    className={cn('h-8 rounded-md text-small font-semibold inline-flex items-center justify-center gap-1.5', tab === k ? 'bg-white dark:bg-surface-dark shadow-sm text-primary' : 'text-muted-light dark:text-muted-dark')}
                  >
                    {k === 'team' ? 'الزملاء' : 'السجل'}
                    {k === 'log' && missed > 0 && <span className="h-4 min-w-4 px-1 rounded-full bg-danger text-white text-[10px] leading-4">{missed}</span>}
                  </button>
                ))}
              </div>
            </div>

            {tab === 'team' ? (
              <>
                <div className="px-3 pt-3">
                  <div className="relative">
                    <Search className="h-4 w-4 absolute top-1/2 -translate-y-1/2 start-3 text-muted-light" />
                    <input
                      value={q}
                      onChange={(e) => setQ(e.target.value)}
                      placeholder="ابحث عن زميل"
                      className="w-full h-9 rounded-lg border border-border-light dark:border-border-dark bg-transparent ps-9 pe-3 text-small outline-none focus:border-primary"
                    />
                  </div>
                </div>
                <div className="max-h-[360px] overflow-y-auto py-2">
                  {colleagues.length === 0 ? (
                    <p className="text-small text-muted-light dark:text-muted-dark py-6 text-center">لا يوجد زملاء بهذا الاسم.</p>
                  ) : colleagues.map((a) => (
                    <div key={a.id} className="flex items-center gap-3 px-4 py-2 hover:bg-bg-light dark:hover:bg-bg-dark">
                      <Avatar name={a.name} size="sm" status={a.status} />
                      <div className="min-w-0 flex-1">
                        <p className="text-small font-semibold truncate">{a.name}</p>
                        <p className="text-[12px] text-muted-light dark:text-muted-dark truncate">
                          {STATUS_LABEL[a.status] ?? a.status}
                          {a.departments[0] ? ` · ${deptName.find((d) => d.id === a.departments[0] || d.name === a.departments[0])?.name ?? a.departments[0]}` : ''}
                        </p>
                      </div>
                      <CallColleagueButton agent={a} size="md" />
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="max-h-[420px] overflow-y-auto py-1">
                {rows.length === 0 ? (
                  <p className="text-small text-muted-light dark:text-muted-dark py-8 text-center">لا توجد مكالمات داخلية بعد.</p>
                ) : rows.map((l) => {
                  const a = agents.find((x) => x.id === l.peerId)!;
                  const miss = l.status !== 'answered';
                  const Icon = miss ? PhoneMissed : l.direction === 'out' ? ArrowUpRight : ArrowDownLeft;
                  return (
                    <div key={l.id} className="flex items-center gap-3 px-4 py-2.5 border-b last:border-0 border-border-light dark:border-border-dark">
                      <Avatar name={a.name} size="sm" status={a.status} />
                      <div className="min-w-0 flex-1">
                        <p className="text-small font-semibold truncate">{a.name}</p>
                        <p className={cn('text-[12px] inline-flex items-center gap-1', miss ? 'text-danger' : 'text-muted-light dark:text-muted-dark')}>
                          <Icon className="h-3.5 w-3.5" />
                          {l.direction === 'out' ? 'صادرة' : 'واردة'} · {CALL_STATUS[l.status]}{l.durationSec ? ` · ${mmss(l.durationSec)}` : ''}
                        </p>
                        <p className="text-[11px] text-muted-light dark:text-muted-dark">{formatDate(l.at)} · {formatTime(l.at)}</p>
                      </div>
                      <CallColleagueButton agent={a} size="md" />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

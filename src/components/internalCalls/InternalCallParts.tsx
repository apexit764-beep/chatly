import { useInternalCallsOn } from '@/store/useInternalPlanStore';
import { useMemo } from 'react';
import { ArrowDownLeft, ArrowUpRight, Phone, PhoneMissed } from 'lucide-react';
import { Avatar, Modal } from '@components/ui';
import { useDataStore } from '@/store/useDataStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useUIStore } from '@/store/useUIStore';
import { usePermission } from '@/hooks/usePermission';
import { myAgentId, useInternalCallStore } from '@/store/useInternalCallStore';
import { formatDate, formatTime } from '@/utils/format';
import { cn } from '@/utils/cn';
import type { Agent } from '@/types';

/** «اتصال» next to a colleague: a free call from browser to browser. */
export function CallColleagueButton({ agent, size = 'sm' }: { agent: Agent; size?: 'sm' | 'md' }): JSX.Element | null {
  useAuthStore((s) => s.user?.agentId);
  const me = myAgentId();
  const busyLine = useInternalCallStore((s) => !!s.call);
  const showToast = useUIStore((s) => s.showToast);
  const allowed = useInternalCallsOn();
  if (!allowed || agent.isAi || agent.id === me || agent.invitationStatus !== 'active') return null;
  const offline = agent.status === 'offline';
  const label = offline ? `${agent.name} غير متصل الآن` : busyLine ? 'لديك مكالمة جارية' : `اتصال داخلي بـ ${agent.name}`;
  return (
    <button
      type="button"
      disabled={offline || busyLine}
      onClick={() => {
        const err = useInternalCallStore.getState().start(agent.id);
        if (err) showToast(err, 'error');
      }}
      title={label}
      aria-label={label}
      className={cn(
        'rounded-lg flex items-center justify-center text-muted-light dark:text-muted-dark hover:bg-success/10 hover:text-success disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-muted-light',
        size === 'sm' ? 'h-7 w-7' : 'h-8 w-8',
      )}
    >
      <Phone className="h-3.5 w-3.5" />
    </button>
  );
}

const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const STATUS = { answered: 'تم الرد', missed: 'لم يُرد', declined: 'مرفوضة' } as const;

/** The signed-in person's internal calls, with a call-back button. */
export function InternalCallsLogModal({ open, onClose }: { open: boolean; onClose: () => void }): JSX.Element {
  const log = useInternalCallStore((s) => s.log);
  const agents = useDataStore((s) => s.agents);
  const rows = useMemo(() => log.filter((l) => agents.some((a) => a.id === l.peerId)), [log, agents]);
  return (
    <Modal open={open} onClose={onClose} title="المكالمات الداخلية" size="lg">
      <p className="text-small text-muted-light dark:text-muted-dark mb-3">مكالمات صوتية بين أعضاء الفريق من المتصفح، ولا تُخصم من رصيد الأرقام.</p>
      {rows.length === 0 ? (
        <p className="text-small text-muted-light dark:text-muted-dark py-8 text-center">لا توجد مكالمات داخلية بعد.</p>
      ) : (
        <div className="divide-y divide-border-light dark:divide-border-dark rounded-xl border border-border-light dark:border-border-dark">
          {rows.map((l) => {
            const a = agents.find((x) => x.id === l.peerId)!;
            const missed = l.status !== 'answered';
            const Icon = missed ? PhoneMissed : l.direction === 'out' ? ArrowUpRight : ArrowDownLeft;
            return (
              <div key={l.id} className="flex items-center gap-3 px-3 py-2.5">
                <Avatar name={a.name} size="sm" status={a.status} />
                <div className="min-w-0 flex-1">
                  <p className="text-small font-semibold truncate">{a.name}</p>
                  <p className={cn('text-[12px] inline-flex items-center gap-1', missed ? 'text-danger' : 'text-muted-light dark:text-muted-dark')}>
                    <Icon className="h-3.5 w-3.5" />
                    {l.direction === 'out' ? 'صادرة' : 'واردة'} · {STATUS[l.status]}{l.durationSec ? ` · ${mmss(l.durationSec)}` : ''}
                  </p>
                </div>
                <span className="text-[12px] text-muted-light dark:text-muted-dark whitespace-nowrap">{formatDate(l.at)} · {formatTime(l.at)}</span>
                <CallColleagueButton agent={a} size="md" />
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}

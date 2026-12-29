import { useEffect, useState } from 'react';
import { Mic, MicOff, Phone, PhoneIncoming, PhoneOff } from 'lucide-react';
import { Avatar } from '@components/ui';
import { useDataStore } from '@/store/useDataStore';
import { usePermission } from '@/hooks/usePermission';
import { useInternalCallStore } from '@/store/useInternalCallStore';
import { cn } from '@/utils/cn';

const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** The live internal call (calling / incoming / connected), floating over every page. */
export function InternalCallWidget(): JSX.Element | null {
  const call = useInternalCallStore((s) => s.call);
  const { answer, decline, hangup, toggleMute } = useInternalCallStore.getState();
  const peer = useDataStore((s) => s.agents.find((a) => a.id === call?.peerId));
  const departments = useDataStore((s) => s.departments);
  const [, tick] = useState(0);
  useEffect(() => {
    if (call?.phase !== 'connected') return;
    const t = window.setInterval(() => tick((x) => x + 1), 1000);
    return () => window.clearInterval(t);
  }, [call?.phase]);
  const allowed = usePermission().has('numbers.internal');
  if (!allowed || !call || !peer) return null;
  const secs = call.startedAt ? Math.floor((Date.now() - call.startedAt) / 1000) : 0;
  const dept = departments.find((d) => peer.departments.includes(d.id))?.name;
  const incoming = call.direction === 'in' && call.phase === 'ringing';
  const round = 'h-11 w-11 rounded-full inline-flex items-center justify-center transition-colors';
  return (
    <div role="dialog" aria-label="مكالمة داخلية" className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[70] w-[22rem] max-w-[calc(100vw-2rem)] rounded-2xl bg-surface-dark text-white shadow-2xl ring-1 ring-white/10 p-4">
      <div className="flex items-center gap-3">
        <span className={cn('rounded-full', call.phase === 'ringing' && 'animate-pulse')}>
          <Avatar name={peer.name} size="lg" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold text-white/60 inline-flex items-center gap-1">
            {incoming ? <PhoneIncoming className="h-3.5 w-3.5" /> : <Phone className="h-3.5 w-3.5" />}
            {incoming ? 'مكالمة داخلية واردة' : call.phase === 'ringing' ? 'جارٍ الاتصال…' : 'مكالمة داخلية'}
          </p>
          <p className="text-body font-bold truncate">{peer.name}</p>
          <p className="text-[12px] text-white/60 truncate">{dept ?? ''}{call.phase === 'connected' ? `${dept ? ' · ' : ''}${mmss(secs)}` : ''}</p>
        </div>
        <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-success/20 text-emerald-300 whitespace-nowrap">مجانية</span>
      </div>
      <div className="flex items-center justify-center gap-4 mt-4">
        {incoming ? (
          <>
            <button type="button" onClick={decline} className={cn(round, 'bg-danger hover:bg-danger/90')} aria-label="رفض" title="رفض"><PhoneOff className="h-5 w-5" /></button>
            <button type="button" onClick={answer} className={cn(round, 'bg-success hover:bg-success/90')} aria-label="رد" title="رد"><Phone className="h-5 w-5" /></button>
          </>
        ) : (
          <>
            {call.phase === 'connected' && (
              <button type="button" onClick={toggleMute} className={cn(round, call.muted ? 'bg-white text-surface-dark' : 'bg-white/10 hover:bg-white/20')} aria-pressed={call.muted} aria-label={call.muted ? 'إلغاء كتم الصوت' : 'كتم الصوت'} title={call.muted ? 'إلغاء كتم الصوت' : 'كتم الصوت'}>
                {call.muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>
            )}
            <button type="button" onClick={hangup} className={cn(round, 'bg-danger hover:bg-danger/90')} aria-label="إنهاء المكالمة" title="إنهاء المكالمة"><PhoneOff className="h-5 w-5" /></button>
          </>
        )}
      </div>
    </div>
  );
}

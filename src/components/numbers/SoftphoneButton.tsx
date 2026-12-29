import { Suspense, lazy } from 'react';
import { Phone } from 'lucide-react';
import { useSoftphoneStore } from '@/store/useSoftphoneStore';
import { newMissed, useInternalCallStore } from '@/store/useInternalCallStore';
import { cn } from '@/utils/cn';

// The phone's body lives with the numbers page; it loads the first time the phone opens.
const SoftphoneDrawer = lazy(() => import('@/pages/Numbers').then((m) => ({ default: m.SoftphoneDrawer })));

/** «الهاتف» in the top bar: every member of the team has it (colleagues at least); the red count is missed internal calls. */
export function SoftphoneButton(): JSX.Element {
  const open = useSoftphoneStore((s) => s.open);
  const openPhone = useSoftphoneStore((s) => s.openPhone);
  const missed = useInternalCallStore((s) => newMissed(s.log, s.seenAt));
  return (
    <>
      <button
        type="button"
        onClick={() => openPhone(missed ? { tab: 'team' } : undefined)}
        title={missed ? `الهاتف · ${missed} مكالمة لم تُرد` : 'الهاتف'}
        aria-label="الهاتف"
        className={cn(
          'relative h-9 w-9 rounded-lg flex items-center justify-center transition-colors',
          open ? 'bg-success/10 text-success' : 'text-muted-light dark:text-muted-dark hover:bg-bg-light dark:hover:bg-bg-dark hover:text-success',
        )}
      >
        <Phone className="h-[18px] w-[18px]" />
        {missed > 0 && (
          <span className="absolute -top-0.5 -end-0.5 min-w-[16px] h-4 px-1 rounded-full bg-danger text-white text-[10px] font-bold leading-4 text-center ring-2 ring-white dark:ring-surface-dark">{missed}</span>
        )}
      </button>
      {open && <Suspense fallback={null}><SoftphoneDrawer /></Suspense>}
    </>
  );
}

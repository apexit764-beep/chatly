import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useUIStore } from '@/store/useUIStore';
import { cn } from '@/utils/cn';

/** Copies a phone number; the icon turns into a tick for a moment. */
export function CopyNumber({ e164, className }: { e164: string; className?: string }): JSX.Element {
  const showToast = useUIStore((s) => s.showToast);
  const [done, setDone] = useState(false);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(e164);
      setDone(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setDone(false), 1500);
      showToast('تم نسخ الرقم', 'success');
    } catch {
      showToast('تعذّر النسخ. حدّد الرقم وانسخه يدويًا.', 'error');
    }
  };
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); void copy(); }}
      title="نسخ الرقم"
      aria-label="نسخ الرقم"
      className={cn('h-8 w-8 rounded-full inline-flex items-center justify-center flex-shrink-0 text-muted-light dark:text-muted-dark hover:text-primary hover:bg-primary/10 transition-colors', className)}
    >
      {done ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
    </button>
  );
}

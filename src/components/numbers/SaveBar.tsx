import { Check } from 'lucide-react';
import { Button } from '@components/ui';
import { cn } from '@/utils/cn';

/** The save row of a long form. Its wrapper sticks it to the bottom of the window, so saving is always in reach. */
export function SaveBar({ dirty, onSave, onReset, label = 'حفظ' }: { dirty: boolean; onSave: () => void; onReset: () => void; label?: string }): JSX.Element {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-4 py-3',
        dirty
          ? 'border-warning/40 bg-white dark:bg-surface-dark shadow-lg'
          : 'border-border-light dark:border-border-dark bg-white dark:bg-surface-dark',
      )}
    >
      <Button className="text-white" disabled={!dirty} onClick={onSave}><Check className="h-4 w-4" /> {label}</Button>
      {dirty && <Button variant="secondary" onClick={onReset}>تراجع</Button>}
      <span className={cn('text-small inline-flex items-center gap-2', dirty ? 'font-semibold' : 'text-muted-light dark:text-muted-dark')}>
        {dirty && <span className="h-2 w-2 rounded-full bg-warning" />}
        {dirty ? 'تعديلات غير محفوظة' : 'كل التعديلات محفوظة'}
      </span>
    </div>
  );
}

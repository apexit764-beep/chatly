import { cn } from '@/utils/cn';

/** The one on/off control of the numbers pages. Inside a <label>, a click on the text flips it too. */
export function Switch({ checked, disabled, label, onChange, className }: { checked: boolean; disabled?: boolean; label: string; onChange: (on: boolean) => void; className?: string }): JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn('relative h-6 w-11 rounded-full transition-colors flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed', checked ? 'bg-success' : 'bg-slate-300 dark:bg-slate-600', className)}
    >
      <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', checked ? 'start-[22px]' : 'start-0.5')} />
    </button>
  );
}

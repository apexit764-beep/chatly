import { cn } from '@/utils/cn';

/** Splits a long form into parts shown one at a time; the form keeps all of its edits between them. */
export function SectionPills<K extends string>({ items, value, onChange, label }: { items: readonly (readonly [K, string])[]; value: K; onChange: (k: K) => void; label: string }): JSX.Element {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-1.5">
      {items.map(([k, text]) => (
        <button
          key={k}
          type="button"
          role="tab"
          aria-selected={value === k}
          onClick={() => onChange(k)}
          className={cn(
            'h-9 px-3.5 whitespace-nowrap rounded-full border text-small font-semibold transition-colors',
            value === k ? 'border-primary bg-primary/10 text-primary dark:bg-primary/25 dark:text-blue-200' : 'border-border-light dark:border-border-dark text-muted-light dark:text-muted-dark hover:text-current',
          )}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

import { Switch } from '@/components/numbers/Switch';
import { cn } from '@/utils/cn';

/** The on/off card at the top of a number's IVR and voice-assistant tabs. */
export function FeatureSwitch({
  tone,
  icon,
  title,
  desc,
  checked,
  disabled,
  disabledHint,
  onChange,
}: {
  tone: 'violet' | 'amber';
  icon: React.ReactNode;
  title: string;
  desc: string;
  checked: boolean;
  disabled?: boolean;
  disabledHint?: string;
  onChange: (on: boolean) => void;
}): JSX.Element {
  const t = tone === 'violet' ? 'bg-violet-500/10 text-violet-600' : 'bg-amber-500/10 text-amber-600';
  return (
    <div className={cn('rounded-xl border p-4 flex items-start gap-3', checked ? 'border-success/40 bg-success/5' : 'border-border-light dark:border-border-dark')}>
      <span className={cn('h-10 w-10 rounded-xl flex items-center justify-center flex-shrink-0', t)}>{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-body font-bold flex items-center gap-2 flex-wrap">
          {title}
          <span className={cn('text-[11px] font-semibold px-2 py-0.5 rounded-full', checked ? 'bg-success/15 text-success' : 'bg-border-light dark:bg-border-dark text-muted-light dark:text-muted-dark')}>{checked ? 'مفعّل' : 'متوقف'}</span>
        </p>
        <p className="text-[12.5px] text-muted-light dark:text-muted-dark mt-0.5">{desc}</p>
        {disabledHint && <p className="text-[12px] text-warning mt-1">{disabledHint}</p>}
      </div>
      <Switch checked={checked} disabled={disabled} label={title} onChange={onChange} className="mt-2" />
    </div>
  );
}

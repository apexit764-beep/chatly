import { ReactNode, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const WIDTH = 240;
const MARGIN = 12;

/**
 * Wraps anything (an icon, an amount, a badge) and shows a short dark bubble
 * explaining it on hover or keyboard focus. Portalled and fixed, so scrolling
 * tables don't clip it. No text → renders the children alone.
 */
export function Hint({ text, children, className }: { text?: ReactNode; children: ReactNode; className?: string }): JSX.Element {
  const ref = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; below: boolean } | null>(null);
  if (!text) return <>{children}</>;
  const show = (): void => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const width = Math.min(WIDTH, window.innerWidth - MARGIN * 2);
    const left = Math.min(Math.max(r.left + r.width / 2 - width / 2, MARGIN), window.innerWidth - width - MARGIN);
    const below = r.top < 90;
    setPos({ top: below ? r.bottom + 8 : r.top - 8, left, below });
  };
  return (
    <span ref={ref} tabIndex={0} onMouseEnter={show} onMouseLeave={() => setPos(null)} onFocus={show} onBlur={() => setPos(null)} className={className ?? 'inline-flex items-center gap-1.5 cursor-help outline-none'}>
      {children}
      {pos && createPortal(
        <span role="tooltip" style={{ position: 'fixed', top: pos.top, left: pos.left, width: Math.min(WIDTH, window.innerWidth - MARGIN * 2), transform: pos.below ? undefined : 'translateY(-100%)' }} className="z-[100] pointer-events-none rounded-lg bg-[#111827] text-white text-[12px] leading-5 font-medium px-3 py-2 shadow-lg text-start" dir="rtl">
          {text}
        </span>,
        document.body,
      )}
    </span>
  );
}

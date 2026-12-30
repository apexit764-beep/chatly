import { create } from 'zustand';
import { usePermission } from '@/hooks/usePermission';

/**
 * «المكالمات الداخلية» is an add-on the client switches on and pays for monthly, in advance, from the
 * card (admin-set price). It runs on the same cycle as a number's subscription: reminders, the card
 * charged 48 hours before renewal, a second try 24 hours later, and the add-on stops if both fail.
 * Switched off, it keeps working until the end of the paid month and is not renewed.
 */
export const INTERNAL_PLAN = { monthlyUsd: 1 } as const;

export interface InternalPlan {
  /** The switch: renew every month. */
  on: boolean;
  /** End of the paid month (ISO); null = never paid. */
  paidUntil: string | null;
}

interface State extends InternalPlan {
  /** Paid: start a month from now, switch on. */
  activate: () => void;
  /** Switch on again inside a paid month: nothing is charged. */
  resume: () => void;
  /** Switch off: works until paidUntil, then stops. */
  cancel: () => void;
}

const KEY = 'qhub_internal_plan_v1';
const load = (): InternalPlan => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as InternalPlan;
  } catch {
    /* default */
  }
  return { on: false, paidUntil: null };
};

export const isPaid = (p: InternalPlan): boolean => !!p.paidUntil && new Date(p.paidUntil).getTime() > Date.now();

export const useInternalPlanStore = create<State>((set, get) => {
  const save = (): void => {
    const { on, paidUntil } = get();
    try {
      localStorage.setItem(KEY, JSON.stringify({ on, paidUntil }));
    } catch {
      /* ignore */
    }
  };
  return {
    ...load(),
    activate: () => {
      const d = new Date();
      d.setMonth(d.getMonth() + 1);
      set({ on: true, paidUntil: d.toISOString() });
      save();
    },
    resume: () => {
      set({ on: true });
      save();
    },
    cancel: () => {
      set({ on: false });
      save();
    },
  };
});

/** Internal calls work: the person may use them, and the client's add-on is paid for this month. */
export function useInternalCallsOn(): boolean {
  const allowed = usePermission().has('numbers.internal');
  const paid = useInternalPlanStore((s) => isPaid(s));
  return allowed && paid;
}

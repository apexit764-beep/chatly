import { create } from 'zustand';

export type SoftphoneTab = 'keypad' | 'log' | 'team';

interface SoftphoneState {
  open: boolean;
  tab: SoftphoneTab;
  /** The number calls go out from; empty = the first number that can call. */
  numberId?: string;
  /** Prefilled on the keypad. */
  to?: string;
  /** A call is in progress: the panel can't close. */
  busy: boolean;
  openPhone: (opts?: { numberId?: string; to?: string; tab?: SoftphoneTab }) => void;
  setTab: (tab: SoftphoneTab) => void;
  setNumber: (numberId: string) => void;
  setBusy: (busy: boolean) => void;
  close: () => void;
}

/** «الهاتف» in the top bar: dial from a number, its call history, and free calls to colleagues. */
export const useSoftphoneStore = create<SoftphoneState>((set, get) => ({
  open: false,
  tab: 'keypad',
  busy: false,
  openPhone: (opts) => set((s) => ({ open: true, tab: opts?.tab ?? (opts?.to || opts?.numberId ? 'keypad' : s.tab), numberId: opts?.numberId ?? s.numberId, to: opts?.to })),
  setTab: (tab) => set({ tab }),
  setNumber: (numberId) => set({ numberId, to: undefined }),
  setBusy: (busy) => set({ busy }),
  close: () => { if (!get().busy) set({ open: false, to: undefined }); },
}));

import { create } from 'zustand';
import { useDataStore } from '@/store/useDataStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useUIStore } from '@/store/useUIStore';

/**
 * Free internal calls between staff — browser to browser, never through the phone network, so no
 * minute is charged. Demo: the colleague answers by themselves (online → answers, busy → declines,
 * offline → can't be called); on staging the call is WebRTC between the two browsers, signalled through
 * the app's realtime channel, with a TURN server for networks that block direct connections.
 */
export type InternalCallStatus = 'answered' | 'missed' | 'declined';

export interface InternalCallLog {
  id: string;
  at: string;
  /** The colleague on the other side. */
  peerId: string;
  /** From the signed-in person's point of view. */
  direction: 'out' | 'in';
  durationSec: number;
  status: InternalCallStatus;
}

export interface LiveInternalCall {
  id: string;
  peerId: string;
  direction: 'out' | 'in';
  phase: 'ringing' | 'connected';
  startedAt?: number;
  muted: boolean;
}

interface State {
  call: LiveInternalCall | null;
  log: InternalCallLog[];
  /** When the signed-in person last opened their call log: missed calls after it are «new». */
  seenAt: string;
  markSeen: () => void;
  /** Call a colleague. Returns why not, or null. */
  start: (peerId: string) => string | null;
  /** Demo: a colleague calls the signed-in person. */
  ring: (peerId: string) => void;
  answer: () => void;
  decline: () => void;
  hangup: () => void;
  toggleMute: () => void;
}

const KEY = 'qhub_internal_calls_v1';
const SEEN_KEY = 'qhub_internal_calls_seen_v1';
const uid = (): string => `ic_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const now = (): string => new Date().toISOString();

const SEED: InternalCallLog[] = [
  { id: 'ic1', at: new Date(Date.now() - 3 * 3600_000).toISOString(), peerId: 'a2', direction: 'out', durationSec: 134, status: 'answered' },
  { id: 'ic2', at: new Date(Date.now() - 26 * 3600_000).toISOString(), peerId: 'a5', direction: 'in', durationSec: 0, status: 'missed' },
];

function load(): InternalCallLog[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as InternalCallLog[];
  } catch {
    /* seed */
  }
  return SEED;
}

let timer: number | undefined;

/** The signed-in person's agent id (the owner may have none on the session: match by email). */
export function myAgentId(): string {
  const user = useAuthStore.getState().user;
  const agents = useDataStore.getState().agents;
  return user?.agentId ?? agents.find((a) => a.email === user?.email)?.id ?? 'a1';
}

export const useInternalCallStore = create<State>((set, get) => {
  const save = (): void => {
    try {
      localStorage.setItem(KEY, JSON.stringify(get().log.slice(0, 100)));
    } catch {
      /* ignore */
    }
  };
  const finish = (status: InternalCallStatus): void => {
    window.clearTimeout(timer);
    const c = get().call;
    if (!c) return;
    const durationSec = c.phase === 'connected' && c.startedAt ? Math.max(1, Math.round((Date.now() - c.startedAt) / 1000)) : 0;
    set((s) => ({ call: null, log: [{ id: c.id, at: now(), peerId: c.peerId, direction: c.direction, durationSec, status }, ...s.log] }));
    save();
  };
  return {
    call: null,
    log: load(),
    seenAt: (() => {
      try {
        return localStorage.getItem(SEEN_KEY) ?? '';
      } catch {
        return '';
      }
    })(),
    markSeen: () => {
      const at = now();
      set({ seenAt: at });
      try {
        localStorage.setItem(SEEN_KEY, at);
      } catch {
        /* ignore */
      }
    },
    start: (peerId) => {
      if (get().call) return 'لديك مكالمة جارية';
      const peer = useDataStore.getState().agents.find((a) => a.id === peerId);
      if (!peer || peer.isAi || peer.id === myAgentId()) return 'لا يمكن الاتصال بهذا الموظف';
      if (peer.invitationStatus !== 'active' || peer.status === 'offline') return `${peer.name} غير متصل الآن`;
      set({ call: { id: uid(), peerId, direction: 'out', phase: 'ringing', muted: false } });
      // Demo: an available colleague answers after a few rings; a busy one declines.
      timer = window.setTimeout(() => {
        if (peer.status === 'busy') {
          finish('declined');
          useUIStore.getState().showToast(`${peer.name} مشغول الآن ولم يرد`, 'info');
          return;
        }
        set((s) => (s.call ? { call: { ...s.call, phase: 'connected', startedAt: Date.now() } } : s));
      }, peer.status === 'busy' ? 4000 : 2500);
      return null;
    },
    ring: (peerId) => {
      if (get().call) return;
      set({ call: { id: uid(), peerId, direction: 'in', phase: 'ringing', muted: false } });
      // Unanswered for 30 seconds → missed.
      timer = window.setTimeout(() => finish('missed'), 30_000);
    },
    answer: () => {
      window.clearTimeout(timer);
      set((s) => (s.call ? { call: { ...s.call, phase: 'connected', startedAt: Date.now() } } : s));
    },
    decline: () => finish('declined'),
    hangup: () => {
      const c = get().call;
      if (!c) return;
      finish(c.phase === 'connected' ? 'answered' : c.direction === 'out' ? 'missed' : 'declined');
    },
    toggleMute: () => set((s) => (s.call ? { call: { ...s.call, muted: !s.call.muted } } : s)),
  };
});

/** Incoming calls the signed-in person missed since they last opened the log. */
export function newMissed(log: InternalCallLog[], seenAt: string): number {
  return log.filter((l) => l.direction === 'in' && l.status !== 'answered' && l.at > seenAt).length;
}

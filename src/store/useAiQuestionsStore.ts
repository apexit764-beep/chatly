import { create } from 'zustand';
import { useDataStore } from '@/store/useDataStore';
import { useUIStore } from '@/store/useUIStore';
import { useAuthStore } from '@/store/useAuthStore';
import type { Agent, Message } from '@/types';

/**
 * «أسئلة تحتاج إجابة»: when the assistant cannot answer a customer, it tells the
 * customer to wait, records the question here and notifies the staff who may
 * answer it. An answer given before the wait runs out reaches the customer and is
 * kept for next time; otherwise the conversation goes to a person as before.
 */

export type AiQuestionStatus = 'pending' | 'answered';

export interface AiQuestionWait {
  conversationId: string;
  /** ISO time at which the conversation goes to a person if nobody answered. */
  deadline: string;
}

export interface AiQuestion {
  id: string;
  /** The connected account («الحسابات المربوطة») it was asked on. */
  channelId: string;
  text: string;
  status: AiQuestionStatus;
  /** How many times this question, or one like it, was asked. */
  count: number;
  lastAskedAt: string;
  /** The conversation it was last asked in. */
  conversationId: string | null;
  answer?: string;
  answeredBy?: string;
  answeredAt?: string;
  /** Conversations still waiting for an answer to it. */
  waits: AiQuestionWait[];
}

export const AI_WAIT_MESSAGE = 'سؤال مهم، سأتحقق من الإجابة وأعود إليك خلال دقائق.';
const TRANSFER_MESSAGE = 'سأحوّلك الآن إلى أحد موظفينا لمساعدتك.';
export const DEFAULT_WAIT_MINUTES = 5;
export const MIN_WAIT_MINUTES = 1;
export const MAX_WAIT_MINUTES = 30;

const WAIT_KEY = 'qhub_ai_question_wait_v1';
const NO_STAFF_KEY = 'qhub_sim_no_staff_v1';
const ENABLED_KEY = 'qhub_ai_questions_enabled_v1';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const minutesAgo = (m: number): string => new Date(Date.now() - m * 60_000).toISOString();
const newId = (): string => `q_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const SEED: AiQuestion[] = [
  { id: 'q1', channelId: 'ch1', text: 'هل تقدمون خدمة الصيانة بعد البيع؟', status: 'pending', count: 4, lastAskedAt: minutesAgo(0.5), conversationId: 'conv9', waits: [{ conversationId: 'conv9', deadline: new Date(Date.now() + 4.5 * 60_000).toISOString() }] },
  { id: 'q2', channelId: 'ch2', text: 'هل يمكن دفع الإيجار على أقساط شهرية؟', status: 'pending', count: 1, lastAskedAt: minutesAgo(60 * 3), conversationId: 'conv6', waits: [] },
  { id: 'q3', channelId: 'ch6', text: 'هل لديكم فرع في صلالة؟', status: 'pending', count: 1, lastAskedAt: minutesAgo(60 * 20), conversationId: 'conv15', waits: [] },
  {
    id: 'q4', channelId: 'ch1', text: 'ما مواعيد العمل في رمضان؟', status: 'answered', count: 2, lastAskedAt: minutesAgo(60 * 26), conversationId: 'conv10', waits: [],
    answer: 'نعمل في رمضان من الأحد إلى الخميس، من 10 صباحًا حتى 4 عصرًا.', answeredBy: 'سالم الرواحي', answeredAt: minutesAgo(60 * 25),
  },
  {
    id: 'q5', channelId: 'ch2', text: 'هل يشمل الإيجار رسوم الكهرباء والماء؟', status: 'answered', count: 1, lastAskedAt: minutesAgo(60 * 50), conversationId: 'conv1', waits: [],
    answer: 'لا، الإيجار لا يشمل الكهرباء والماء، وتُدفع حسب الاستهلاك.', answeredBy: 'خالد الكندي', answeredAt: minutesAgo(60 * 48),
  },
];

/* ───────────── similarity ───────────── */

const STOP = new Set(['هل', 'ما', 'ماذا', 'في', 'على', 'من', 'عن', 'الى', 'الي', 'لديكم', 'عندكم', 'ممكن', 'يمكن', 'او', 'و', 'كم', 'متى', 'اين', 'لي', 'لكم', 'انا']);

function words(text: string): Set<string> {
  const norm = text
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[؟?!.,،؛:"'()]/g, ' ')
    .toLowerCase();
  const out = new Set<string>();
  for (let w of norm.split(/\s+/)) {
    if (w.startsWith('وال')) w = w.slice(3);
    else if (w.startsWith('ال') && w.length > 3) w = w.slice(2);
    if (w.length > 1 && !STOP.has(w)) out.add(w);
  }
  return out;
}

/** Same question asked in other words: most of the meaningful words are shared. */
export function isSimilarQuestion(a: string, b: string): boolean {
  const A = words(a);
  const B = words(b);
  if (A.size === 0 || B.size === 0) return a.trim() === b.trim();
  let shared = 0;
  A.forEach((w) => { if (B.has(w)) shared++; });
  return shared / (A.size + B.size - shared) >= 0.6;
}

/* ───────────── who may answer ───────────── */

/** Staff whose role holds «أسئلة تحتاج إجابة» and who are assigned to the account. */
export function answerersFor(channelId: string): Agent[] {
  const { agents, roles } = useDataStore.getState();
  return agents.filter((a) => {
    if (a.isAi || !a.active || a.planSuspended || a.invitationStatus !== 'active') return false;
    const role = roles.find((r) => r.id === a.roleId);
    return !!role?.permissions.includes('ai.questions') && a.channels.includes(channelId);
  });
}

/** The signed-in staff member (same lookup as `usePermission`). */
function me(): Agent | null {
  const { agents, currentUserId } = useDataStore.getState();
  const auth = useAuthStore.getState().user;
  return (
    (auth?.agentId ? agents.find((a) => a.id === auth.agentId) : undefined) ??
    (auth && agents.find((a) => a.email === auth.email)) ??
    agents.find((a) => a.id === currentUserId) ??
    null
  );
}

/* ───────────── conversation helpers ───────────── */

function aiReply(conversationId: string, content: string): void {
  const message: Message = {
    id: `m_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    conversationId,
    direction: 'out',
    type: 'text',
    content,
    timestamp: new Date().toISOString(),
    read: true,
    delivered: true,
    sender: 'ai',
  };
  useDataStore.setState((s) => ({
    conversations: s.conversations.map((c) =>
      c.id === conversationId ? { ...c, messages: [...c.messages, message], lastMessage: content, lastMessageAt: message.timestamp } : c,
    ),
  }));
}

/** Hands the conversation to a person, as the assistant does today: unassigned, so distribution picks someone. */
function transferToStaff(conversationId: string): void {
  aiReply(conversationId, TRANSFER_MESSAGE);
  const now = new Date().toISOString();
  useDataStore.setState((s) => ({
    conversations: s.conversations.map((c) =>
      c.id === conversationId
        ? { ...c, aiActive: false, aiHandedOff: true, handedOffAt: now, assignedTo: c.assignedTo ?? null, status: c.status === 'closed' ? 'open' : c.status }
        : c,
    ),
  }));
}

/* ───────────── store ───────────── */

interface PhonePush {
  id: string;
  title: string;
  body: string;
  link: string;
}

interface AiQuestionsState {
  questions: AiQuestion[];
  /** Wait before handing over, per connected account, in minutes. */
  waitMinutes: Record<string, number>;
  /** «أسئلة تحتاج إجابة» on or off, per connected account (`__default__` for accounts without their own). */
  enabledFor: Record<string, boolean>;
  /** Simulation: nobody who may answer is online, so the hand-over is immediate. */
  noStaffOnline: boolean;
  /** The conversation the simulation's customer panel follows. */
  simConversationId: string | null;
  simPanelOpen: boolean;
  /** The phone-style notification on screen, if any. */
  phonePush: PhonePush | null;

  waitFor: (channelId: string) => number;
  isEnabled: (channelId: string) => boolean;
  setEnabled: (channelId: string, on: boolean) => void;
  setWaitMinutes: (channelId: string, minutes: number) => void;
  setNoStaffOnline: (v: boolean) => void;
  setSimConversation: (id: string | null) => void;
  setSimPanelOpen: (open: boolean) => void;
  dismissPhonePush: () => void;

  /** The assistant got a question it cannot answer, in `conversationId` on `channelId`. */
  ask: (channelId: string, conversationId: string, text: string) => 'learned' | 'waiting' | 'transferred';
  answer: (id: string, text: string) => void;
  editAnswer: (id: string, text: string) => void;
  deleteAnswer: (id: string) => void;
  /** Hands over every conversation whose wait has run out (or all of them when `all`). Returns how many. */
  expire: (all?: boolean) => number;
}

export const useAiQuestionsStore = create<AiQuestionsState>((set, get) => ({
  questions: SEED,
  waitMinutes: readJson<Record<string, number>>(WAIT_KEY, {}),
  enabledFor: readJson<Record<string, boolean>>(ENABLED_KEY, {}),
  noStaffOnline: readJson<boolean>(NO_STAFF_KEY, false),
  simConversationId: null,
  simPanelOpen: false,
  phonePush: null,

  // An account without its own value takes the default set in AI settings › الإعدادات الافتراضية.
  waitFor: (channelId) => get().waitMinutes[channelId] ?? get().waitMinutes.__default__ ?? DEFAULT_WAIT_MINUTES,

  isEnabled: (channelId) => get().enabledFor[channelId] ?? get().enabledFor.__default__ ?? true,

  setEnabled: (channelId, on) => {
    const enabledFor = { ...get().enabledFor, [channelId]: on };
    try { localStorage.setItem(ENABLED_KEY, JSON.stringify(enabledFor)); } catch { /* ignore */ }
    set({ enabledFor });
  },

  setWaitMinutes: (channelId, minutes) => {
    const waitMinutes = { ...get().waitMinutes, [channelId]: minutes };
    try { localStorage.setItem(WAIT_KEY, JSON.stringify(waitMinutes)); } catch { /* ignore */ }
    set({ waitMinutes });
  },

  setNoStaffOnline: (v) => {
    try { localStorage.setItem(NO_STAFF_KEY, JSON.stringify(v)); } catch { /* ignore */ }
    set({ noStaffOnline: v });
  },

  setSimConversation: (id) => set({ simConversationId: id }),
  setSimPanelOpen: (open) => set({ simPanelOpen: open }),
  dismissPhonePush: () => set({ phonePush: null }),

  ask: (channelId, conversationId, text) => {
    // Feature off for this account: the old behaviour — hand over straight away, nothing recorded.
    if (!get().isEnabled(channelId)) {
      transferToStaff(conversationId);
      return 'transferred';
    }
    const now = new Date().toISOString();
    const existing = get().questions.find((q) => q.channelId === channelId && isSimilarQuestion(q.text, text));

    // Answered before: the assistant now knows it.
    if (existing?.status === 'answered' && existing.answer) {
      set((s) => ({
        questions: s.questions.map((q) => (q.id === existing.id ? { ...q, count: q.count + 1, lastAskedAt: now, conversationId } : q)),
      }));
      aiReply(conversationId, existing.answer);
      return 'learned';
    }

    aiReply(conversationId, AI_WAIT_MESSAGE);
    const staff = answerersFor(channelId);
    const nobody = get().noStaffOnline || staff.every((a) => a.status === 'offline');
    const wait: AiQuestionWait = { conversationId, deadline: new Date(Date.now() + get().waitFor(channelId) * 60_000).toISOString() };

    let id: string;
    if (existing) {
      id = existing.id;
      set((s) => ({
        questions: s.questions.map((q) =>
          q.id === existing.id
            ? { ...q, count: q.count + 1, lastAskedAt: now, conversationId, waits: nobody ? q.waits : [...q.waits, wait] }
            : q,
        ),
      }));
    } else {
      id = newId();
      const q: AiQuestion = { id, channelId, text: text.trim(), status: 'pending', count: 1, lastAskedAt: now, conversationId, waits: nobody ? [] : [wait] };
      set((s) => ({ questions: [q, ...s.questions] }));
    }

    if (nobody) {
      transferToStaff(conversationId);
      return 'transferred';
    }

    const channel = useDataStore.getState().channels.find((c) => c.id === channelId);
    const title = 'سؤال يحتاج إجابتك';
    const body = `${text.trim()} — ${channel?.name ?? ''}`;
    const link = `/inbox?aiq=${id}`;
    useDataStore.getState().pushNotification({ title, body, type: 'system', link, audience: { permission: 'ai.questions', channelId } });
    const self = me();
    if (self && staff.some((a) => a.id === self.id)) {
      useUIStore.getState().showToast(`${title}: ${text.trim()}`, 'info');
      set({ phonePush: { id, title, body, link } });
    }
    return 'waiting';
  },

  answer: (id, text) => {
    const q = get().questions.find((x) => x.id === id);
    if (!q) return;
    const answer = text.trim();
    q.waits.forEach((w) => aiReply(w.conversationId, `شكرًا لانتظارك.\n${answer}`));
    set((s) => ({
      questions: s.questions.map((x) =>
        x.id === id ? { ...x, status: 'answered', answer, answeredBy: me()?.name ?? 'موظف', answeredAt: new Date().toISOString(), waits: [] } : x,
      ),
    }));
  },

  editAnswer: (id, text) =>
    set((s) => ({
      questions: s.questions.map((x) =>
        x.id === id ? { ...x, answer: text.trim(), answeredBy: me()?.name ?? x.answeredBy, answeredAt: new Date().toISOString() } : x,
      ),
    })),

  deleteAnswer: (id) =>
    set((s) => ({
      questions: s.questions.map((x) =>
        x.id === id ? { ...x, status: 'pending', answer: undefined, answeredBy: undefined, answeredAt: undefined } : x,
      ),
    })),

  expire: (all = false) => {
    const now = Date.now();
    const due: string[] = [];
    const questions = get().questions.map((q) => {
      const keep = q.waits.filter((w) => {
        if (all || new Date(w.deadline).getTime() <= now) { due.push(w.conversationId); return false; }
        return true;
      });
      return keep.length === q.waits.length ? q : { ...q, waits: keep };
    });
    if (due.length === 0) return 0;
    set({ questions });
    due.forEach(transferToStaff);
    return due.length;
  },
}));

/** Pending questions on the accounts the given agent may see. */
export function pendingFor(questions: AiQuestion[], channelIds: string[]): number {
  return questions.filter((q) => q.status === 'pending' && channelIds.includes(q.channelId)).length;
}

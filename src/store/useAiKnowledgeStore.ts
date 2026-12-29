import { create } from 'zustand';

/** Where a knowledge item came from. Manual writing stays in the assistant's prompt field. */
export type KnowledgeSource = 'history' | 'interview' | 'link';

export interface KnowledgeItem {
  id: string;
  /** Account id, or the default scope. */
  scope: string;
  source: KnowledgeSource;
  q: string;
  a: string;
  on: boolean;
  /** history: how often customers asked it. */
  count?: number;
  /** link: the page it was read from. */
  url?: string;
  at: string;
}

export interface KnowledgeLink {
  id: string;
  scope: string;
  url: string;
  status: 'reading' | 'done' | 'failed';
  readAt?: string;
}

interface State {
  items: KnowledgeItem[];
  links: KnowledgeLink[];
  /** Guided questions: answers per scope, keyed by question id. */
  interview: Record<string, Record<string, string>>;
  /** History analysis already run per scope (date). */
  analyzedAt: Record<string, string>;
  addItems: (scope: string, items: Omit<KnowledgeItem, 'id' | 'scope' | 'on' | 'at'>[]) => void;
  updateItem: (id: string, patch: Partial<Pick<KnowledgeItem, 'q' | 'a' | 'on'>>) => void;
  removeItem: (id: string) => void;
  saveInterview: (scope: string, answers: Record<string, string>, questions: { id: string; q: string }[]) => void;
  addLink: (scope: string, url: string) => string;
  setLink: (id: string, patch: Partial<KnowledgeLink>) => void;
  removeLink: (id: string) => void;
  markAnalyzed: (scope: string) => void;
}

const KEY = 'qhub_ai_knowledge_v1';
const uid = (p: string): string => `${p}_${Math.random().toString(36).slice(2, 9)}`;
const now = (): string => new Date().toISOString();

const SEED: Pick<State, 'items' | 'links' | 'interview' | 'analyzedAt'> = {
  items: [
    { id: 'k1', scope: 'ch1', source: 'history', q: 'كم مدة التوصيل داخل مسقط؟', a: 'من يوم إلى يومين عمل، والتوصيل مجاني للطلبات فوق 20 ر.ع.', on: true, count: 23, at: '2026-12-20T09:00:00Z' },
    { id: 'k2', scope: 'ch1', source: 'link', q: 'ما الباقات المتاحة؟', a: 'البداية 7 ر.ع، الاحترافية 19 ر.ع، الأعمال 38 ر.ع شهريًا.', on: true, url: 'https://qhub.chat/pricing', at: '2026-12-21T09:00:00Z' },
  ],
  links: [{ id: 'l1', scope: 'ch1', url: 'https://qhub.chat/pricing', status: 'done', readAt: '2026-12-21T09:00:00Z' }],
  interview: {},
  analyzedAt: {},
};

function load(): Pick<State, 'items' | 'links' | 'interview' | 'analyzedAt'> {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...SEED, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return SEED;
}

export const useAiKnowledgeStore = create<State>((set, get) => {
  const save = (): void => {
    const { items, links, interview, analyzedAt } = get();
    try { localStorage.setItem(KEY, JSON.stringify({ items, links, interview, analyzedAt })); } catch { /* ignore */ }
  };
  const apply = (fn: (s: State) => Partial<State>): void => { set(fn); save(); };
  return {
    ...load(),
    addItems: (scope, items) => apply((s) => ({ items: [...items.map((i) => ({ ...i, id: uid('k'), scope, on: true, at: now() })), ...s.items] })),
    updateItem: (id, patch) => apply((s) => ({ items: s.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) })),
    removeItem: (id) => apply((s) => ({ items: s.items.filter((i) => i.id !== id) })),
    saveInterview: (scope, answers, questions) =>
      apply((s) => ({
        interview: { ...s.interview, [scope]: answers },
        items: [
          ...questions.filter((q) => answers[q.id]?.trim()).map((q) => ({ id: uid('k'), scope, source: 'interview' as const, q: q.q, a: answers[q.id].trim(), on: true, at: now() })),
          ...s.items.filter((i) => !(i.scope === scope && i.source === 'interview')),
        ],
      })),
    addLink: (scope, url) => {
      const id = uid('l');
      apply((s) => ({ links: [{ id, scope, url, status: 'reading' }, ...s.links] }));
      return id;
    },
    setLink: (id, patch) => apply((s) => ({ links: s.links.map((l) => (l.id === id ? { ...l, ...patch } : l)) })),
    removeLink: (id) =>
      apply((s) => {
        const url = s.links.find((l) => l.id === id)?.url;
        return { links: s.links.filter((l) => l.id !== id), items: s.items.filter((i) => !(i.source === 'link' && i.url === url)) };
      }),
    markAnalyzed: (scope) => apply((s) => ({ analyzedAt: { ...s.analyzedAt, [scope]: now() } })),
  };
});

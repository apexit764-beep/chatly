import { create } from 'zustand';
import { useDataStore } from './useDataStore';
import type { Agent } from '@/types';
import { AI_AGENT_TEMPLATES, AI_COLORS, teamIdOf, type AiAgentConfig, type AiAgentTemplate } from '@/utils/aiAgents';

const STORAGE_KEY = 'qhub_ai_agents_v1';

const iso = (daysAgo = 0): string => new Date(Date.now() - daysAgo * 86400000).toISOString();
let n = 0;
const uid = (): string => `aa${Date.now().toString(36)}${(n += 1).toString(36)}`;

/** A new agent from a template (or blank), in the template's department when the client has it. */
export function draftAgent(tpl?: AiAgentTemplate, color = AI_COLORS[0]): AiAgentConfig {
  const dept = tpl ? useDataStore.getState().departments.find((d) => d.name === tpl.deptName)?.id : undefined;
  return {
    id: uid(),
    name: '',
    title: tpl?.title ?? '',
    color,
    roleId: 'role_support',
    departments: dept ? [dept] : [],
    channels: useDataStore.getState().channels.filter((c) => c.type === 'whatsapp').map((c) => c.id),
    active: true,
    instructions: tpl?.instructions ?? '',
    tone: 'friendly',
    dialect: 'msa',
    useKnowledgeBase: true,
    sources: [],
    actions: tpl?.actions ?? ['reply', 'close', 'note', 'assign_agent'],
    handoff: { onRequest: true, onUnhappy: true, afterUnknown: 2, target: 'department', toOtherAi: true },
    hours: 'always',
    hoursFrom: '17:00',
    hoursTo: '09:00',
    maxConcurrent: 20,
    dailyCap: 0,
    stats: { conversations: 0, resolvedPct: 0, handedOver: 0, rating: 0, replies: 0 },
    createdAt: iso(),
  };
}

function seed(): AiAgentConfig[] {
  const sales = draftAgent(AI_AGENT_TEMPLATES[0], AI_COLORS[0]);
  const support = draftAgent(AI_AGENT_TEMPLATES[1], AI_COLORS[1]);
  return [
    { ...sales, id: 'sara', name: 'سارة', createdAt: iso(20), stats: { conversations: 412, resolvedPct: 78, handedOver: 61, rating: 4.6, replies: 2310 } },
    { ...support, id: 'yousef', name: 'يوسف', createdAt: iso(12), stats: { conversations: 286, resolvedPct: 71, handedOver: 54, rating: 4.4, replies: 1675 } },
  ];
}

function load(): AiAgentConfig[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as AiAgentConfig[];
  } catch { /* seed */ }
  return seed();
}

function save(list: AiAgentConfig[]): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch { /* not persisted */ }
}

/** How an AI agent appears in the team list, so it can be assigned and chosen like anyone else. */
function asTeamMember(a: AiAgentConfig): Agent {
  return {
    id: teamIdOf(a.id),
    name: `${a.name} 🤖`,
    email: '',
    role: 'agent',
    roleId: a.roleId,
    invitationStatus: 'active',
    status: a.active ? 'online' : 'offline',
    active: a.active,
    lastActive: new Date().toISOString(),
    channels: a.channels,
    departments: a.departments,
    maxConcurrent: a.maxConcurrent,
    isAi: true,
  };
}

interface AiAgentsState {
  agents: AiAgentConfig[];
  upsert: (a: AiAgentConfig) => void;
  remove: (id: string) => void;
  setActive: (id: string, active: boolean) => void;
}

export const useAiAgentsStore = create<AiAgentsState>((set) => ({
  agents: load(),
  upsert: (a) => set((s) => {
    const agents = s.agents.some((x) => x.id === a.id) ? s.agents.map((x) => (x.id === a.id ? a : x)) : [...s.agents, a];
    save(agents);
    return { agents };
  }),
  remove: (id) => set((s) => {
    const agents = s.agents.filter((x) => x.id !== id);
    save(agents);
    return { agents };
  }),
  setActive: (id, active) => set((s) => {
    const agents = s.agents.map((x) => (x.id === id ? { ...x, active } : x));
    save(agents);
    return { agents };
  }),
}));

/** Keeps the AI agents in the team list (people first, then AI agents). */
function syncTeam(list: AiAgentConfig[]): void {
  useDataStore.setState((s) => ({ agents: [...s.agents.filter((a) => !a.isAi), ...list.map(asTeamMember)] }));
}
syncTeam(useAiAgentsStore.getState().agents);
useAiAgentsStore.subscribe((s, prev) => { if (s.agents !== prev.agents) syncTeam(s.agents); });

import { useMemo } from 'react';
import { useDataStore } from '@/store/useDataStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useAiQuestionsStore } from '@/store/useAiQuestionsStore';
import { useAIStore } from '@/store/useAIStore';

/**
 * «أسئلة تحتاج إجابة» for the signed-in staff member: whether their role holds
 * the permission, the accounts they are assigned to, and how many questions on
 * those accounts are waiting for an answer.
 */
export function useAiQuestionsAccess(): { allowed: boolean; channelIds: string[]; pending: number; pendingOn: (channelId: string) => number } {
  const agents = useDataStore((s) => s.agents);
  const roles = useDataStore((s) => s.roles);
  const currentUserId = useDataStore((s) => s.currentUserId);
  const authUser = useAuthStore((s) => s.user);
  const questions = useAiQuestionsStore((s) => s.questions);
  const enabledFor = useAiQuestionsStore((s) => s.enabledFor);
  const isEnabled = useAiQuestionsStore((s) => s.isEnabled);
  const aiOn = useAIStore((s) => s.settings.enabled);
  return useMemo(() => {
    const agent =
      (authUser?.agentId ? agents.find((a) => a.id === authUser.agentId) : undefined) ??
      (authUser && agents.find((a) => a.email === authUser.email)) ??
      agents.find((a) => a.id === currentUserId) ??
      null;
    const role = agent ? roles.find((r) => r.id === agent.roleId) : undefined;
    // Nothing to show while the assistant itself is off, or on accounts where the feature is off.
    const allowed = aiOn && !!role?.permissions.includes('ai.questions');
    const channelIds = allowed && agent ? agent.channels.filter((id) => isEnabled(id)) : [];
    const pendingOn = (channelId: string): number =>
      channelIds.includes(channelId) ? questions.filter((q) => q.status === 'pending' && q.channelId === channelId).length : 0;
    const pending = questions.filter((q) => q.status === 'pending' && channelIds.includes(q.channelId)).length;
    return { allowed, channelIds, pending, pendingOn };
  }, [agents, roles, currentUserId, authUser, questions, enabledFor, isEnabled, aiOn]);
}

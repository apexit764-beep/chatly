import { useMemo } from 'react';
import { useDataStore } from '@/store/useDataStore';
import { useAuthStore } from '@/store/useAuthStore';
import { canSeeNotification } from '@/utils/notifAudience';
import type { Notification } from '@/types';

/** The notifications the signed-in staff member may see (same agent lookup as `usePermission`). */
export function useVisibleNotifications(): Notification[] {
  const notifications = useDataStore((s) => s.notifications);
  const agents = useDataStore((s) => s.agents);
  const roles = useDataStore((s) => s.roles);
  const currentUserId = useDataStore((s) => s.currentUserId);
  const authUser = useAuthStore((s) => s.user);
  return useMemo(() => {
    const agent =
      (authUser?.agentId ? agents.find((a) => a.id === authUser.agentId) : undefined) ??
      (authUser && agents.find((a) => a.email === authUser.email)) ??
      agents.find((a) => a.id === currentUserId) ??
      null;
    return notifications.filter((n) => canSeeNotification(n, agent, roles));
  }, [notifications, agents, roles, currentUserId, authUser]);
}

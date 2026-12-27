import type { Agent, Notification, Role } from '@/types';

/**
 * Whether `agent` should see `n`. A notification with no audience is for everyone;
 * one with a permission needs a role that holds it, and one with a channel also
 * needs the agent to be assigned to that channel.
 */
export function canSeeNotification(n: Notification, agent: Agent | null, roles: Role[]): boolean {
  if (!n.audience) return true;
  if (!agent) return false;
  const role = roles.find((r) => r.id === agent.roleId);
  if (!role?.permissions.includes(n.audience.permission)) return false;
  return !n.audience.channelId || agent.channels.includes(n.audience.channelId);
}

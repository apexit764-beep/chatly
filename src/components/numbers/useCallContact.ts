import { usePermission } from '@/hooks/usePermission';
import { isLive, useNumbersStore } from '@/store/useNumbersStore';
import { useSoftphoneStore } from '@/store/useSoftphoneStore';

/** A saved phone as the dialer wants it: +digits. */
export const toE164 = (phone: string): string => `+${phone.replace(/\D/g, '')}`;

/**
 * «اتصال» next to a customer's phone (contacts, conversation): opens «لوحة الاتصال» with their number
 * filled in. null when this person can't call or the client has no number that can.
 */
export function useCallContact(): ((phone: string) => void) | null {
  const canUse = usePermission().has('numbers.use');
  const can = useNumbersStore((s) => s.numbers.some((n) => isLive(n) && n.caps.includes('voice')));
  const openPhone = useSoftphoneStore((s) => s.openPhone);
  if (!canUse || !can) return null;
  return (phone) => openPhone({ to: toE164(phone), tab: 'keypad' });
}

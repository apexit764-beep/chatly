import { useMemo } from 'react';
import { useDataStore } from '@/store/useDataStore';

const digits = (s: string): string => s.replace(/\D/g, '');

/** The saved contact behind a phone number, if there is one. */
export function useContactName(): (e164: string) => string | undefined {
  const contacts = useDataStore((s) => s.contacts);
  const byPhone = useMemo(() => new Map(contacts.filter((c) => digits(c.phone).length > 6).map((c) => [digits(c.phone), c.name])), [contacts]);
  return (e164) => byPhone.get(digits(e164));
}

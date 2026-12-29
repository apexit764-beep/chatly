import { Suspense, lazy, useEffect, useState } from 'react';
import { useSoftphoneStore } from '@/store/useSoftphoneStore';

// The phone's body lives with the numbers page; it loads the first time the phone opens.
const SoftphoneDrawer = lazy(() => import('@/pages/Numbers').then((m) => ({ default: m.SoftphoneDrawer })));

/**
 * The phone panel, mounted once for the whole app. It opens from «لوحة الاتصال» on the numbers page, any «اتصال»
 * button, or «اتصل بزميل» in the account menu; it stays mounted after the first open so it slides closed.
 */
export function SoftphoneHost(): JSX.Element | null {
  const open = useSoftphoneStore((s) => s.open);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { if (open) setLoaded(true); }, [open]);
  if (!loaded) return null;
  return <Suspense fallback={null}><SoftphoneDrawer /></Suspense>;
}

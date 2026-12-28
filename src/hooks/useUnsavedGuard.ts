import { useCallback, useContext, useEffect, useRef } from 'react';
import { UNSAFE_NavigationContext } from 'react-router-dom';
import { useConfirm } from '@components/ui';

type Push = (to: string | { pathname?: string }, state?: unknown, opts?: unknown) => void;

/**
 * Keeps half-done edits from vanishing: while `dirty`, leaving the page through the app (a link, the
 * sidebar, a button) asks first, and closing or reloading the browser tab shows the browser's own prompt.
 * The app runs on <BrowserRouter>, which has no `useBlocker`, so the router's push/replace are wrapped.
 * The browser's Back button isn't caught.
 *
 * `leave` asks the same question for moves inside the page (its tabs); `allow` lets the next move
 * through, for a save that navigates away.
 */
export function useUnsavedGuard(dirty: boolean): { leave: () => Promise<boolean>; allow: () => void } {
  const { navigator } = useContext(UNSAFE_NavigationContext);
  const { confirm } = useConfirm();
  const allowed = useRef(false);

  const leave = useCallback(
    () =>
      confirm({
        title: 'تعديلات غير محفوظة',
        message: 'عدّلت ولم تحفظ بعد. إذا خرجت الآن ستضيع هذه التعديلات.',
        variant: 'warning',
        confirmText: 'الخروج بدون حفظ',
        cancelText: 'البقاء هنا',
      }),
    [confirm],
  );

  useEffect(() => {
    if (!dirty) return;
    allowed.current = false;
    const nav = navigator as unknown as { push: Push; replace: Push };
    const { push, replace } = nav;
    const wrap = (go: Push): Push => (to, state, opts) => {
      const path = typeof to === 'string' ? to.split(/[?#]/)[0] : to.pathname;
      // The same page (its ?tab=… only) isn't leaving.
      if (allowed.current || !path || path === window.location.pathname) return go(to, state, opts);
      void leave().then((ok) => {
        if (!ok) return;
        allowed.current = true;
        go(to, state, opts);
      });
    };
    nav.push = wrap(push);
    nav.replace = wrap(replace);
    const onUnload = (e: BeforeUnloadEvent): void => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onUnload);
    return () => {
      nav.push = push;
      nav.replace = replace;
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [dirty, navigator, leave]);

  return { leave, allow: () => { allowed.current = true; } };
}

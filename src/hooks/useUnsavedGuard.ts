import { useCallback, useContext, useEffect, useRef } from 'react';
import { UNSAFE_NavigationContext, useLocation } from 'react-router-dom';
import { useConfirm } from '@components/ui';
import { setBackHandler } from '@/utils/backGuard';

type Push = (to: string | { pathname?: string; search?: string }, state?: unknown, opts?: unknown) => void;

const tabOf = (search = ''): string | null => new URLSearchParams(search).get('tab');
/** The router numbers its history entries; the difference between two is how far apart they are. */
const entry = (): number | undefined => (window.history.state as { idx?: number } | null)?.idx;

/**
 * Keeps half-done edits from vanishing: while `dirty`, leaving the page through the app (a link, the
 * sidebar, a button) or the browser's Back / Forward asks first, and closing or reloading the browser tab
 * shows the browser's own prompt. Another ?tab= of the same page counts as leaving: the form goes with it.
 * The app runs on <BrowserRouter>, which has no `useBlocker`, so the router's push/replace are wrapped. Back
 * can't be stopped, only undone: the browser has already moved, so it is sent back before the router sees it.
 *
 * `leave` asks the same question for moves inside the page (its tabs); `allow` lets the next move
 * through, for a save that navigates away.
 */
export function useUnsavedGuard(dirty: boolean): { leave: () => Promise<boolean>; allow: () => void } {
  const { navigator } = useContext(UNSAFE_NavigationContext);
  const { confirm } = useConfirm();
  const allowed = useRef(false);
  const location = useLocation();
  // Where the form is, for Back: by the time it is heard, the address is already the other page's.
  const here = useRef({ pathname: '', search: '', idx: entry() });
  useEffect(() => { here.current = { pathname: location.pathname, search: location.search, idx: entry() }; }, [location]);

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
    const leaves = (to: { pathname: string; search: string }): boolean => to.pathname !== here.current.pathname || tabOf(to.search) !== tabOf(here.current.search);
    const nav = navigator as unknown as { push: Push; replace: Push };
    const { push, replace } = nav;
    const wrap = (go: Push): Push => (to, state, opts) => {
      const target = new URL(typeof to === 'string' ? to : `${to.pathname ?? ''}${to.search ?? ''}`, window.location.href);
      if (allowed.current || !leaves(target)) return go(to, state, opts);
      void leave().then((ok) => {
        if (!ok) return;
        allowed.current = true;
        go(to, state, opts);
      });
    };
    nav.push = wrap(push);
    nav.replace = wrap(replace);
    let returning = false; // the browser is on its way back to this page
    let asking = false;
    const onPop = (e: PopStateEvent): void => {
      if (returning) {
        returning = false;
        e.stopImmediatePropagation();
        return;
      }
      const [from, to] = [here.current.idx, entry()];
      if (allowed.current || from === undefined || to === undefined || from === to || !leaves(window.location)) return;
      e.stopImmediatePropagation();
      returning = true;
      window.history.go(from - to);
      if (asking) return;
      asking = true;
      void leave().then((ok) => {
        asking = false;
        if (!ok) return;
        allowed.current = true;
        window.history.go(to - from);
      });
    };
    const stopBack = setBackHandler(onPop);
    const onUnload = (e: BeforeUnloadEvent): void => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onUnload);
    return () => {
      nav.push = push;
      nav.replace = replace;
      stopBack();
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [dirty, navigator, leave]);

  return { leave, allow: () => { allowed.current = true; } };
}

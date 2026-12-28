/**
 * First in line for the browser's Back / Forward. A window calls its popstate listeners in the order they
 * were added (capture makes no difference there), so this must be added before the router's: main.tsx
 * imports this file. `useUnsavedGuard` sets the handler while a form has unsaved edits.
 */
type Handler = (e: PopStateEvent) => void;
let handler: Handler | null = null;

window.addEventListener('popstate', (e) => handler?.(e));

export function setBackHandler(h: Handler): () => void {
  handler = h;
  return () => {
    if (handler === h) handler = null;
  };
}

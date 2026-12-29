import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// The project's own font sizes (tailwind.config.js → fontSize). Without them,
// tailwind-merge reads `text-body` / `text-small` as a text colour and drops
// `text-white` from the same element — primary buttons then showed dark text.
const twMerge = extendTailwindMerge({
  extend: { classGroups: { 'font-size': [{ text: ['display', 'h1', 'h2', 'h3', 'body', 'small'] }] } },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

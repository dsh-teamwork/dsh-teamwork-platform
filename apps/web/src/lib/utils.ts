import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * A person as a teammate names them: their name, else their handle. Never their email, which only they and their
 * team's admin read (ADR 0088).
 */
export function personName(p: { name?: string | null; handle: string }) {
  return p.name || `@${p.handle}`;
}

/** Whether a person is the one a search for `query` means, by name or handle. */
export function personMatches(p: { name?: string | null; handle: string }, query: string) {
  const q = query.trim().toLowerCase().replace(/^@/, '');
  return !q || [p.name, p.handle].some((v) => v?.toLowerCase().includes(q));
}

import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Tailwind classes joined, later ones winning, as the console's `cn` does. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

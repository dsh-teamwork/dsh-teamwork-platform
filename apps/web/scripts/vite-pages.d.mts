// The types of vite-pages.mjs, for the vite.config.ts files that load it.
import type { Plugin } from 'vite';

/** `legal`: this build publishes /privacy and /terms; LEGAL_DIR decides when it is left out. */
export function publicPages(options?: { legal?: boolean }): Plugin;
export function legalSources(): { privacy: string; terms: string } | null;

/**
 * An editor's unsaved knowledge text, kept in this browser until it is a version (pages/team/knowledge/document.tsx):
 * what survives a closed tab or a lost connection, read when the document opens again. It never leaves the browser.
 * Each tab keeps its own, so two tabs on one document never take each other's text: a tab picks up its own draft, and
 * another tab's only once that tab has not touched it for LIVE_FOR (a tab still editing saves its text within a
 * minute, so a draft that old was left behind).
 */

export type Draft = { base: number; text: string; at: number };

export const LIVE_FOR = 2 * 60_000;

/** This tab, for as long as the page is loaded. */
const TAB = Math.random().toString(36).slice(2);

const draftPrefix = (documentId: string) => `knowledge-draft:${documentId}:`;

/** The draft this tab may open with, and the key it was kept under: its own, or the newest one left behind. */
export function readDraft(documentId: string, now = Date.now(), tab = TAB): { draft: Draft; key: string } | null {
  try {
    let found: { draft: Draft; key: string } | null = null;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(draftPrefix(documentId))) continue;
      const draft = JSON.parse(localStorage.getItem(key) ?? 'null') as Draft | null;
      if (!draft || typeof draft.base !== 'number' || typeof draft.text !== 'string' || typeof draft.at !== 'number') continue;
      const mine = key === draftPrefix(documentId) + tab;
      if (!mine && now - draft.at < LIVE_FOR) continue;
      if (!found || draft.at > found.draft.at) found = { draft, key };
    }
    return found;
  } catch {
    return null;
  }
}

export function keepDraft(documentId: string, draft: Omit<Draft, 'at'>, now = Date.now(), tab = TAB) {
  try {
    localStorage.setItem(draftPrefix(documentId) + tab, JSON.stringify({ ...draft, at: now }));
  } catch {
    // A full or blocked storage keeps no draft; the version saved within the minute still keeps the text.
  }
}

/** Forgets this tab's draft, or, by its key, one it took over from a tab left behind. */
export function forgetDraft(documentId: string, key = draftPrefix(documentId) + TAB) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing kept, nothing to forget.
  }
}

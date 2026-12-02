import { describe, expect, it } from 'vitest';

import { PAGE_COVERS, PAGE_ICONS, pageCover, pageIcon } from '../page-art';

describe('page art', () => {
  it('has unique ids', () => {
    for (const ids of [PAGE_ICONS.map((i) => i.id), PAGE_COVERS.map((c) => c.id)]) expect(new Set(ids).size).toBe(ids.length);
  });

  // A stored id is the contract: dropping or renaming one blanks every page that chose it.
  it('keeps every published id', () => {
    expect(PAGE_ICONS.map((i) => i.id)).toEqual(expect.arrayContaining(['page', 'handbook', 'checklist', 'decision', 'roadmap', 'meeting', 'faq', 'policy', 'onboarding', 'release', 'incident', 'research', 'idea', 'glossary', 'metrics', 'process', 'architecture', 'customer', 'contract', 'schedule', 'archive', 'launch', 'team', 'strategy']));
    expect(PAGE_COVERS.map((c) => c.id)).toEqual(expect.arrayContaining(['tide', 'dawn', 'grove', 'harbor', 'aurora', 'paper']));
  });

  it('reads only its own prefix', () => {
    expect(pageIcon('tw:idea')?.id).toBe('idea');
    expect(pageIcon('💡')).toBeUndefined();
    expect(pageIcon('tw:retired')).toBeUndefined();
    expect(pageCover('tw:paper')).toEqual({ id: 'paper', tone: 'light' });
    expect(pageCover('cover.png')).toBeUndefined();
    expect(pageCover('idea')).toBeUndefined();
  });
});

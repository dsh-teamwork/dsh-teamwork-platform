import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { expect, it } from 'vitest';

import { PAGE_COVERS, PAGE_ICONS } from '@dsh-teamwork/shared/page-art';

import en from '../messages/en.json';
import zh from '../messages/zh-CN.json';

// A page names a cover by id; the console serves its artwork from public/, and a missing file is a blank band.
it('serves the artwork of every Teamwork cover', () => {
  for (const { id } of PAGE_COVERS) expect(existsSync(fileURLToPath(new URL(`../../public/knowledge-covers/${id}.svg`, import.meta.url))), id).toBe(true);
});

it('names every Teamwork icon and cover in each language', () => {
  for (const messages of [en, zh]) {
    const top = messages.team.knowledge.document.top;
    for (const { id } of PAGE_ICONS) expect(top.icon[id as keyof typeof top.icon], id).toBeTruthy();
    for (const { id } of PAGE_COVERS) expect(top.cover[id as keyof typeof top.cover], id).toBeTruthy();
  }
});

import { expect, it } from 'vitest';
import { actionCount, attentionLevel, isNew, sectionAttention, type TeamAttention } from './attention-rules';

const fresh = { count: 5, seen: null, through: '2026-12-17T10:00:00.000Z' };
const team: TeamAttention = {
  teamId: 'a',
  actions: { loops: 0, proposals: 1, joinRequests: 2 },
  fresh: { knowledgeMentions: fresh, knowledgeEdits: fresh, artifactShares: fresh },
  extensions: { notes: 1 },
};

it('keeps information local and counts only destinations available to this client, once', () => {
  expect(actionCount(team, ['knowledge', 'knowledge', 'artifacts', 'loops'])).toBe(1);
  expect(actionCount(team, ['members', 'notes', 'knowledge'])).toBe(4);
  expect(actionCount(undefined, ['members'])).toBe(0);
  expect(attentionLevel(sectionAttention(team, 'usage'))).toBe('none');
  expect(attentionLevel(sectionAttention(team, 'artifacts'))).toBe('info');
});

it("counts an edition's artifacts key as actions on the artifacts section, beside its shares", () => {
  const live = { ...team, extensions: { artifacts: 2 } };
  expect(sectionAttention(live, 'artifacts')).toEqual({ actions: 2, info: 5 });
  expect(attentionLevel(sectionAttention(live, 'artifacts'))).toBe('action');
  expect(actionCount(live, ['artifacts', 'artifacts'])).toBe(2);
});

it('reveals remaining updates after a decision without keeping a global badge', () => {
  expect(attentionLevel(sectionAttention(team, 'knowledge'))).toBe('action');
  const done = { ...team, actions: { ...team.actions, proposals: 0 } };
  expect(sectionAttention(done, 'knowledge')).toEqual({ actions: 0, info: 10 });
  expect(attentionLevel(sectionAttention(done, 'knowledge'))).toBe('info');
  expect(actionCount(done, ['knowledge', 'artifacts'])).toBe(0);
});

it('requires an actual event and a loaded mark, strictly before the event', () => {
  expect(isNew(undefined, null)).toBe(false);
  expect(isNew(fresh.through, undefined)).toBe(false);
  expect(isNew(fresh.through, null)).toBe(true);
  expect(isNew(fresh.through, fresh.through)).toBe(false);
  expect(isNew(fresh.through, '2026-12-17T09:59:59.999Z')).toBe(true);
});

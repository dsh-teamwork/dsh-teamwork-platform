import { describe, expect, it } from 'vitest';

import { columnKind, imageName, isCustomKey, NO_PROPERTIES, ownerMention, parseOwner, readProperties, writeProperties } from '../knowledge-properties';

describe("a knowledge document's properties", () => {
  const front = '---\n# who to ask\nowner: "@[Ada](u1)"\nreviewed: 2026-11-01\ntags: [deploys, ops]\n---\n\n';

  it('reads the ones it knows, a tag list or a line of tags', () => {
    expect(readProperties(front)).toEqual({ ...NO_PROPERTIES, owner: '@[Ada](u1)', tags: ['deploys', 'ops'], custom: [{ key: 'reviewed', value: '2026-11-01' }] });
    expect(readProperties('---\ntags: a, b\nstatus: draft\n---\n')?.tags).toEqual(['a', 'b']);
    expect(readProperties('')).toEqual(NO_PROPERTIES);
  });

  it('leaves front matter alone that is not a mapping', () => {
    expect(readProperties('---\n- a\n- b\n---\n')).toBeNull();
    expect(readProperties('---\nowner: [unclosed\n---\n')).toBeNull();
    expect(writeProperties('---\n- a\n---\n', { ...NO_PROPERTIES, status: 'x' })).toBe('---\n- a\n---\n');
  });

  it('changes only its own keys, keeping comments, order and the rest', () => {
    const out = writeProperties(front, { ...readProperties(front)!, status: 'current', tags: ['deploys'], summary: 'How we ship.' });
    expect(out).toBe('---\n# who to ask\nowner: "@[Ada](u1)"\nreviewed: 2026-11-01\ntags: [deploys]\nstatus: current\nsummary: How we ship.\n---\n\n');
    expect(readProperties(out)?.summary).toBe('How we ship.');
    // A list written as a block stays one while its tags stay the same.
    const block = '---\ntags:\n  - a\n  - b\n---\n';
    expect(writeProperties(block, { ...NO_PROPERTIES, tags: ['a', 'b'], status: 'draft' })).toBe('---\ntags:\n  - a\n  - b\nstatus: draft\n---\n');
  });

  it("keeps a page's icon and cover beside the rest", () => {
    const out = writeProperties(front, { ...readProperties(front)!, icon: '\u{1F680}', cover: 'color:indigo' });
    expect(out).toBe('---\n# who to ask\nowner: "@[Ada](u1)"\nreviewed: 2026-11-01\ntags: [deploys, ops]\nicon: \u{1F680}\ncover: color:indigo\n---\n\n');
    expect(readProperties(out)).toMatchObject({ icon: '\u{1F680}', cover: 'color:indigo' });
    expect(writeProperties(out, { ...readProperties(out)!, icon: '', cover: '' })).toBe(front);
  });

  it('adds front matter only for a property, and drops it with the last key', () => {
    expect(writeProperties('', NO_PROPERTIES)).toBe('');
    const made = writeProperties('', { ...NO_PROPERTIES, owner: ownerMention('u2', 'Bo [ops]') });
    expect(made).toBe('---\nowner: "@[Bo ops](u2)"\n---\n\n');
    expect(writeProperties(made, NO_PROPERTIES)).toBe('');
  });

  it('reads every other key as a custom property, in order, and leaves what is not one alone', () => {
    const fm = '---\nowner: x\nprice: 12.5\nregions: [east, north]\nphoto: [[shop.jpg]]\nquoted: "[[plan.png]]"\nmeta: {a: 1}\nknowledge: abc@3\nempty:\n---\n';
    expect(readProperties(fm)?.custom).toEqual([
      { key: 'price', value: '12.5' },
      { key: 'regions', value: ['east', 'north'] },
      { key: 'photo', value: '[[shop.jpg]]' },
      { key: 'quoted', value: '[[plan.png]]' },
      { key: 'empty', value: '' },
    ]);
  });

  it('writes custom properties as given: changed, added and removed, the rest as written', () => {
    const fm = '---\n# keep\nprice: 12\nphoto: "[[a.png]]"\nmeta: {a: 1}\n---\n';
    const props = readProperties(fm)!;
    const out = writeProperties(fm, { ...props, custom: [{ key: 'price', value: '15' }, { key: 'region', value: ['east'] }, { key: '\u8d1f\u8d23\u533a\u57df', value: '\u534e\u4e1c' }] });
    expect(out).toBe('---\n# keep\nprice: 15\nmeta: {a: 1}\nregion: [east]\n\u8d1f\u8d23\u533a\u57df: \u534e\u4e1c\n---\n');
    // Unchanged, it is not rewritten; emptied, it goes.
    expect(writeProperties(fm, props)).toBe(fm);
    expect(writeProperties(fm, { ...props, custom: [{ key: 'price', value: ' ' }, { key: 'photo', value: '[[a.png]]' }] })).toBe('---\n# keep\nphoto: "[[a.png]]"\nmeta: {a: 1}\n---\n');
  });

  it('takes a custom key only where it is a plain name of no known property', () => {
    expect(['price', '\u8d1f\u8d23\u533a\u57df', 'due date', 'a_b-c'].every(isCustomKey)).toBe(true);
    expect(['', 'Owner', 'tags', 'knowledge', 'a:b', ' x', 'x'.repeat(41)].some(isCustomKey)).toBe(false);
  });

  it('infers what a column holds from every value it has', () => {
    expect(columnKind(['2026-12-01', '', '2026-01-02 09:30'])).toBe('date');
    expect(columnKind(['12', '-3.5'])).toBe('number');
    expect(columnKind(['12', 'twelve'])).toBe('text');
    expect(columnKind(['@[Ada](u1)', '@[Bo](u2)'])).toBe('member');
    expect(columnKind(['[[a.png]]', '[[b.JPG]]'])).toBe('image');
    expect(columnKind(['[[a.png]]', '[[spec.pdf]]'])).toBe('text');
    expect(columnKind(['x', ['a', 'b']])).toBe('list');
    expect(columnKind(['', []])).toBe('text');
    expect(imageName('[[shop photo.webp]]')).toBe('shop photo.webp');
    expect(imageName('[[Pricing]]')).toBe('');
  });

  it('reads an owner as a mention of a member, or as plain text', () => {
    expect(parseOwner('@[Ada](u1)')).toEqual({ id: 'u1', name: 'Ada' });
    expect(parseOwner(' Ops team ')).toEqual({ id: '', name: 'Ops team' });
  });
});

describe('a line of a document as a list shows it', () => {
  it('reads mentions as names and links as their words', async () => {
    const { readableLine } = await import('../knowledge-format');
    const nameOf = (id: string) => (id === 'user1' ? 'ada@example.com' : null);
    expect(readableLine('Ask @[Ada](user1) or @[Bo](gone2) about [[Pricing#Tiers|tiers]] and ![[chart.png]].', nameOf)).toBe('Ask @ada@example.com or @Bo about tiers and chart.png.');
  });
});

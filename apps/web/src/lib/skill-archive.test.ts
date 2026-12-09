import { describe, expect, it } from 'vitest';
import { rooted, skillArchive, SkillPackError, unzip } from './skill-archive';

const encoder = new TextEncoder();

/** A zip of the files, each deflated or stored as named, with its central directory; a link where asked. */
async function zip(files: { path: string; text: string; deflate?: boolean; link?: boolean }[]) {
  const locals: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = encoder.encode(f.path);
    const plain = encoder.encode(f.text);
    const body = f.deflate ? new Uint8Array(await new Response(new Blob([plain]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()) : plain;
    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(8, f.deflate ? 8 : 0, true);
    lv.setUint32(18, body.length, true);
    lv.setUint32(22, plain.length, true);
    lv.setUint16(26, name.length, true);
    local.set(name, 30);
    const entry = new Uint8Array(46 + name.length);
    const cv = new DataView(entry.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(10, f.deflate ? 8 : 0, true);
    cv.setUint32(20, body.length, true);
    cv.setUint32(24, plain.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(38, (f.link ? 0o120777 : 0o100644) << 16, true);
    cv.setUint32(42, offset, true);
    entry.set(name, 46);
    locals.push(local, body);
    central.push(entry);
    offset += local.length + body.length;
  }
  const size = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, size, true);
  ev.setUint32(16, offset, true);
  return new Uint8Array(await new Blob([...locals, ...central, end] as BlobPart[]).arrayBuffer());
}

/** The files of a gzipped tar, by path. */
async function untar(blob: Blob) {
  const data = new Uint8Array(await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const decoder = new TextDecoder();
  const field = (at: number, len: number) => decoder.decode(data.subarray(at, at + len)).split('\0')[0]!;
  const out: Record<string, string> = {};
  for (let at = 0; at + 512 <= data.length && data[at] !== 0; ) {
    const sum = data.subarray(at, at + 512).reduce((n, b, i) => n + (i >= 148 && i < 156 ? 0x20 : b), 0);
    expect(parseInt(field(at + 148, 8), 8)).toBe(sum);
    const prefix = field(at + 345, 155);
    const size = parseInt(field(at + 124, 12), 8);
    out[(prefix ? `${prefix}/` : '') + field(at, 100)] = decoder.decode(data.subarray(at + 512, at + 512 + size));
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}

describe('packing a skill the server takes', () => {
  it('packs a zip of the folder at the skill’s root, leaving out what the system added', async () => {
    const bytes = await zip([
      { path: 'release-notes/SKILL.md', text: '---\nname: release-notes\ndescription: x\n---\n', deflate: true },
      { path: 'release-notes/scripts/collect.sh', text: 'git log --merges\n' },
      { path: '__MACOSX/release-notes/._SKILL.md', text: 'junk' },
    ]);
    const archive = await skillArchive(new File([bytes as BlobPart], 'release-notes.zip', { type: 'application/zip' }));
    expect(await untar(archive)).toEqual({ 'SKILL.md': '---\nname: release-notes\ndescription: x\n---\n', 'scripts/collect.sh': 'git log --merges\n' });
  });

  it('packs a picked folder, a long path in the prefix field', async () => {
    const deep = `${'a'.repeat(60)}/${'b'.repeat(60)}/notes.md`;
    const archive = await skillArchive([
      { path: 'notes/SKILL.md', bytes: encoder.encode('skill') },
      { path: `notes/${deep}`, bytes: encoder.encode('deep') },
    ]);
    expect(await untar(archive)).toEqual({ 'SKILL.md': 'skill', [deep]: 'deep' });
  });

  it('uploads a .tgz as it is', async () => {
    const file = new File(['x'], 'skill.tgz');
    expect(await skillArchive(file)).toBe(file);
  });

  it('refuses a link in a zip, and what is not a zip', async () => {
    await expect(unzip(await zip([{ path: 'SKILL.md', text: '/etc/passwd', link: true }]))).rejects.toEqual(new SkillPackError('unsafe_zip'));
    await expect(unzip(encoder.encode('not a zip'))).rejects.toEqual(new SkillPackError('invalid_zip'));
  });

  it('roots files only where SKILL.md is under every path’s folder', () => {
    expect(rooted([{ path: 'a/b/SKILL.md', bytes: new Uint8Array() }]).map((f) => f.path)).toEqual(['SKILL.md']);
    expect(rooted([{ path: 'a/x', bytes: new Uint8Array() }, { path: 'b/SKILL.md', bytes: new Uint8Array() }]).map((f) => f.path)).toEqual(['a/x', 'b/SKILL.md']);
  });
});

/**
 * A skill as the server takes it: a gzipped tar with `SKILL.md` at its root (`InspectSkill` in
 * `server/internal/team/skills.go`). A member may pick that archive, a `.zip` or the skill's folder; the last two are
 * packed here, in the browser, and the server checks the result as it checks any archive.
 */

/** One file of a skill, by its path inside the skill's folder. */
export interface SkillFile {
  path: string;
  bytes: Uint8Array;
}

/** Why a pick could not be packed: a zip this reader does not take, a link inside it, or more than the server takes. */
export class SkillPackError extends Error {
  constructor(readonly problem: 'invalid_zip' | 'unsafe_zip' | 'too_large') {
    super(problem);
    this.name = 'SkillPackError';
  }
}

/** What to upload for a picked file or folder: an archive as it is, anything else packed. */
export async function skillArchive(pick: File | SkillFile[]): Promise<Blob> {
  if (Array.isArray(pick)) return pack(pick);
  if (/\.zip$/i.test(pick.name) || pick.type === 'application/zip') return pack(await unzip(new Uint8Array(await pick.arrayBuffer())));
  return pick;
}

/** The files of a folder picked with `webkitdirectory`, each named inside the folder it was picked as. */
export async function folderFiles(files: Iterable<File>): Promise<SkillFile[]> {
  return Promise.all([...files].map(async (file) => ({ path: file.webkitRelativePath || file.name, bytes: new Uint8Array(await file.arrayBuffer()) })));
}

/** The files under a folder dropped on the page, each named from that folder down, the folder's own name first. */
export async function droppedFolder(entry: FileSystemDirectoryEntry): Promise<SkillFile[]> {
  const out: SkillFile[] = [];
  const walk = async (dir: FileSystemDirectoryEntry, prefix: string): Promise<void> => {
    const reader = dir.createReader();
    // readEntries answers in batches until it answers none.
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
      if (!batch.length) return;
      for (const entry of batch) {
        const path = `${prefix}/${entry.name}`;
        if (entry.isDirectory) await walk(entry as FileSystemDirectoryEntry, path);
        else {
          const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
          out.push({ path, bytes: new Uint8Array(await file.arrayBuffer()) });
        }
      }
    }
  };
  await walk(entry, entry.name);
  return out;
}

/**
 * The files rooted where the skill is: without a folder every path shares (a zip of the folder, or the folder
 * itself) when SKILL.md is under it, and without what an operating system adds to a folder or zip by itself.
 */
export function rooted(files: SkillFile[]): SkillFile[] {
  let kept = files.filter((f) => !/(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db)(\/|$)/.test(f.path));
  for (;;) {
    if (kept.some((f) => f.path === 'SKILL.md')) return kept;
    const top = kept[0]?.path.split('/')[0];
    if (!top || !kept.every((f) => f.path.startsWith(`${top}/`))) return kept;
    kept = kept.map((f) => ({ ...f, path: f.path.slice(top.length + 1) }));
  }
}

/** A gzipped ustar archive of the files, rooted where the skill is. */
async function pack(files: SkillFile[]): Promise<Blob> {
  const parts: Uint8Array[] = [];
  const encoder = new TextEncoder();
  for (const file of rooted(files)) {
    const header = new Uint8Array(512);
    const put = (text: string, at: number, len: number) => header.set(encoder.encode(text).subarray(0, len), at);
    const octal = (n: number, at: number, len: number) => put(n.toString(8).padStart(len - 1, '0'), at, len - 1);
    // A path past 100 bytes splits at a slash into the prefix field; the server refuses anything longer than 255.
    const name = encoder.encode(file.path);
    const cut = name.length > 100 ? file.path.lastIndexOf('/', 155) : -1;
    put(cut > 0 ? file.path.slice(cut + 1) : file.path, 0, 100);
    if (cut > 0) put(file.path.slice(0, cut), 345, 155);
    octal(0o644, 100, 8);
    octal(0, 108, 8);
    octal(0, 116, 8);
    octal(file.bytes.length, 124, 12);
    octal(0, 136, 12);
    header.fill(0x20, 148, 156);
    header[156] = 0x30;
    put('ustar\u000000', 257, 8);
    const sum = header.reduce((total, byte) => total + byte, 0);
    put(`${sum.toString(8).padStart(6, '0')}\u0000 `, 148, 8);
    parts.push(header, file.bytes, new Uint8Array((512 - (file.bytes.length % 512)) % 512));
  }
  parts.push(new Uint8Array(1024));
  const stream = new Blob(parts as BlobPart[]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Blob([await new Response(stream).arrayBuffer()], { type: 'application/gzip' });
}

/** The files in a zip, read from its central directory: stored or deflated entries, no links, no zip64. */
export async function unzip(data: Uint8Array): Promise<SkillFile[]> {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let end = -1;
  for (let i = data.length - 22; i >= Math.max(0, data.length - 22 - 65535); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new SkillPackError('invalid_zip');
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const decoder = new TextDecoder();
  const files: SkillFile[] = [];
  let expanded = 0;
  for (let n = 0; n < count; n++) {
    if (at + 46 > data.length || view.getUint32(at, true) !== 0x02014b50) throw new SkillPackError('invalid_zip');
    const method = view.getUint16(at + 10, true);
    const packed = view.getUint32(at + 20, true);
    expanded += view.getUint32(at + 24, true);
    // The server's own bound on a skill unpacked (MaxSkillExpanded), checked before anything is inflated.
    if (expanded > 20 * 1024 * 1024) throw new SkillPackError('too_large');
    const nameLength = view.getUint16(at + 28, true);
    const skip = nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    const kind = (view.getUint32(at + 38, true) >>> 16) & 0o170000;
    const local = view.getUint32(at + 42, true);
    const path = decoder.decode(data.subarray(at + 46, at + 46 + nameLength));
    at += 46 + skip;
    if (path.endsWith('/')) continue;
    if (kind === 0o120000) throw new SkillPackError('unsafe_zip');
    if (packed === 0xffffffff || local + 30 > data.length || view.getUint32(local, true) !== 0x04034b50) throw new SkillPackError('invalid_zip');
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const raw = data.subarray(start, start + packed);
    if (method === 0) files.push({ path, bytes: raw });
    else if (method === 8) {
      try {
        const stream = new Blob([raw as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
        if (bytes.length !== view.getUint32(at - 46 - skip + 24, true)) throw new SkillPackError('invalid_zip');
        files.push({ path, bytes });
      } catch {
        throw new SkillPackError('invalid_zip');
      }
    } else throw new SkillPackError('invalid_zip');
  }
  return files;
}

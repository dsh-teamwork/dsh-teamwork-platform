/** Inspect a selected archive locally before any bytes leave the browser. */
export interface PluginPreview {
  package: string;
  version: string;
  files: string[];
  sha256: string;
  size: number;
}

export type PluginArchiveProblem = 'invalid' | 'too_large' | 'expanded_too_large' | 'too_many_entries' | 'unsafe_path' | 'unsupported_entry' | 'sensitive_file' | 'credential' | 'invalid_manifest';

/** A local refusal that the upload dialog can word and attribute to one entry. */
export class PluginArchiveError extends Error {
  constructor(readonly problem: PluginArchiveProblem, readonly file?: string) {
    super(problem);
    this.name = 'PluginArchiveError';
  }
}

const invalid = () => new PluginArchiveError('invalid');
const privateContent = /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}/;

export async function inspectPluginArchive(file: File): Promise<PluginPreview> {
  if (file.size > 10 * 1024 * 1024) throw new PluginArchiveError('too_large');
  const reader = file.stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.length;
      if (size > 64 * 1024 * 1024) throw new PluginArchiveError('expanded_too_large');
      chunks.push(part.value);
    }
  } catch (error) {
    if (error instanceof PluginArchiveError) throw error;
    throw invalid();
  } finally {
    await reader.cancel();
  }
  const data = new Uint8Array(size);
  let cursor = 0;
  for (const chunk of chunks) {
    data.set(chunk, cursor);
    cursor += chunk.length;
  }
  const decoder = new TextDecoder();
  const text = (start: number, len: number) =>
    decoder.decode(data.subarray(start, start + len)).split('\0')[0];
  const files: string[] = [];
  const seen = new Set<string>();
  let manifest: { name?: unknown; version?: unknown } = {};
  for (let offset = 0; offset + 512 <= data.length; ) {
    if (data.subarray(offset, offset + 512).every((v) => v === 0)) {
      if (!data.subarray(offset).every((v) => v === 0)) throw invalid();
      break;
    }
    const prefix = text(offset + 345, 155);
    const name = (prefix ? `${prefix}/` : '') + text(offset, 100);
    const count = Number.parseInt(text(offset + 124, 12).trim(), 8);
    const type = text(offset + 156, 1);
    if (!Number.isFinite(count) || count < 0 || offset + 512 + count > data.length) throw invalid();
    if (seen.size >= 2000) throw new PluginArchiveError('too_many_entries');
    if (
      seen.has(name) ||
      !name.startsWith('package/') ||
      name.split('/').includes('..') ||
      name.includes('\\') ||
      name.includes(':')
    )
      throw new PluginArchiveError('unsafe_path', name);
    if (!['', '0', '5'].includes(type)) throw new PluginArchiveError('unsupported_entry', name);
    if (type === '5' && count !== 0) throw new PluginArchiveError('invalid', name);
    const base = name.split('/').at(-1)?.toLowerCase() ?? '';
    if (
      base === '.env' ||
      base.startsWith('.env.') ||
      ['.npmrc', '.netrc'].includes(base) ||
      base.startsWith('id_rsa') ||
      /\.(pem|key)$/.test(base) ||
      name.includes('/.aws/') ||
      name.includes('/.ssh/') ||
      name.includes('/.git/')
    )
      throw new PluginArchiveError('sensitive_file', name);
    seen.add(name);
    if (type !== '5') {
      files.push(name);
      const content = data.subarray(offset + 512, offset + 512 + count);
      if (privateContent.test(decoder.decode(content))) throw new PluginArchiveError('credential', name);
      if (name === 'package/package.json') {
        if (count > 65536) throw new PluginArchiveError('invalid_manifest', name);
        try {
          manifest = JSON.parse(decoder.decode(content)) as typeof manifest;
        } catch {
          throw new PluginArchiveError('invalid_manifest', name);
        }
      }
    }
    offset += 512 + Math.ceil(count / 512) * 512;
  }
  if (typeof manifest.name !== 'string' || !manifest.name || typeof manifest.version !== 'string' || !manifest.version)
    throw new PluginArchiveError('invalid_manifest', 'package/package.json');
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return {
    package: manifest.name,
    version: manifest.version,
    files,
    sha256: Array.from(new Uint8Array(digest), (v) => v.toString(16).padStart(2, '0')).join(''),
    size: file.size,
  };
}

import type { components, paths } from './api.gen';

/**
 * The console's calls to the server's API. A failure is an ApiError carrying
 * the stable code the server answered with, which a page words in its own
 * language; it never parses a sentence.
 */

export interface ApiIssue {
  path: Array<string | number>;
  message: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly scope?: string,
    readonly resetAt?: string,
    readonly issues: ApiIssue[] = [],
  ) {
    super(code);
    this.name = 'ApiError';
  }
}

async function checkResponse(response: Response) {
  if (!response.ok) {
    const error = (await response.json().catch(() => null)) as { error?: unknown; scope?: unknown; resetAt?: unknown; issues?: unknown } | null;
    const issues = Array.isArray(error?.issues)
      ? error.issues.flatMap((issue): ApiIssue[] => {
          if (!issue || typeof issue !== 'object') return [];
          const value = issue as { path?: unknown; message?: unknown };
          return Array.isArray(value.path) && value.path.every(part => typeof part === 'string' || typeof part === 'number') && typeof value.message === 'string'
            ? [{ path: value.path, message: value.message }]
            : [];
        })
      : [];
    throw new ApiError(response.status, typeof error?.error === 'string' ? error.error : 'unavailable',
      typeof error?.scope === 'string' ? error.scope : undefined,
      typeof error?.resetAt === 'string' && !Number.isNaN(Date.parse(error.resetAt)) ? error.resetAt : undefined, issues);
  }
}

export async function download(path: string, filename: string) {
  const response = await fetch(`/api/${path}`, { credentials: 'same-origin' });
  await checkResponse(response);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method: init.method ?? (init.body === undefined ? 'GET' : 'POST'),
    headers: init.body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    credentials: 'same-origin',
  });
  await checkResponse(response);
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}

/** The shapes api/openapi.yaml names, generated into api.gen.ts (`pnpm api:types`). */
export type Schemas = components['schemas'];
export type Session = Schemas['Session'];
export type PluginCode = Schemas['PluginCode'];

export type Team = Schemas['Team'];
export type TeamSummary = paths['/teams']['get']['responses'][200]['content']['application/json'][number];
export type Provider = Schemas['Provider'];
export type Invite = Schemas['Invite'];

/**
 * A configuration with its kind's data, as the server stores it: it fills a
 * preset's and a plugin's lists and texts, so they are never absent here
 * though a writer may leave them out. A preset's skills and MCP servers are
 * the exception: one saved before presets brought them has neither.
 */
type ConfigData = {
  model: Schemas['ModelData'];
  preset: Schemas['PresetData'] &
    Required<Pick<Schemas['PresetData'], 'description' | 'instructions' | 'outputDescription' | 'pluginDependencies' | 'requiredTools' | 'optionalTools' | 'systemPrompt'>>;
  plugin: Schemas['PluginData'] & Required<Pick<Schemas['PluginData'], 'providesTools' | 'description'>>;
  skill: Schemas['SkillData'] & Required<Pick<Schemas['SkillData'], 'files'>>;
  mcp: Required<Schemas['McpData']>;
};
export type ConfigOf<K extends keyof ConfigData> = Omit<Schemas['Config'], 'kind' | 'data'> & { kind: K; data: ConfigData[K] };
export type TeamConfig = ConfigOf<'model'> | ConfigOf<'preset'> | ConfigOf<'plugin'> | ConfigOf<'skill'> | ConfigOf<'mcp'>;

/** Raw private plugin package upload; the server derives the package identity and digest. */
export async function uploadPackage<T>(teamId:string,file:File):Promise<T>{
 const response=await fetch(`/api/teams/${encodeURIComponent(teamId)}/packages`,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/octet-stream'},body:file});
 await checkResponse(response);return response.json() as Promise<T>;
}

/** Uploads a skill's archive, a gzipped tar with SKILL.md at its root, which the server reads (`POST …/skill-archives`). */
export async function uploadSkillArchive(teamId: string, file: File): Promise<Schemas['SkillArchive']> {
  const response = await fetch(`/api/teams/${encodeURIComponent(teamId)}/skill-archives`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/octet-stream' }, body: file });
  await checkResponse(response);
  return (await response.json()) as Schemas['SkillArchive'];
}

/** Uploads the account's avatar, the picture itself (`PUT /api/profile/avatar`, ADR 0085). */
export async function uploadAvatar(picture: Blob): Promise<Schemas['Profile']> {
  const response = await fetch('/api/profile/avatar', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': picture.type || 'image/png' }, body: picture });
  await checkResponse(response);
  return (await response.json()) as Schemas['Profile'];
}

/** Uploads `picture` as the team's icon (`PUT /api/teams/{teamId}/icon/picture`, the bytes themselves; ADR 0086). */
export async function uploadTeamPicture(teamId: string, picture: Blob): Promise<Schemas['Team']> {
  const response = await fetch(`/api/teams/${encodeURIComponent(teamId)}/icon/picture`, { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': picture.type || 'image/png' }, body: picture });
  await checkResponse(response);
  return (await response.json()) as Schemas['Team'];
}

/**
 * Uploads one file to a knowledge document as the attachment `name`
 * (`POST …/documents/{id}/attachments`, multipart, part `file`). `created`
 * is false when the document already held the same bytes under that name.
 */
export async function uploadAttachment(teamId: string, documentId: string, file: Blob, name: string): Promise<{ attachment: Schemas['KnowledgeAttachment']; created: boolean }> {
  const form = new FormData();
  form.append('file', file, name);
  const response = await fetch(`/api/teams/${encodeURIComponent(teamId)}/knowledge/documents/${encodeURIComponent(documentId)}/attachments`, { method: 'POST', credentials: 'same-origin', body: form });
  await checkResponse(response);
  return { attachment: (await response.json()) as Schemas['KnowledgeAttachment'], created: response.status === 201 };
}

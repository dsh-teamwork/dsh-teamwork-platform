/**
 * The demonstration team the /docs screenshots show, built on a fresh server
 * through its public API alone, plus the stand-in model provider it calls.
 * The team, its people and every word of its content come from
 * content/{locale}.json; make.mjs drives the rest.
 */

import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';

export const PASSWORD = 'demo-password-1';
const DAY = 24 * 3600 * 1000;
const MODELS = ['deepseek-v4-pro', 'deepseek-v4-flash'];

/** One person against the server: keeps their cookies, or a plugin's Bearer. */
export class Api {
  constructor(base, name = 'anon') {
    this.base = base;
    this.name = name;
    this.cookies = new Map();
    this.bearer = null;
  }

  async call(method, path, body) {
    const headers = { origin: this.base, accept: 'application/json' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (this.cookies.size) headers.cookie = this.cookie();
    if (this.bearer) headers.authorization = `Bearer ${this.bearer}`;
    const res = await fetch(this.base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(';');
      const at = pair.indexOf('=');
      this.cookies.set(pair.slice(0, at), pair.slice(at + 1));
    }
    const text = await res.text();
    if (!res.ok) throw new Error(`${this.name} ${method} ${path} -> ${res.status} ${text.slice(0, 400)}`);
    return text ? JSON.parse(text) : null;
  }

  cookie() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  }

  get = (p) => this.call('GET', `/api${p}`);
  post = (p, b = {}) => this.call('POST', `/api${p}`, b);
  put = (p, b) => this.call('PUT', `/api${p}`, b);
  patch = (p, b) => this.call('PATCH', `/api${p}`, b);
  del = (p, b) => this.call('DELETE', `/api${p}`, b);
}

/** An OpenAI-compatible provider on loopback: a model list and a canned reply with its usage. */
export function startUpstream(port) {
  const server = createServer((req, res) => {
    if (req.method === 'GET' && req.url.endsWith('/models')) {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ object: 'list', data: MODELS.map((id) => ({ id, object: 'model', owned_by: 'deepseek' })) }));
    }
    if (req.method !== 'POST' || !req.url.endsWith('/chat/completions')) return res.writeHead(404).end();
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const input = JSON.parse(body || '{}');
      const text = 'Done. Here is a short summary of what changed and what to check next.';
      const prompt = 1200 + Math.floor(Math.random() * 9000);
      const completion = 200 + Math.floor(Math.random() * 1500);
      const usage = { prompt_tokens: prompt, completion_tokens: completion, total_tokens: prompt + completion, prompt_tokens_details: { cached_tokens: Math.floor(prompt * 0.6) } };
      if (input.stream) {
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        const chunk = (o) => res.write(`data: ${JSON.stringify({ id: 'c1', object: 'chat.completion.chunk', model: input.model, ...o })}\n\n`);
        chunk({ choices: [{ index: 0, delta: { role: 'assistant', content: text } }] });
        chunk({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] });
        chunk({ choices: [], usage });
        return res.end('data: [DONE]\n\n');
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ id: 'c1', object: 'chat.completion', model: input.model, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage }));
    });
  });
  return new Promise((ok, fail) => server.once('error', fail).listen(port, '127.0.0.1', () => ok(server)));
}

/** A DSH's sign-in for a person, through the same PKCE code the website hands a plugin. */
async function pluginToken(person, device) {
  const verifier = randomBytes(48).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const { code } = await person.post('/auth/plugin/code', { challenge });
  const dsh = new Api(person.base, `${person.name}-plugin`);
  dsh.bearer = (await dsh.post('/auth/plugin/token', { code, verifier, device })).token;
  return dsh;
}

/** One version of an artifact, published as the agent in a DSH session would. */
async function publishArtifact(agent, teamId, { title, note, html, artifactId, baseVersion, session, computer }) {
  const form = new FormData();
  // The computer's name goes in the body: a header cannot carry a name outside Latin-1.
  form.append('meta', JSON.stringify({ title, kind: 'html', note, sessionId: session, computer, ...(baseVersion ? { baseVersion } : {}) }));
  form.append('index.html', new Blob([html], { type: 'text/html' }), 'index.html');
  const path = artifactId ? `/api/teams/${teamId}/artifacts/${artifactId}/versions` : `/api/teams/${teamId}/artifacts`;
  const res = await fetch(agent.base + path, {
    method: 'POST',
    body: form,
    headers: { authorization: `Bearer ${agent.bearer}`, 'teamwork-actor': 'agent', 'teamwork-session': session },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`artifact ${path} -> ${res.status} ${text}`);
  return JSON.parse(text);
}

function reportHtml(team, { title, cards, extra = '' }) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><style>
body{font:15px/1.6 -apple-system,"Segoe UI",system-ui,sans-serif;margin:0;background:#f7f7fb;color:#1b1d2a}
main{max-width:760px;margin:0 auto;padding:40px 32px}h1{font-size:28px;margin:0 0 4px}p.sub{color:#667;margin:0 0 28px}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:28px}.card{background:#fff;border:1px solid #e4e4ee;border-radius:12px;padding:16px}
.card b{display:block;font-size:26px}.card span{color:#667;font-size:13px}h2{font-size:17px;margin:24px 0 8px}li{margin:4px 0}</style></head><body><main>
<h1>${title}</h1><p class="sub">${team} · ${new Date().toISOString().slice(0, 10)}</p>
<div class="grid">${cards.map(([n, l]) => `<div class="card"><b>${n}</b><span>${l}</span></div>`).join('')}</div>${extra}</main></body></html>`;
}

/** Seeds a server that has no account yet; returns what the shots need to find. */
export async function seed(base, locale, c, upstream) {
  const out = { locale, base, people: {} };
  const admin = new Api(base, 'admin');
  await admin.post('/auth/setup', { email: c.admin.email, password: PASSWORD });
  await admin.patch('/profile', { name: c.admin.name, locale });
  const teamId = (out.teamId = (await admin.post('/teams', { name: c.team })).id);
  out.people.admin = { ...c.admin, id: (await admin.get('/auth/session')).user.id, password: PASSWORD };

  // Members: an admin-made first password, then their own.
  const people = { admin };
  for (const m of c.members) {
    const made = await admin.post(`/teams/${teamId}/members`, { email: m.email });
    const p = new Api(base, m.key);
    await p.post('/auth/password/sign-in', { email: m.email, password: made.password });
    await p.post('/auth/password/change', { current: made.password, next: PASSWORD });
    await p.patch('/profile', { name: m.name, locale, handle: m.handle });
    people[m.key] = p;
    out.people[m.key] = { ...m, id: made.userId, password: PASSWORD };
  }
  const idOf = (key) => out.people[key].id;

  // The provider and its models, with reference rates.
  await admin.post(`/teams/${teamId}/providers`, { name: 'deepseek', baseUrl: `${upstream}/v1`, apiKey: 'sk-demo-0000' });
  const rates = { 'deepseek-v4-pro': ['2', '0.2', '0', '8'], 'deepseek-v4-flash': ['1', '0.1', '0', '2'] };
  for (const model of MODELS) {
    const cfg = await admin.post(`/teams/${teamId}/configs`, { kind: 'model', name: model, data: { provider: 'deepseek', model, contextWindow: 1000000, maxTokens: 64000, reasoningEfforts: ['high', 'max'] } });
    const [input, cacheRead, cacheWrite, output] = rates[model];
    await admin.put(`/teams/${teamId}/model-rates/${cfg.id}`, { revision: 0, basis: 'cost', input, cacheRead, cacheWrite, output });
  }

  // Starter presets, two recommended, and a pinned plugin.
  const starter = await admin.get(`/teams/${teamId}/starter`);
  for (const id of c.starter) {
    const s = starter.find((x) => x.id === id);
    if (!s) continue;
    const preset = await admin.post(`/teams/${teamId}/configs`, { kind: 'preset', name: s.name, data: s.data });
    if (id === 'writer' || id === 'knowledge-qa') await admin.put(`/teams/${teamId}/recommendations/${preset.id}`, { version: preset.version });
  }
  const kit = await admin.post(`/teams/${teamId}/configs`, { kind: 'plugin', name: 'Office Kit', data: { package: '@deepseek-ai/dsh-office-kit', version: '0.2.2-rc.2' } });
  await admin.put(`/teams/${teamId}/recommendations/${kit.id}`, { version: kit.version });

  // Knowledge: spaces, folders and documents; an edit by someone else and a proposal.
  const docs = {};
  out.spaces = [];
  for (const [i, spec] of c.spaces.entries()) {
    const space = await admin.post(`/teams/${teamId}/knowledge/spaces`, { name: spec.name });
    const folders = {};
    for (const f of spec.folders) folders[f] = (await admin.post(`/teams/${teamId}/knowledge/folders`, { spaceId: space.id, name: f })).id;
    for (const d of spec.docs) {
      const doc = await admin.post(`/teams/${teamId}/knowledge/documents`, { spaceId: space.id, title: d.title, text: d.text, ...(d.folder ? { folderId: folders[d.folder] } : {}) });
      docs[d.title] = { id: doc.id ?? doc.document?.id, text: d.text, spaceId: space.id };
    }
    // The first space's second folder holds its templates.
    if (i === 0) await admin.patch(`/teams/${teamId}/knowledge/spaces/${space.id}`, { templatesFolderId: folders[spec.folders[1]] });
    out.spaces.push(space.id);
  }
  out.docs = Object.fromEntries(Object.entries(docs).map(([k, v]) => [k, v.id]));
  const edited = docs[c.edit.doc];
  await admin.put(`/teams/${teamId}/knowledge/spaces/${edited.spaceId}/access`, { reading: 'team', readers: [], editors: [idOf('bo'), idOf('ana')] });
  await people.bo.post(`/teams/${teamId}/knowledge/documents/${edited.id}/versions`, { baseVersion: 1, text: edited.text + c.edit.text, note: c.edit.note });
  const proposed = docs[c.proposal.doc];
  await people.rui.post(`/teams/${teamId}/knowledge/documents/${proposed.id}/proposals`, { baseVersion: 1, text: proposed.text + c.proposal.text, note: c.proposal.note });

  // Loops, some of them answered.
  out.loops = {};
  for (const l of c.loops) {
    const body = { kind: l.kind, title: l.title, body: l.body, dueAt: new Date(Date.now() + l.dueDays * DAY).toISOString() };
    if (l.everyone) body.everyone = true;
    else body.to = l.to.map(idOf);
    if (l.doc) body.subject = { type: 'document', id: docs[l.doc].id };
    const loop = await people[l.from].post(`/teams/${teamId}/loops`, body);
    const loopId = loop.id ?? loop.loop?.id;
    out.loops[l.key] = loopId;
    for (const s of l.steps ?? []) await people[s.who].post(`/teams/${teamId}/loops/${loopId}/${s.action}`, s.body ? { body: s.body } : {});
  }

  // Artifacts, from the admin's agent on their computer: one with two versions, shared.
  const agent = await pluginToken(admin, c.computer);
  const a = c.artifact;
  const v1 = await publishArtifact(agent, teamId, { title: a.title, note: a.note1, session: 'ses-weekly', computer: c.computer, html: reportHtml(c.team, a.v1) });
  await publishArtifact(agent, teamId, { title: a.title, note: a.note2, artifactId: v1.id, baseVersion: 1, session: 'ses-weekly', computer: c.computer, html: reportHtml(c.team, a.v2) });
  await admin.put(`/teams/${teamId}/artifacts/${v1.id}/sharing`, { mode: 'team' });
  out.artifact = v1.id;
  for (const [i, other] of c.artifacts.entries()) {
    const made = await publishArtifact(agent, teamId, { title: other.title, note: '', session: `ses-${i}`, computer: c.computer, html: reportHtml(c.team, other) });
    if (i === 0) await admin.put(`/teams/${teamId}/artifacts/${made.id}/sharing`, { mode: 'team' });
  }

  // Usage: each member's DSH calls the team's models.
  const calls = { admin: 14, bo: 22, ana: 9, kai: 12, rui: 6 };
  for (const [key, person] of Object.entries(people)) {
    const dsh = key === 'admin' ? agent : await pluginToken(person, 'laptop');
    for (let i = 0; i < calls[key]; i++) {
      await dsh.call('POST', `/api/llm/teams/${teamId}/chat/completions`, { model: MODELS[i % 3 === 0 ? 0 : 1], messages: [{ role: 'user', content: 'Summarise the changes.' }] });
    }
  }

  // Budgets come after the usage: an enabled budget refuses a provider whose cost the server cannot bound.
  const budget = (scope, period, points) =>
    admin.put(`/teams/${teamId}/budgets`, { scope, subjectId: '', period, timezone: 'Asia/Shanghai', revision: 0, enabled: true, notify: 'admins', points, input: null, output: null, total: null });
  await budget('team', 'month', '200000');
  await budget('team', 'day', '20000');
  await budget('default_member', 'day', '3000');

  // A gateway key, and someone outside the team waiting for review. A password
  // server makes accounts only for a team, so the applicant's comes from a team deleted after.
  await admin.post(`/teams/${teamId}/gateway-keys`, { name: c.gatewayKey, expiresInDays: 90 });
  const side = await admin.post('/teams', { name: 'Northwind' });
  const made = await admin.post(`/teams/${side.id}/members`, { email: c.applicant.email });
  const applicant = new Api(base, 'applicant');
  await applicant.post('/auth/password/sign-in', { email: c.applicant.email, password: made.password });
  await applicant.post('/auth/password/change', { current: made.password, next: PASSWORD });
  await applicant.patch('/profile', { name: c.applicant.name, locale, handle: c.applicant.handle });
  await admin.del(`/teams/${side.id}`, { confirm: 'Northwind' });
  const invite = await people.bo.post(`/teams/${teamId}/invites`, {});
  await applicant.post('/invites/redeem', { token: invite.token });
  out.people.applicant = { ...c.applicant, password: PASSWORD };
  return out;
}

// Real credentials, one member and one corpus. Only DSH's event loop and approval UI are stand-ins.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const { BASE, PLUGIN, DSH_TEAMWORK_HOME: home } = process.env;
assert.match(BASE, /^http:\/\/localhost:\d+$/);
const load = name => import(pathToFileURL(join(PLUGIN, `lib/${name}.js`)));
const { TeamworkClient } = await load('client');
const { registerTeamTool, registerKnowledgeTool } = await load('knowledge-tool');
const { registerArtifactTool } = await load('artifact-tool');
const { registerLoopTool } = await load('loop-tool');
const { installSkillService } = await load('skill-service');
const { operations, policy } = JSON.parse(readFileSync(new URL('../../api/agent-operations.json', import.meta.url)));
const { knowledgeGuide } = await load('session-team');
assert.ok(knowledgeGuide('Core').includes(policy), 'Include the shared policy in native team sessions');
const cookies = new Map();
async function browser(path, body, method = body ? 'POST' : 'GET') {
  const r = await fetch(BASE + '/api/' + path, {
    method, headers: { Origin: BASE, Cookie: [...cookies.values()].join('; '), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  for (const c of r.headers.getSetCookie()) cookies.set(c.split('=')[0], c.split(';')[0]);
  assert.ok(r.ok, `${method} ${path}: ${r.status}`);
  const bodyText = await r.text();
  return bodyText && JSON.parse(bodyText);
}
await browser('auth/setup', { email: 'admin@example.com', password: 'correct horse battery' });
const { id: teamId, name } = await browser('teams', { name: 'Core' });
const kb = `teams/${teamId}/knowledge`;
const space = await browser(`${kb}/spaces`, { name: 'Handbook' });
const spaceId = space.id;
await browser(`${kb}/spaces/${spaceId}`, { edits: 'review' }, 'PATCH');
const query = 'Parity';
const docs = new Map();
for (let i = 0; i < 31; i++) {
  const title = `${query} ${i}`;
  const doc = await browser(`${kb}/documents`, { spaceId, title, text: `# ${title}\n`, note: 'Initial' });
  docs.set(doc.id, title);
}
const [documentId] = docs.keys();
const note = 'Test changes', text = '# Replacement\n', file = join(home, 'draft.md');
writeFileSync(file, text);

// Exercise the same code exchange used by the plugin's paste flow.
const client = new TeamworkClient(BASE, join(home, 'cache.json'));
const login = new URL(client.beginLogin());
await client.completeLogin((await browser('auth/plugin/code', { challenge: login.searchParams.get('challenge') })).code);
await client.sync();
const signal = new AbortController().signal;
let registry, message;
const agent = { id: 'test', session: { header: { id: 'test', cwd: home } }, status: 'idle',
  inbox: { nextStep: [], nextTurn: [] }, followup: m => { message = m; } };
const events = {};
const services = { approval: { overrideOf: () => 'ask' }, userQuestions: {
  ask: ({ questions: [q] }) => ({ answers: [{ id: q.id, selected: [q.intent.approve] }] }),
} };
const host = { agents: { get: () => agent }, get: key => services[key], effect: f => f() };
function installed(register, team = () => teamId) {
  let tool, gate;
  register({ ...host, on: (event, fn) => { if (event === 'tools/pre-execute') gate = fn; },
    tools: { register: t => { tool = t; } } }, { client, team });
  return async (name, input) => {
    assert.equal(tool.name, `teamwork_${name}`);
    if (gate) {
      const decision = await gate({ name: tool.name, arguments: input, agent, signal }, () => ({ kind: 'allow' }));
      assert.equal(decision.kind, 'allow');
    }
    return tool.execute(input, { agent, signal });
  };
}
const native = { team: installed(registerTeamTool), knowledge: installed(registerKnowledgeTool), artifact: installed(registerArtifactTool), loop: installed(registerLoopTool) };
const taskService = installSkillService({
  ...host, on: (event, fn) => { events[event] = fn; },
  tools: { include: tools => { registry = tools; } },
}, { directory: home, client, lookup: () => agent, ready: async () => {},
  scope: () => ({ accountId: 'test', epoch: 1, sessionId: agent.id, provider: 'local', model: 'demo', team: teamId, teams: [{ id: teamId, name }] }) });
await taskService.native(agent, 'Review our handbook', signal);
events['agent/inbox/claimed']({ agent, message, turn: 1 });
const step = await events['agent/pre-step']({ agent, messages: [message], turn: 1, signal }, () => ({ kind: 'allow', messages: [message] }));
assert.ok(step.messages.at(-1).content[0].text.includes(policy), 'Include the shared policy in an active Teamwork task');
const task = registry.get('teamwork_task', agent);
const toolStep = { agent, declares: t => t === task };
const taskPage = installed(registerArtifactTool, taskService.pageTeam);

// Real scoped CLI grant and MCP OAuth consent. No redirect is followed.
const redirect_uri = 'http://127.0.0.1:8123/callback', resource = `${BASE}/mcp`;
const { client_id } = await (await fetch(`${BASE}/oauth/register`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ client_name: 'Parity', redirect_uris: [redirect_uri], token_endpoint_auth_method: 'none' }),
})).json();
async function grants(access) {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const scope = { access, teams: [teamId] };
  const { code } = await browser('auth/plugin/code', { client: 'cli', challenge, ...scope });
  const { token } = await browser('auth/plugin/token', { code, verifier });
  writeFileSync(join(home, 'account.json'), JSON.stringify({ server: BASE, token }), { mode: 0o600 });
  const query = new URLSearchParams({ response_type: 'code', client_id, redirect_uri, resource,
    code_challenge: challenge, code_challenge_method: 'S256', scope: 'teamwork:read teamwork:write' });
  const { redirect } = await browser('oauth/authorize', { approve: true, query: query.toString(), ...scope });
  const response = await fetch(`${BASE}/oauth/token`, { method: 'POST', body: new URLSearchParams({
    client_id, redirect_uri, resource, grant_type: 'authorization_code', code_verifier: verifier,
    code: new URL(redirect).searchParams.get('code'),
  }) });
  assert.equal(response.status, 200);
  return (await response.json()).access_token;
}
let bearer = await grants('read');
async function mcp(name, args) {
  const response = await fetch(resource, { method: 'POST', headers: { Authorization: `Bearer ${bearer}`,
    'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: { teamId, ...args } } }) });
  assert.equal(response.status, 200);
  const { result, error } = await response.json();
  if (error || result.isError) throw Error(error?.message ?? result.content[0].text);
  return JSON.parse(result.content[0].text);
}
async function invoke(surface, op, args = {}, flags = []) {
  const action = operations[op][surface];
  if (surface === 'cli') {
    const teamFlags = op === 'team.status' ? [] : ['--team', teamId];
    const result = JSON.parse(execFileSync(process.execPath, [join(PLUGIN, 'cli/dist/teamwork.js'), ...action.split(' '),
      ...flags, ...teamFlags, '--json'], { stdio: 'pipe', cwd: home, env: { ...process.env, HOME: home, XDG_CONFIG_HOME: home } }));
    if (op !== 'team.status' && op !== 'loop.list') return result;
    assert.equal(result.teams.length, 1);
    const [team] = result.teams;
    return op === 'team.status' ? { ...team, teamId: team.id } : team;
  }
  if (surface === 'mcp') return mcp(action, args);
  if (surface === 'native' || action.includes('.')) {
    const [tool, verb] = action.split('.');
    const execute = surface === 'native' ? native[tool] : taskPage;
    const value = await execute(tool, { action: verb, ...args });
    return op === 'team.status' ? value.status : value;
  }
  const result = await task.execute({ action, ...args }, { agent, signal, toolStep });
  if (op === 'loop.list' || op === 'task.guide') return result;
  if (operations[op].access === 'read') return JSON.parse(result.text);
  if (op.startsWith('knowledge.')) assert.match(result.text, /for review/);
  return { ...result, url: result.text.match(/https?:\/\/\S+/)?.[0] };
}

function knowledge(surface, op, before) {
  const call = (args, flags) => invoke(surface, `knowledge.${op}`, args, flags);
  if (op === 'search') return call({ query, ...(before && { before }) }, [query, ...(before ? ['--before', before] : [])]);
  if (op === 'read') return call({ documentId, version: 1 }, [documentId, '--at', '1']);
  const title = `Draft ${surface}`;
  const create = surface === 'native' ? { title, space: space.name } : { title, spaceId };
  const target = op === 'create' ? ['--title', title, '--space', spaceId] : [documentId, '--base-version', '1'];
  return call({ ...(op === 'create' ? create : { documentId, baseVersion: 1 }), note,
    ...(surface === 'mcp' ? { text } : { content: text }) }, [...target, '--file', file, '--note', note]);
}

function check(surface, op, value) {
  for (const key of operations[op].result) {
    assert.notEqual(value[key], undefined, `${surface}: restore ${op}.${key} or update the contract`);
  }
  return value;
}
const surfaces = ['native', 'task', 'cli', 'mcp'];
async function status(access) {
  const team = await browser(`teams/${teamId}`);
  for (const surface of surfaces) {
    const value = check(surface, 'team.status', await invoke(surface, 'team.status'));
    assert.equal(value.teamId, teamId);
    assert.equal(value.access, surface === 'cli' || surface === 'mcp' ? access : 'write');
    assert.equal(value.role, team.role);
    assert.equal(value.edition, 'community');
    assert.deepEqual(value.capabilities, team.capabilities);
    assert.equal(value.capabilities.assistant, false);
  }
}

async function searchPages() {
  let baseline;
  for (const surface of surfaces) {
    const first = check(surface, 'knowledge.search', await knowledge(surface, 'search'));
    assert.ok(first.next);
    const last = check(surface, 'knowledge.search', await knowledge(surface, 'search', first.next));
    assert.equal(last.next, null);
    const pages = [first, last].map(page => {
      assert.equal(page.teamId, teamId);
      assert.equal(page.total, docs.size);
      return page.results.map(row => {
        const id = surface === 'native' ? row.documentId : row.id;
        assert.equal(row.title, docs.get(id));
        assert.equal(row.version, 1);
        assert.equal(row.url, `${BASE}/${kb}/${id}`);
        return id;
      });
    });
    assert.equal(pages.flat().length, docs.size);
    assert.deepEqual(new Set(pages.flat()), new Set(docs.keys()));
    baseline ??= pages;
    assert.deepEqual(pages, baseline, `${surface}: inconsistent search order or page boundary`);
  }
}

async function proposals() {
  const updates = new Set();
  for (const surface of surfaces) {
    for (const op of ['create', 'update']) {
      const result = check(surface, `knowledge.${op}`, await knowledge(surface, op));
      const id = result.url.split('/').at(-1);
      assert.equal(result.url, `${BASE}/${kb}/proposals/${id}`);
      const proposal = await browser(`${kb}/proposals/${id}`);
      assert.equal(proposal.state, 'pending');
      assert.equal(proposal.text, text);
      if (op === 'update') {
        assert.equal(proposal.documentId, documentId);
        updates.add(id);
      } else assert.equal(proposal.documentTitle, `Draft ${surface}`);
    }
  }
  assert.equal((await browser(`${kb}/documents/${documentId}`)).currentVersion, 1);
  assert.equal(updates.size, surfaces.length);
  // Read an actual historical version, not just a current version that happens to match.
  await browser(`${kb}/proposals/${[...updates][0]}/accept`, {});
  assert.equal((await browser(`${kb}/documents/${documentId}`)).currentVersion, 2);
  for (const surface of surfaces) {
    const doc = check(surface, 'knowledge.read', await knowledge(surface, 'read'));
    assert.equal(doc.teamId, teamId);
    assert.equal(doc.version, 1);
    assert.equal(doc.title, docs.get(documentId));
    assert.equal(doc.url, `${BASE}/${kb}/${documentId}?version=1`);
    assert.ok(doc.text.endsWith(`# ${doc.title}\n`));
  }
}

async function pages() {
  const meta = { kind: 'html', sessionId: agent.id, computer: 'test', note };
  const title = 'Latest forecast';
  const files = n => [{ path: 'index.html', bytes: Buffer.from(`<h1>Report ${n}</h1>`) }];
  const { id: artifactId } = await client.publishArtifact(teamId, { ...meta, title }, files(1), signal);
  await client.publishArtifact(teamId, { ...meta, artifactId, baseVersion: 1 }, files(2), signal);
  const url = `${BASE}/teams/${teamId}/artifacts/${artifactId}`;
  // A task must explicitly load a page guide before it can use the native page reader.
  assert.equal(taskService.pageTeam(agent, 'read'), undefined);
  check('task', 'task.guide', await invoke('task', 'task.guide', { guide: 'live-pages' }));
  assert.equal(taskService.pageTeam(agent, 'read'), teamId);
  for (const surface of surfaces) {
    for (const list of ['mine', 'shared']) {
      const page = check(surface, 'artifact.list', await invoke(surface, 'artifact.list', { list }, ['--list', list]));
      assert.equal(page.teamId, teamId);
      assert.equal(page.list, list);
      assert.equal(page.next, null);
      assert.equal(page.artifacts.length, list === 'mine' ? 1 : 0);
      for (const row of page.artifacts) {
        assert.equal(surface === 'native' ? row.artifactId : row.id, artifactId);
        assert.equal(surface === 'native' ? row.version : row.currentVersion, 2);
        assert.equal(row.title, title);
        assert.equal(row.url, url);
      }
    }
    const page = await invoke(surface, 'artifact.read', { artifactId }, [artifactId]);
    const external = surface === 'cli' || surface === 'mcp';
    const version = external ? page.currentVersion : page.version;
    check(surface, 'artifact.read', { ...page, version });
    assert.equal(external ? page.id : page.artifactId, artifactId);
    assert.equal(page.teamId, teamId);
    assert.equal(version, 2);
    assert.equal(page.title, title);
    assert.equal(page.url, url);
  }
  return { artifactId, artifactTitle: title, artifactVersion: 2 };
}

async function drafts() {
  const { userId } = await browser(`teams/${teamId}/members`, { email: 'reader@example.com' });
  const { handle } = (await browser(`teams/${teamId}`)).members.find(m => m.userId === userId);
  const expected = new Map();
  const base = `${BASE}/teams/${teamId}/loops`;
  await assert.rejects(invoke('mcp', 'loop.draft.request', { title: 'Invalid', body: 'Invalid', to: [handle, '@'] }), /to\[1\]/);
  for (const surface of surfaces) {
    const title = `Question ${surface}`;
    const draft = check(surface, 'loop.draft.request', await invoke(surface, 'loop.draft.request',
      { title, kind: 'ask', body: text.trim(), to: [`@${handle}`] },
      ['--kind', 'ask', '--title', title, '--file', file, '--to', handle]));
    if (surface === 'native' || surface === 'task') assert.match(draft.text, /Nothing was sent/);
    if (surface === 'cli') assert.equal(draft.sent, false);
    const id = draft.url.split('/').at(-1);
    assert.equal(draft.url, `${base}/drafts/${id}`);
    expected.set(draft.url, title);
  }
  assert.equal(expected.size, surfaces.length);
  for (const surface of ['cli', 'mcp']) {
    const page = check(surface, 'loop.draft.list', await invoke(surface, 'loop.draft.list'));
    assert.equal(page.url, base);
    assert.equal(page.drafts.length, surfaces.length);
    assert.deepEqual(new Map(page.drafts.map(d => [d.url, d.title])), expected);
    for (const draft of page.drafts) {
      assert.equal(draft.body, text.trim());
      assert.equal(draft.everyone, false);
      assert.deepEqual(draft.to.map(m => m.id), [userId]);
    }
  }
  // No agent action should turn a private draft into a sent loop.
  for (const surface of surfaces) for (const box of ['mine', 'archived']) {
    const page = await invoke(surface, 'loop.list', { box }, ['--box', box]);
    // These two handlers format lists as text instead of returning rows.
    if (surface === 'native' || surface === 'task') {
      assert.equal(page.text, 'No loops.');
      page.loops = page.text.match(/https?:\/\/\S+/g) ?? [];
    }
    assert.deepEqual(check(surface, 'loop.list', page).loops, []);
  }
  assert.deepEqual((await browser(`teams/${teamId}/loops?box=mine`)).loops, []);
}

await status('read');
await searchPages();
await assert.rejects(knowledge('cli', 'update'), err => JSON.parse(err.stdout).code === 'cli_forbidden');
await assert.rejects(knowledge('mcp', 'update'), err => JSON.parse(err.message).error === 'cli_forbidden');
bearer = await grants('write');
await status('write');
await proposals();

// Use a direct-edit space so the review fixture keeps its original policy.
const direct = await browser(`${kb}/spaces`, { name: 'Reports' });
const report = await browser(`${kb}/documents`, { spaceId: direct.id, title: 'Report', text: '---\nicon: "📰"\n---\nBody', note });
for (const surface of ['cli', 'mcp']) {
  const title = `Report via ${surface}`;
  const renamed = await invoke(surface, 'knowledge.rename', { documentId: report.id, title }, [report.id, '--title', title]);
  assert.equal(renamed.title, title);
  assert.equal(renamed.url, `${BASE}/teams/${teamId}/knowledge/${report.id}`);
  const saved = await browser(`${kb}/documents/${report.id}`);
  assert.equal(saved.title, title);
  assert.equal(saved.icon, '📰');
  assert.equal(saved.currentVersion, 1);
  assert.equal(saved.text, report.text);
}
const artifact = await pages();
await drafts();

// Compare UI reads with the agent's actual order after accepting version two.
const first = await knowledge('mcp', 'search');
assert.ok(first.next);
const last = await knowledge('mcp', 'search', first.next);
assert.equal(last.next, null);
const ordered = [...first.results, ...last.results].map(({ id, title }) => [id, title]);
assert.deepEqual(new Map(ordered), docs);
const fixture = { base: BASE, teamId, spaceId, query, docs: ordered, documentId, title: docs.get(documentId),
  version: 2, ...artifact, access: 'admin' };
const { panelParity } = await import(pathToFileURL(join(PLUGIN, 'tests/panel-parity.mjs')));
await panelParity({ ...fixture, client, signal });
function saveFixture(surface, grant) {
  writeFileSync(join(home, `${surface}.json`), JSON.stringify({ ...fixture, ...grant }), { mode: 0o600 });
}
saveFixture('web', { cookie: [...cookies.values()].join('; ') });
if (process.argv.includes('mobile')) {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const { code } = await browser('auth/plugin/code', { challenge, redirectUri: 'dshteamwork://sign-in' });
  const { token } = await browser('auth/plugin/token', { code, verifier });
  assert.ok(token);
  saveFixture('mobile', { token });
}

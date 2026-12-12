// OpenCode, a harness other than DSH, against a running Go server through
// the Teamwork CLI (docs/tech/harness-access.md): the CLI signs in on
// loopback, connects OpenCode in a home of its own, OpenCode calls a team
// model with a team gateway key its admin issued
// (docs/adr/0101-gateway-keys-belong-to-the-team.md) and sees
// the Teamwork skill, and the CLI does what the skill tells an agent to: read
// a document, propose a lesson, publish an artifact, and share and install a team skill and a team MCP server
// (docs/adr/0100-team-mcp-servers-are-templates.md). Run by opencode_test.go,
// which starts the server; $OPENCODE is the pinned binary and $DSH_TEAMWORK_CLI
// the CLI's build in the plugin's checkout.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const { BASE, OPENCODE, DSH_TEAMWORK_CLI } = process.env;

// The team's provider: streams one answer, with usage, to the team's key.
const seen = [];
const provider = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const request = JSON.parse(body);
    seen.push({ auth: req.headers.authorization, request });
    if (req.headers.authorization !== 'Bearer sk-opencode') return res.writeHead(401).end();
    const chunk = (o) => res.write(`data: ${JSON.stringify({ id: 'c1', object: 'chat.completion.chunk', created: 1, model: request.model, ...o })}\n\n`);
    res.setHeader('Content-Type', 'text/event-stream');
    chunk({ choices: [{ index: 0, delta: { role: 'assistant', content: 'pong from the team model' } }] });
    chunk({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] });
    chunk({ choices: [], usage: { prompt_tokens: 10, completion_tokens: 4, total_tokens: 14 } });
    res.end('data: [DONE]\n\n');
  });
});
await new Promise((resolve) => provider.listen(0, '127.0.0.1', resolve));
const providerURL = `http://127.0.0.1:${provider.address().port}`;

// A remote MCP server over Streamable HTTP that answers only its own bearer, and offers one tool.
const mcpSeen = [];
const mcp = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    mcpSeen.push(req.headers.authorization);
    if (req.headers.authorization !== 'Bearer mcp-secret') return res.writeHead(401).end();
    if (req.method !== 'POST') return res.writeHead(405).end();
    const message = JSON.parse(body);
    if (message.id === undefined) return res.writeHead(202).end();
    const result = message.method === 'initialize'
      ? { protocolVersion: message.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'stub-docs', version: '1.0.0' } }
      : message.method === 'tools/list'
        ? { tools: [{ name: 'lookup_runbook', description: 'Look up the team runbook.', inputSchema: { type: 'object', properties: {} } }] }
        : {};
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ jsonrpc: '2.0', id: message.id, result }));
  });
});
await new Promise((resolve) => mcp.listen(0, '127.0.0.1', resolve));
const mcpURL = `http://127.0.0.1:${mcp.address().port}/mcp`;

const cookies = new Map();
async function browser(path, body, method = body === undefined ? 'GET' : 'POST') {
  const cookie = [...cookies.values()].join('; ');
  const response = await fetch(`${BASE}/api/${path}`, {
    method,
    headers: { Origin: BASE, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  for (const set of response.headers.getSetCookie()) cookies.set(set.slice(0, set.indexOf('=')), set.split(';')[0]);
  const text = await response.text();
  if (!response.ok) throw new Error(`${path}: ${response.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

await browser('auth/setup', { email: 'admin@example.com', password: 'correct horse battery' });
const team = await browser('teams', { name: 'Core' });
await browser(`teams/${team.id}/providers`, { name: 'stub', baseUrl: providerURL, apiKey: 'sk-opencode' });
const model = await browser(`teams/${team.id}/configs`, { kind: 'model', name: 'Stub', data: { provider: 'stub', model: 'stub-model', contextWindow: 65536, maxTokens: 8192 } });
await browser(`teams/${team.id}/model-rates/${model.id}`, { revision: 0, basis: 'cost', input: '1', cacheRead: '0', cacheWrite: '0', output: '1' }, 'PUT');
const space = await browser(`teams/${team.id}/knowledge/spaces`, { name: 'Engineering' });
const doc = await browser(`teams/${team.id}/knowledge/documents`, { spaceId: space.id, title: 'Deploy checklist', text: '# Deploy checklist\n\nRun the migrations first.\n', note: '' });

// A home of its own: OpenCode's settings, the CLI's sign-in, and a PATH on
// which `opencode` is the pinned binary.
const home = mkdtempSync(join(tmpdir(), 'opencode-e2e-'));
const env = {
  ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), XDG_DATA_HOME: join(home, '.local', 'share'),
  XDG_CACHE_HOME: join(home, '.cache'), XDG_STATE_HOME: join(home, '.local', 'state'), PATH: `${dirname(OPENCODE)}:${process.env.PATH}`,
};
mkdirSync(env.XDG_CONFIG_HOME, { recursive: true });

/** Runs a command to its end; `onOutput` sees its output as it comes. */
function exec(command, args, { cwd = home, extraEnv = {}, onOutput } = {}) {
  return new Promise((resolve, reject) => {
    // OpenCode waits on an open stdin; the CLI does not ask for a pasted code without one.
    const child = spawn(command, args, { cwd, env: { ...env, ...extraEnv }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const take = (d) => { out += d; onOutput?.(out); };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('error', reject);
    child.on('exit', (code) => (code === 0 ? resolve(out) : reject(new Error(`${command} ${args.join(' ')} exited ${code}:\n${out}`))));
  });
}
const teamwork = async (...args) => JSON.parse(await exec('node', [DSH_TEAMWORK_CLI, ...args, '--json']));

// Sign in: the browser confirms on /plugin, and the code goes back to the
// CLI's loopback listener (ADR 0012), a code for the CLI (ADR 0097).
let confirmed;
await exec('node', [DSH_TEAMWORK_CLI, 'login', '--server', BASE], {
  onOutput: (out) => {
    const link = /(https?:\/\/\S+\/plugin\?\S+)/.exec(out)?.[1];
    if (!link || confirmed) return;
    const params = new URL(link).searchParams;
    assert.equal(params.get('client'), 'cli');
    confirmed = browser('auth/plugin/code', { challenge: params.get('challenge'), redirectUri: params.get('redirect_uri'), client: 'cli' })
      .then(({ code, returnTo }) => fetch(`${returnTo.url}?code=${encodeURIComponent(code)}`));
  },
});
assert.equal((await confirmed).status, 200);
const account = JSON.parse(readFileSync(join(env.XDG_CONFIG_HOME, 'dsh-teamwork', 'account.json'), 'utf8'));
const grants = await browser('grants');
assert.ok(grants.some((g) => g.client === 'cli'), `the devices page lists the CLI: ${JSON.stringify(grants)}`);

// Its sign-in never reaches the gateway, nor an admin route.
for (const [method, path] of [['POST', `llm/teams/${team.id}/chat/completions`], ['GET', `teams/${team.id}/gateway-keys`], ['GET', 'grants']]) {
  const r = await fetch(`${BASE}/api/${path}`, { method, headers: { Authorization: `Bearer ${account.token}`, 'Content-Type': 'application/json' }, body: method === 'POST' ? '{}' : undefined });
  assert.equal(r.status, 403, `${method} ${path}`);
  assert.equal((await r.json()).error, 'cli_forbidden');
}

// Connect: a dry run first, then the skill and the team's provider.
const status = await teamwork('status');
assert.deepEqual(status.teams.map((t) => t.id), [team.id]);
const planned = await teamwork('connect', '--target', 'opencode', '--team', team.id);
assert.equal(planned.applied, false);
assert.ok(!existsSync(join(env.XDG_CONFIG_HOME, 'opencode', 'opencode.json')));
const connected = await teamwork('connect', '--target', 'opencode', '--team', team.id, '--yes');
assert.equal(connected.applied, true);
const variable = connected.teams[0].keyVariable;
const settings = JSON.parse(readFileSync(join(env.XDG_CONFIG_HOME, 'opencode', 'opencode.json'), 'utf8'));
assert.deepEqual(settings.provider[`teamwork-${team.id}`].models[model.modelId].limit, { context: 65536, output: 8192 });

// OpenCode calls the team model with a gateway key, and lists the skill.
const key = await browser(`teams/${team.id}/gateway-keys`, { name: 'CI, OpenCode', expiresInDays: 1 });
// The same key lists the team's model ids, as a harness that asks OpenAI's /models does.
const keyModels = await (await fetch(`${BASE}/api/llm/teams/${team.id}/models`, { headers: { Authorization: `Bearer ${key.secret}` } })).json();
assert.deepEqual(keyModels.data.map((m) => m.id), [model.modelId], `models by key: ${JSON.stringify(keyModels)}`);
const work = mkdtempSync(join(tmpdir(), 'opencode-work-'));
const output = await exec(OPENCODE, ['run', '-m', `teamwork-${team.id}/${model.modelId}`, 'Say pong.'], { cwd: work, extraEnv: { [variable]: key.secret } });
assert.match(output, /pong from the team model/);
assert.ok(seen.length > 0 && seen.every((s) => s.auth === 'Bearer sk-opencode'), 'the provider saw only the team key');
assert.ok(seen.every((s) => s.request.max_tokens === undefined || s.request.max_tokens <= 8192), 'within the model limit');
assert.ok(seen.some((s) => JSON.stringify(s.request).includes('Use the team\'s shared knowledge')), 'OpenCode offered the Teamwork skill');
const stats = await browser(`teams/${team.id}/usage/stats`);
// The key's calls are the team's own line, no member's.
const byKey = stats.keys.find((k) => k.id === key.id);
assert.ok(byKey && byKey.calls === seen.length && byKey.name === 'CI, OpenCode', `usage by key: ${JSON.stringify(stats.keys)}`);
assert.equal(stats.members.length, 0, 'no member is charged for a key\'s calls');

// What the skill tells the agent to do: find, read, propose, publish.
const found = await teamwork('knowledge', 'search', 'migrations');
assert.equal(found.results[0]?.id, doc.id);
const read = await teamwork('knowledge', 'read', doc.id, '--team', team.id, '--at', '1');
assert.equal(read.version, 1);
const lesson = join(work, 'lesson.md');
writeFileSync(lesson, `${read.text}\nBack up the database before the migrations.\n`);
const proposal = await teamwork('knowledge', 'propose', doc.id, '--team', team.id, '--base-version', '1', '--file', lesson, '--note', 'Learned in a failed deploy');
const proposals = await browser(`teams/${team.id}/knowledge/proposals`);
assert.ok(proposals.proposals.some((p) => p.id === proposal.id), `the proposal reached the team: ${JSON.stringify(proposals)}`);
// A new document is proposed (ADR 0092): made at once where the space takes the agent's changes directly, and held
// for an editor where it reviews them.
const folder = await browser(`teams/${team.id}/knowledge/folders`, { spaceId: space.id, parentId: '', name: 'Runbooks' });
const added = await teamwork('knowledge', 'add', '--team', team.id, '--space', space.id, '--folder', folder.id, '--title', 'Rollbacks', '--file', lesson, '--note', 'Learned in a failed deploy');
assert.equal(added.state, 'accepted', `a direct space takes the new document: ${JSON.stringify(added)}`);
assert.equal(added.folderId, folder.id);
await browser(`teams/${team.id}/knowledge/spaces/${space.id}`, { edits: 'review' }, 'PATCH');
const held = await teamwork('knowledge', 'add', '--team', team.id, '--space', space.id, '--title', 'Restores', '--file', lesson, '--note', 'Learned in a failed deploy');
assert.equal(held.state, 'pending', `a reviewing space holds the new document: ${JSON.stringify(held)}`);
mkdirSync(join(work, 'report'));
writeFileSync(join(work, 'report', 'index.html'), '<!doctype html><title>Progress</title><p>Deployed.</p>');
const artifact = await teamwork('artifact', 'create', '--team', team.id, '--title', 'Progress', '--directory', join(work, 'report'));
const published = await browser(`teams/${team.id}/artifacts/${artifact.id}`);
assert.equal(published.sharing, 'private');

// A loop (docs/tech/loops.md): the CLI keeps a draft and sends nothing; its person sends it in the console, and the
// CLI reads what was sent as the agent's.
writeFileSync(join(work, 'ask.md'), 'Which region do we deploy to first?\n');
const drafted = await teamwork('loop', 'open', '--team', team.id, '--kind', 'ask', '--title', 'First region', '--file', join(work, 'ask.md'), '--everyone');
assert.equal(drafted.sent, false);
assert.equal(drafted.actor, 'agent');
assert.equal((await teamwork('loop', 'drafts', '--team', team.id)).drafts.length, 1);
const opened = await browser(`teams/${team.id}/loop-drafts/${drafted.id}/send`, {});
const mine = await teamwork('loop', 'list', '--team', team.id, '--box', 'mine');
assert.ok(mine.teams[0].loops.some((l) => l.id === opened.id), `the CLI lists the loop: ${JSON.stringify(mine)}`);
const loop = await teamwork('loop', 'read', opened.id, '--team', team.id);
assert.equal(loop.events[0].actor, 'agent');
assert.equal(loop.events[0].body, 'Which region do we deploy to first?');

// A team skill from a folder: the CLI packs and publishes it (ADR 0099), installs it into OpenCode, and OpenCode
// offers it to the model in its next session.
mkdirSync(join(work, 'release-notes'));
writeFileSync(join(work, 'release-notes', 'SKILL.md'), '---\nname: release-notes\ndescription: Write release notes from merged pull requests.\n---\nRead the merges, then write.\n');
const shared = await teamwork('skill', 'publish', join(work, 'release-notes'), '--team', team.id, '--name', 'Release notes');
assert.equal(shared.version, 1);
const listed = await teamwork('skill', 'list', '--team', team.id);
assert.deepEqual(listed.skills.map((s) => [s.id, s.installed]), [[shared.id, null]]);
await teamwork('skill', 'install', 'release-notes', '--team', team.id, '--target', 'opencode');
const installedSkill = join(env.XDG_CONFIG_HOME, 'opencode', 'skills', 'release-notes', 'SKILL.md');
assert.match(readFileSync(installedSkill, 'utf8'), /Read the merges/);
const before = seen.length;
await exec(OPENCODE, ['run', '-m', `teamwork-${team.id}/${model.modelId}`, 'Say pong.'], { cwd: work, extraEnv: { [variable]: key.secret } });
assert.ok(seen.slice(before).some((s) => JSON.stringify(s.request).includes('Write release notes from merged pull requests')), 'OpenCode offered the team skill');

// A team MCP server: the member publishes their own remote server from OpenCode's settings as a template, whose
// secret stays in an environment variable (ADR 0100); installed from the team, OpenCode reads the credential from
// the variable the CLI names, and offers the server's tool to the model.
const settingsFile = join(env.XDG_CONFIG_HOME, 'opencode', 'opencode.json');
const withOwn = JSON.parse(readFileSync(settingsFile, 'utf8'));
writeFileSync(settingsFile, JSON.stringify({ ...withOwn, mcp: { docs: { type: 'remote', url: mcpURL, headers: { Authorization: 'Bearer {env:DOCS_TOKEN}' }, oauth: false } } }));
const server = await teamwork('mcp', 'publish', 'docs', '--team', team.id, '--description', 'The team runbook');
assert.deepEqual(server.data.headers, { Authorization: 'Bearer ${credential:DOCS_TOKEN}' });
assert.ok(!JSON.stringify(server).includes('mcp-secret'));
writeFileSync(settingsFile, JSON.stringify(withOwn));
const mcpInstalled = await teamwork('mcp', 'install', 'docs', '--team', team.id, '--target', 'opencode');
const envPart = (id) => id.toUpperCase().replace(/[^A-Z0-9]/g, '_');
assert.deepEqual(mcpInstalled.variables, [`DSH_TEAMWORK_${envPart(team.id)}_MCP_${envPart(server.id)}_DOCS_TOKEN`]);
assert.ok(!readFileSync(settingsFile, 'utf8').includes('mcp-secret'));
const beforeMcp = seen.length;
await exec(OPENCODE, ['run', '-m', `teamwork-${team.id}/${model.modelId}`, 'Say pong.'], { cwd: work, extraEnv: { [variable]: key.secret, [mcpInstalled.variables[0]]: 'mcp-secret' } });
assert.ok(mcpSeen.includes('Bearer mcp-secret'), `the MCP server saw the member's credential: ${JSON.stringify(mcpSeen)}`);
assert.ok(seen.slice(beforeMcp).some((s) => JSON.stringify(s.request).includes('lookup_runbook')), 'OpenCode offered the team MCP server\'s tool');

// Undo: OpenCode's settings file, which the CLI created, the skill and the MCP server go.
await teamwork('disconnect', '--target', 'opencode', '--yes');
assert.ok(!existsSync(join(env.XDG_CONFIG_HOME, 'opencode', 'opencode.json')));
assert.ok(!existsSync(join(env.XDG_CONFIG_HOME, 'opencode', 'skills', 'teamwork')));
assert.ok(!existsSync(join(env.XDG_CONFIG_HOME, 'opencode', 'skills', 'release-notes')));
await teamwork('logout');
assert.equal((await fetch(`${BASE}/api/configs`, { headers: { Authorization: `Bearer ${account.token}` } })).status, 401);

// From another machine's browser: the page shows the code, pasted here.
await new Promise((resolve, reject) => {
  const child = spawn('node', [DSH_TEAMWORK_CLI, 'login', '--server', BASE, '--paste', '--json'], { cwd: home, env, stdio: ['pipe', 'pipe', 'pipe'] });
  let out = '', sent = false;
  const take = (d) => {
    out += d;
    const link = /(https?:\/\/\S+\/plugin\?\S+)/.exec(out)?.[1];
    if (!link || sent) return;
    sent = true;
    const params = new URL(link).searchParams;
    assert.equal(params.get('redirect_uri'), null);
    browser('auth/plugin/code', { challenge: params.get('challenge'), client: 'cli' })
      .then(({ code, returnTo }) => { assert.equal(returnTo, null); child.stdin.end(`${code}\n`); }, reject);
  };
  child.stdout.on('data', take);
  child.stderr.on('data', take);
  child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`login --paste exited ${code}:\n${out}`))));
});
assert.equal((await teamwork('status')).signedIn, true);
provider.close();
mcp.close();
console.log(`opencode e2e ok: the CLI signed in on loopback and by paste, connected OpenCode, ${seen.length} calls on one key, a proposal, an artifact, a team skill and a team MCP server`);

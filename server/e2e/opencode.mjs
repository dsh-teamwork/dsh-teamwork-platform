// OpenCode, a harness other than DSH, against a running Go server with a
// member's gateway key (docs/adr/0094-gateway-keys.md): the settings the
// console shows, written into a home of its own, and `opencode run` calling a
// team model through the gateway. Run by opencode_test.go, which starts the
// server; $OPENCODE is the pinned binary.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { BASE, OPENCODE } = process.env;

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
const key = await browser(`teams/${team.id}/gateway-keys`, { name: 'CI, OpenCode', expiresInDays: 1 });

// The settings the console offers for OpenCode: the team's gateway as an
// OpenAI-compatible provider, the key read from the environment, and each
// model's limits, without which OpenCode asks for 32000 output tokens.
const home = mkdtempSync(join(tmpdir(), 'opencode-e2e-'));
mkdirSync(join(home, '.config', 'opencode'), { recursive: true });
writeFileSync(join(home, '.config', 'opencode', 'opencode.json'), JSON.stringify({
  $schema: 'https://opencode.ai/config.json',
  provider: {
    teamwork: {
      npm: '@ai-sdk/openai-compatible',
      name: 'Teamwork · Core',
      options: { baseURL: `${BASE}/api/llm/teams/${team.id}`, apiKey: '{env:TEAMWORK_KEY}' },
      models: { [model.modelId]: { name: 'Stub', limit: { context: 65536, output: 8192 } } },
    },
  },
  model: `teamwork/${model.modelId}`,
}));
const work = mkdtempSync(join(tmpdir(), 'opencode-work-'));
const output = await new Promise((resolve, reject) => {
  const child = spawn(OPENCODE, ['run', 'Say pong.'], {
    cwd: work,
    env: { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), XDG_DATA_HOME: join(home, '.local', 'share'), XDG_CACHE_HOME: join(home, '.cache'), XDG_STATE_HOME: join(home, '.local', 'state'), TEAMWORK_KEY: key.secret },
    // OpenCode waits on an open stdin.
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (out += d));
  child.on('error', reject);
  child.on('exit', (code) => (code === 0 ? resolve(out) : reject(new Error(`opencode exited ${code}:\n${out}`))));
});
provider.close();

assert.match(output, /pong from the team model/);
assert.ok(seen.length > 0 && seen.every((s) => s.auth === 'Bearer sk-opencode'), 'the provider saw only the team key');
assert.ok(seen.every((s) => s.request.max_tokens === undefined || s.request.max_tokens <= 8192), 'within the model limit');
const stats = await browser(`teams/${team.id}/usage/stats`);
const byKey = stats.computers.find((c) => c.id === `key:${key.id}`);
assert.ok(byKey && byKey.calls === seen.length && byKey.name === 'CI, OpenCode', `usage by key: ${JSON.stringify(stats.computers)}`);
console.log(`opencode e2e ok: ${seen.length} calls through the gateway on one key`);

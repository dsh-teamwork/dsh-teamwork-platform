import { describe, expect, it } from 'vitest';

import { credentialsFor, parseHeaderLines, parsePasted, serverNameFrom, withoutSecrets } from './mcp-template';

describe('a pasted MCP server becomes a template', () => {
  it('drops a literal secret and names a credential in its place', () => {
    const pasted = parsePasted(JSON.stringify({ mcpServers: { 'Team Docs': { url: 'https://mcp.example.com/mcp', headers: { Authorization: 'Bearer sk-live-123', Accept: 'application/json' } } } }));
    expect(pasted).toEqual({
      serverName: 'team-docs',
      url: 'https://mcp.example.com/mcp',
      headers: { Authorization: 'Bearer ${credential:AUTHORIZATION}', Accept: 'application/json' },
      removed: 1,
    });
    expect(JSON.stringify(pasted)).not.toContain('sk-live-123');
  });

  it('reads OpenCode’s entry and refuses a local server', () => {
    expect(parsePasted('{"mcp":{"docs":{"type":"remote","url":"https://a.example/mcp"}}}')?.url).toBe('https://a.example/mcp');
    expect(parsePasted('{"mcpServers":{"fs":{"command":"npx","args":["fs"]}}}')).toBeNull();
    expect(parsePasted('not json')).toBeNull();
  });

  it('keeps references already written and names each credential once', () => {
    const { headers, removed } = withoutSecrets({ 'X-Api-Key': 'abc', 'X-Other': '${credential:X_API_KEY}' });
    expect(removed).toBe(1);
    expect(headers['X-Api-Key']).toBe('${credential:X_API_KEY_2}');
    expect(credentialsFor(headers, [{ ref: 'X_API_KEY', label: 'Key', help: 'From the portal' }])).toEqual([
      { ref: 'X_API_KEY_2', label: 'X_API_KEY_2', help: '' },
      { ref: 'X_API_KEY', label: 'Key', help: 'From the portal' },
    ]);
  });

  it('reads header lines', () => {
    expect(parseHeaderLines('Authorization: Bearer ${credential:T}\n\nbad line\nAccept: a:b')).toEqual({ Authorization: 'Bearer ${credential:T}', Accept: 'a:b' });
  });
});

it('a server name comes from the display name, else from the address host', () => {
  expect(serverNameFrom('Team Docs', 'https://x.example.com/mcp')).toBe('team-docs');
  expect(serverNameFrom('Ωμέγα', 'https://mcp.notion.com/mcp')).toBe('notion');
  expect(serverNameFrom('', 'https://api.githubcopilot.com/mcp/')).toBe('githubcopilot');
  expect(serverNameFrom('', 'http://localhost:8080/mcp')).toBe('localhost');
  expect(serverNameFrom('', 'not a url')).toBe('');
});

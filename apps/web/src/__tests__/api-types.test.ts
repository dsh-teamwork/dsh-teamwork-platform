import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import openapiTS, { astToString } from 'openapi-typescript';
import ts from 'typescript';
import { expect, it } from 'vitest';

// The console's types are generated from api/openapi.yaml; a change to the
// contract that was not regenerated fails here (`pnpm api:types`).
it('api.gen.ts is generated from the current api/openapi.yaml', async () => {
  const spec = new URL('../../../../api/openapi.yaml', import.meta.url);
  const fresh = astToString(await openapiTS(spec));
  const committed = readFileSync(fileURLToPath(new URL('../lib/api.gen.ts', import.meta.url)), 'utf8');
  expect(committed.slice(committed.indexOf('export'))).toBe(fresh.slice(fresh.indexOf('export')));
});

// Resolve the console's path templates, retaining literal segments and HTTP
// methods. An interpolated identifier only matches one OpenAPI parameter.
const normalize = (route: string) => route.replace(/\{[^}]+\}/g, ':');
function requests(file: string, source: string, routes: Set<string>) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const variables = new Map<string, string[]>();
  // The caller passes these prefixes to the rendering and query helpers.
  const team = 'teams/:';
  if (file.endsWith('knowledge-search.ts')) variables.set('base', [`${team}/knowledge`]);
  if (file.endsWith('artifacts-deleted.tsx')) variables.set('base', [`${team}/artifacts/:`]);
  if (file.endsWith('loops.tsx')) variables.set('path', [`${team}/loops/:`]);
  function expand(node: ts.Expression): string[] {
    if (ts.isStringLiteralLike(node)) return [node.text];
    if (ts.isIdentifier(node)) return variables.get(node.text) ?? [':'];
    if (ts.isConditionalExpression(node)) return [...expand(node.whenTrue), ...expand(node.whenFalse)];
    if (ts.isTemplateExpression(node)) {
      let values = [node.head.text];
      for (const part of node.templateSpans) {
        const pieces = expand(part.expression);
        values = values.flatMap(prefix => pieces.map(value => prefix + value + part.literal.text));
      }
      return values;
    }
    if (ts.isCallExpression(node)) {
      const name = node.expression.getText(tree);
      if (name === 'teamPath') return [team];
      if (name === 'artifactPath') return [`${team}/artifacts/:`];
      if (name === 'path' && file.endsWith('members.tsx')) return expand(node.arguments[0]).map(path => `${team}/${path}`);
    }
    return [':'];
  }
  function visit(node: ts.Node) {
    if (ts.isBlock(node)) {
      const previous = new Map(variables);
      ts.forEachChild(node, visit);
      variables.clear();
      previous.forEach((value, name) => variables.set(name, value));
      return;
    }
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && /^(base|path|teamPath|archived|at)$/.test(node.name.text)) {
      variables.set(node.name.text, expand(node.initializer));
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'confirmPermanent') {
      for (const path of expand(node.arguments[0])) routes.add(`DELETE /${path}`);
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && ['api', 'useApi', 'fetch'].includes(node.expression.text)) {
      const [path, options] = node.arguments;
      const props = options && ts.isObjectLiteralExpression(options) ? options.properties : [];
      const method = props.find(p => p.name?.getText(tree) === 'method');
      const methods = method && ts.isPropertyAssignment(method) ? expand(method.initializer) : [props.some(p => p.name?.getText(tree) === 'body') ? 'POST' : 'GET'];
      for (const verb of methods) for (const url of expand(path)) {
        routes.add(`${verb} /${url.split('?')[0].replace(/^\/api\//, '')}`);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
}

it('matches web operations against console calls and generated OpenAPI methods', () => {
  const sources = import.meta.glob<string>(['../pages/team/**/*.tsx', '../components/**/*.tsx', '../lib/{api,knowledge-search}.ts', '!**/*.test.*'], { query: '?raw', import: 'default', eager: true });
  const calls = new Set<string>();
  for (const [file, source] of Object.entries(sources)) requests(file, source, calls);
  const types = readFileSync(new URL('../lib/api.gen.ts', import.meta.url), 'utf8');
  const generated = ts.createSourceFile('api.gen.ts', types, ts.ScriptTarget.Latest, true);
  const methods = new Set<string>();
  for (const stmt of generated.statements) if (ts.isInterfaceDeclaration(stmt) && stmt.name.text === 'paths') {
    for (const route of stmt.members) if (ts.isPropertySignature(route) && ts.isStringLiteral(route.name) && route.type && ts.isTypeLiteralNode(route.type)) {
      for (const method of route.type.members) if (ts.isPropertySignature(method) && !method.questionToken) {
        methods.add(`${method.name.getText().toUpperCase()} ${route.name.text}`);
      }
    }
  }
  const { operations }: { operations: Record<string, { web: string; routes: string[] }> } = JSON.parse(readFileSync(new URL('../../../../api/agent-operations.json', import.meta.url), 'utf8'));
  for (const [id, op] of Object.entries(operations)) {
    if (op.web.startsWith('-')) {
      // Viewing a page does not open an editable file, and a send may prepare
      // a draft internally without offering the independent save-only action.
      if (!['artifact.open', 'artifact.edit', 'loop.draft.request', 'loop.draft.reply'].includes(id) && op.routes.length) {
        expect.soft(op.routes.every(r => calls.has(normalize(r))), `${id}: declare web support for the new console call`).toBe(false);
      }
      continue;
    }
    expect(op.web).toBe(id);
    // The web session reads its team directly; only plugin clients need the snapshot.
    for (const route of op.routes) {
      expect.soft(methods.has(route), `${id}: regenerate api.gen.ts for ${route}`).toBe(true);
      if (route === 'GET /configs' || route.endsWith('/attachments/{name}')) continue;
      expect.soft(calls.has(normalize(route)), `${id}: restore the web call to ${route} or update its web mapping`).toBe(true);
    }
  }
});

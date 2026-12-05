// Builds the package for hosts outside the console's Vite build, the DSH
// plugin first (docs/tech/knowledge.md, "Architecture"):
//
//   dist/index.js    ESM; React, its DOM and every npm dependency stay the
//                    host's to bundle; @dsh-teamwork/shared, which is not
//                    published, is compiled in; Mermaid is loaded only through
//                    `configureKnowledgeUI` or a dynamic import.
//   dist/format.js   The format and tree helpers alone (src/format.ts), with
//                    no editor, for a host that lists and links documents
//                    before it loads the editor.
//   dist/types/      The declarations, from tsconfig.build.json: the package's
//                    (knowledge-ui/src/index.d.ts) with the words they name,
//                    and @dsh-teamwork/shared's that they import.
//   dist/style.css   Tailwind's preflight, which the components are written
//                    against as the console loads it, its utilities for the
//                    classes the sources use,
//                    ProseMirror's and the editor's own rules and the
//                    variables of src/kui.css, every rule scoped to `.kui`.
//
// The console reads the sources directly and never runs this.
import { build } from 'esbuild';
import { compile } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';
import { transform } from 'lightningcss';
import postcss from 'postcss';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const dist = join(root, 'dist');
mkdirSync(dist, { recursive: true });

const external = [...Object.keys(pkg.dependencies), ...Object.keys(pkg.peerDependencies)]
  .filter((name) => name !== '@dsh-teamwork/shared')
  .flatMap((name) => [name, `${name}/*`]);
for (const entry of ['index', 'format']) await build({
  entryPoints: [join(root, 'src', `${entry}.ts`)],
  outfile: join(dist, `${entry}.js`),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2020',
  jsx: 'automatic',
  external,
  // A stylesheet import, an npm package's too, is dropped: dist/style.css holds every rule.
  plugins: [{
    name: 'no-css',
    setup(b) {
      b.onResolve({ filter: /\.css$/ }, (args) => ({ path: args.path, namespace: 'no-css' }));
      b.onLoad({ filter: /.*/, namespace: 'no-css' }, () => ({ contents: '', loader: 'empty' }));
    },
  }],
  legalComments: 'none',
  logLevel: 'warning',
});

rmSync(join(dist, 'types'), { recursive: true, force: true });
execFileSync(process.execPath, [createRequire(import.meta.url).resolve('typescript/bin/tsc'), '-p', join(root, 'tsconfig.build.json')], { stdio: 'inherit' });
// The declarations of @dsh-teamwork/shared, which is not published, come along beside the package's own, and every
// import of it names them by their path.
const types = join(dist, 'types');
cpSync(join(root, 'messages'), join(types, 'knowledge-ui', 'messages'), { recursive: true });
for (const dir of [join(types, 'knowledge-ui', 'src'), join(types, 'shared', 'src')]) {
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.d.ts'))) {
    const at = join(dir, file);
    const shared = relative(dir, join(types, 'shared', 'src')).split(sep).join('/') || '.';
    writeFileSync(at, readFileSync(at, 'utf8')
      .replace(/^import '[^']*\.css';\n/gm, '')
      .replace(/(['"])@dsh-teamwork\/shared\/([\w-]+)\1/g, (_, q, name) => `${q}${shared.startsWith('.') ? shared : `./${shared}`}/${name}${q}`));
  }
}

// The console's theme names, as apps/web/src/globals.css defines them, over the variables src/kui.css sets. A `dark:`
// utility follows the host's theme, the console's `.dark` or DeepSeek Harness's `data-ds-dark-theme`, as the console's
// own does, and not the system's: under a light DSH on a dark system, a cover would otherwise be dimmed.
const theme = `@import 'tailwindcss/theme.css' layer(theme);
@import 'tailwindcss/preflight.css' layer(base);
@import 'tailwindcss/utilities.css' layer(utilities);
@custom-variant dark (&:where(.dark *, [data-ds-dark-theme] *));
@theme inline {
  ${['background', 'foreground', 'card', 'card-foreground', 'popover', 'popover-foreground', 'muted', 'muted-foreground', 'primary',
    'primary-foreground', 'secondary', 'secondary-foreground', 'accent', 'accent-foreground', 'destructive', 'destructive-foreground',
    'brand', 'brand-foreground', 'signal', 'success', 'warning', 'border', 'input', 'ring'].map((n) => `--color-${n}: var(--${n});`).join('\n  ')}
  --radius-sm: calc(var(--radius) - 4px);
  --radius-md: calc(var(--radius) - 2px);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) + 4px);
}
`;
const compiler = await compile(theme, { base: root, onDependency() {} });
const candidates = new Scanner({ sources: [{ base: join(root, 'src'), pattern: '**/*.{ts,tsx}', negated: false }] }).scan();
// Milkdown's copy of ProseMirror's rules only imports the one beside its prose package.
const fromKit = createRequire(createRequire(import.meta.url).resolve('@milkdown/kit/prose/view/style/prosemirror.css'));
const prosemirror = readFileSync(fromKit.resolve('@milkdown/prose/view/style/prosemirror.css'), 'utf8');
const css = [readFileSync(join(root, 'src', 'kui.css'), 'utf8'), compiler.build(candidates), prosemirror, readFileSync(join(root, 'src', 'editor.css'), 'utf8')].join('\n');

// Every rule under `.kui`: `:root` and `.kui` itself become the scope, a dark rule is the scope under a dark ancestor,
// and the rest descend from it.
const tree = postcss.parse(css);
tree.walkRules((rule) => {
  if (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
  rule.selectors = rule.selectors.map((sel) => {
    // The page's own elements are the scope: preflight's resets of <html> and <body> are the box's.
    if (/^(:root|:host|html|body|\.kui)$/.test(sel)) return '.kui';
    if (sel.startsWith('.kui ')) return sel;
    // Dark is the console's `.dark` on <html>, or DeepSeek Harness's `data-ds-dark-theme` on <body>: an ancestor of the scope.
    if (sel.startsWith('.dark ')) return `:is(.dark, [data-ds-dark-theme]) .kui ${sel.slice(6)}`;
    return `.kui ${sel}`;
  });
});
const { code } = transform({ filename: 'style.css', code: Buffer.from(tree.toString()), minify: true, targets: { chrome: 100 << 16, safari: 15 << 16, firefox: 100 << 16 } });
writeFileSync(join(dist, 'style.css'), code);
console.log(`dist/index.js, dist/format.js, dist/types, dist/style.css (${(code.length / 1024).toFixed(1)} KiB)`);

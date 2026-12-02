// Bundle the API for production:
//   dist/server.mjs      <- src/index.ts
//   dist/media-sync.mjs  <- src/cli/media-sync.ts
//   dist/drizzle/        <- SQL migrations (resolved next to the bundle at runtime)
//   dist/data/catalog.json, dist/data/catalog-grid.json
// Workspace packages (@beatmatcher/*) are bundled; every npm dependency listed in
// package.json "dependencies" stays external (installed in node_modules at runtime).
import { cp, mkdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');
const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const external = Object.keys(pkg.dependencies ?? {}).filter(
  (name) => !name.startsWith('@beatmatcher/'),
);

await rm(dist, { recursive: true, force: true });

const result = await build({
  absWorkingDir: root,
  entryPoints: {
    server: 'src/index.ts',
    'media-sync': 'src/cli/media-sync.ts',
  },
  outdir: dist,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node26',
  sourcemap: true,
  external,
  // Lets CommonJS code that may end up bundled call `require` inside an ES module.
  banner: {
    js: "import { createRequire as __bmCreateRequire } from 'node:module'; const require = __bmCreateRequire(import.meta.url);",
  },
  legalComments: 'none',
  metafile: true,
  logLevel: 'warning',
});

await cp(path.join(root, 'drizzle'), path.join(dist, 'drizzle'), { recursive: true });
await mkdir(path.join(dist, 'data'), { recursive: true });
for (const file of ['catalog.json', 'catalog-grid.json']) {
  await cp(path.join(root, 'data', file), path.join(dist, 'data', file));
}

for (const [file, output] of Object.entries(result.metafile.outputs)) {
  if (file.endsWith('.mjs')) {
    console.info(`${path.relative(root, file)}  ${(output.bytes / 1024).toFixed(1)} KiB`);
  }
}
console.info(`external: ${external.join(', ')}`);

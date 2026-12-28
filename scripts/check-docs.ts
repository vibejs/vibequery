import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Type-checks the ts and vibe examples of the README and the docs, as files of the gallery.
const folder = 'examples/gallery/.docs';
rmSync(folder, { recursive: true, force: true });
mkdirSync(folder);
writeFileSync(join(folder, 'App.vibe'), '<template><p>App</p></template>\n');
writeFileSync(
  join(folder, 'tsconfig.json'),
  JSON.stringify({ extends: '../tsconfig.json', include: ['*', '../docs-globals.d.ts'] }),
);

let count = 0;
for (const document of ['README.md', ...readdirSync('docs').map((file) => join('docs', file))]) {
  const examples = readFileSync(document, 'utf8').matchAll(/```(ts|vibe)\n([\s\S]*?)```/g);
  for (const [, extension, code = ''] of examples) {
    count += 1;
    const name = document.replaceAll(/\W+/g, '-');
    writeFileSync(join(folder, `${name}-${count}.${extension}`), code);
  }
}
if (count === 0) throw new Error('The documentation has no examples to check.');

execFileSync('pnpm', ['exec', 'tsc', '-b', '.docs', '--runExternalCode'], {
  cwd: 'examples/gallery',
  stdio: 'inherit',
});
console.log(`Type-checked ${count} documentation examples.`);

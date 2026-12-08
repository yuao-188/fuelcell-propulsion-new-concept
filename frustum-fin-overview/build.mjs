import { build } from 'vite';
import { mkdtemp, cp, copyFile, mkdir, rm, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import react from '@vitejs/plugin-react';

const root = import.meta.dirname;
const output = await mkdtemp(join(tmpdir(), 'fin-view-'));
const entry = join(root, 'index.html');
const oldHtml = await readFile(entry, 'utf8').catch(error => {
  if (error.code === 'ENOENT') return '';
  throw error;
});
function generatedBundles(html) {
  return [...html.matchAll(/(?:src|href)="\.\/(assets\/index[\w.-]+\.(?:js|css))"/g)].map(match => match[1]);
}
try {
  await build({
    configFile: false, root, base: './', publicDir: false,
    plugins: [react()],
    build: { outDir: output, emptyOutDir: false, rolldownOptions: { input: join(root, 'index.source.html') } }
  });
  await mkdir(join(root, 'assets'), { recursive: true });
  await cp(join(output, 'assets'), join(root, 'assets'), { recursive: true });
  await copyFile(join(output, 'index.source.html'), entry);
  const current = new Set(generatedBundles(await readFile(entry, 'utf8')));
  for (const old of generatedBundles(oldHtml)) {
    if (!current.has(old)) await rm(join(root, old), {force:true});
  }
} finally {
  await rm(output, { recursive: true, force: true });
}

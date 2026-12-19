import { build } from 'esbuild'
import fs from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
await fs.mkdir('dist', { recursive: true })
await build({
  absWorkingDir: process.cwd(),
  entryPoints: ['app.jsx'],
  bundle: true,
  external: ['./cover.webp'],
  outfile: 'dist/app.js',
  minify: true,
  target: 'es2020',
  legalComments: 'external',
  define: { 'process.env.NODE_ENV': '"production"' },
})
for (const file of ['mini.png', 'midi.png', 'maxi.png', 'cover.webp'])
  await fs.copyFile('assets/' + file, 'dist/' + file)
await fs.copyFile('LICENSE', 'dist/BOOKCARS-LICENSE.txt')
await fs.writeFile(
  'dist/index.html',
  '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Tripdesk | Car hire</title><link rel="stylesheet" href="app.css"></head><body><div id="root"></div><script src="app.js"></script></body></html>',
)
await fs.writeFile(
  'dist/online.html',
  (await fs.readFile('dist/index.html', 'utf8')).replace(
    '<html lang=',
    '<html data-mode="server" lang=',
  ),
)

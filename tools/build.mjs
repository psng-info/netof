// Bundles everything into one self-contained dist/index.html
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
const make = async () => {
  const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, write: false, format: 'iife', target: 'es2022',
    loader: { '.bin': 'base64', '.png': 'dataurl' }, legalComments: 'none',
    plugins: [{ name: 'b64', setup(b) { b.onLoad({ filter: /\.bin$/ }, a => ({ contents: readFileSync(a.path).toString('base64'), loader: 'text' })); } }] });
  const font = 'data:font/woff2;base64,' + readFileSync('node_modules/@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff2').toString('base64');
  const css = readFileSync('src/style.css', 'utf8').replace('FONT', font);
  const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script');
  const html = readFileSync('src/index.html', 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
  mkdirSync('dist', { recursive: true }); writeFileSync('dist/index.html', html);
  if (existsSync('CNAME')) copyFileSync('CNAME', 'dist/CNAME');
  return html;
};
console.log('dist/index.html', ((await make()).length / 1024).toFixed(0), 'KB');
if (process.argv.includes('--serve')) createServer(async (q, s) => {
  try { const h = await make(); s.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); s.end(h); }
  catch (e) { s.writeHead(500); s.end(String(e)); }
}).listen(4178, '127.0.0.1', () => console.log('http://localhost:4178'));

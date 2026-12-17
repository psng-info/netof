// Bundles everything into one self-contained dist/index.html (or dist/team.html with --team)
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
const make = async (team = false) => {
  const r = await build({
    entryPoints: ['src/main.js'], bundle: true, minify: true, write: false, format: 'iife', target: 'es2022',
    define: { __TEAM__: JSON.stringify(team) },
    loader: { '.bin': 'base64', '.png': 'dataurl', '.webp': 'dataurl' }, legalComments: 'none',
    plugins: [
      { name: 'b64', setup(b) { b.onLoad({ filter: /\.bin$/ }, a => ({ contents: readFileSync(a.path).toString('base64'), loader: 'text' })); } },
      { name: 'team-gate', setup(b) { if (!team) {
        b.onResolve({ filter: /team\.(webp|json)$/ }, a => ({ path: a.path, namespace: 'team-stub' }));
        b.onLoad({ filter: /team\.webp$/, namespace: 'team-stub' }, () => ({ contents: 'export default "";', loader: 'js' }));
        b.onLoad({ filter: /team\.json$/, namespace: 'team-stub' }, () => ({ contents: 'export default [];', loader: 'js' }));
      } } },
    ],
  });
  const fontPath = 'node_modules/@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff2';
  const font = 'data:font/woff2;base64,' + readFileSync(fontPath).toString('base64');
  const rawCss = readFileSync('src/style.css', 'utf8');
  const rawHtml = readFileSync('src/index.html', 'utf8');
  const jsRaw = r.outputFiles[0].text;
  const html = rawHtml.replace('/*CSS*/', () => rawCss.replace('FONT', font)).replace('/*JS*/', () => jsRaw.replaceAll('</script', '<\\/script'));
  mkdirSync('dist', { recursive: true });
  writeFileSync(team ? 'dist/team.html' : 'dist/index.html', html);
  if (!team && existsSync('CNAME')) copyFileSync('CNAME', 'dist/CNAME');
  if (team && existsSync('../psng-app/public')) {
    const outDir = '../psng-app/public/netof';
    mkdirSync(outDir, { recursive: true });
    copyFileSync(fontPath, `${outDir}/bebas.woff2`);
    writeFileSync(`${outDir}/app.css`, rawCss.replace('FONT', './bebas.woff2'));
    writeFileSync(`${outDir}/app.js`, jsRaw);
    writeFileSync(`${outDir}/index.html`, rawHtml.replace('<style>/*CSS*/</style>', '<link rel="stylesheet" href="./app.css">').replace('<script>/*JS*/</script>', '<script src="./app.js" defer></script>'));
  }
  return html;
};
const serve = process.argv.includes('--serve'), teamOnly = process.argv.includes('--team');
if (serve) {
  console.log('dist/index.html', ((await make(false)).length / 1024).toFixed(0), 'KB');
  createServer(async (q, s) => {
    try {
      const h = await make(q.url.startsWith('/team'));
      s.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      s.end(h);
    } catch (e) { s.writeHead(500); s.end(String(e)); }
  }).listen(4178, '127.0.0.1', () => console.log('http://localhost:4178'));
} else {
  console.log(teamOnly ? 'dist/team.html' : 'dist/index.html', ((await make(teamOnly)).length / 1024).toFixed(0), 'KB');
}

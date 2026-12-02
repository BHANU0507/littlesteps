// Serves Swagger UI for the LittleSteps API at http://localhost:8787
// (works offline: Swagger UI comes from node_modules, not a CDN).
// Run: npm run docs:api   (rebuilds docs/api/openapi.json first)
import http from 'http';
import fs from 'fs';
import path from 'path';

const PORT = Number(process.env.PORT ?? 8787);
const docs = path.resolve('docs/api');
const swagger = path.resolve('node_modules/swagger-ui-dist');
const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.map': 'application/json' };

http.createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
  const [base, rel] = url.startsWith('/swagger-ui/') ? [swagger, url.slice('/swagger-ui/'.length)] : [docs, url === '/' ? 'index.html' : url.slice(1)];
  const file = path.resolve(base, rel);
  if (!file.startsWith(base) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); return res.end('Not found');
  }
  res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`LittleSteps API docs → http://localhost:${PORT}`));

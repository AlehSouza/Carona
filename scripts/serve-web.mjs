// Serve a versão web exportada do passageiro ou do motorista na rede local.
// Uso: node scripts/serve-web.mjs <passenger|driver> [porta]
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const app = process.argv[2];
if (app !== 'passenger' && app !== 'driver') throw new Error('Informe "passenger" ou "driver".');
const port = Number(process.argv[3] ?? (app === 'passenger' ? 8081 : 8082));
const root = fileURLToPath(new URL(`../apps/${app}/dist`, import.meta.url));
if (!existsSync(path.join(root, 'index.html'))) throw new Error(`Rode antes: npm run export:web -w @carona/${app}`);

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.svg': 'image/svg+xml' };
const zipped = new Map();

http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
  let file = path.join(root, path.normalize(pathname));
  // Rotas do app (sem arquivo correspondente) abrem a página principal.
  if (!file.startsWith(root + path.sep) || !existsSync(file) || !statSync(file).isFile()) {
    if (path.extname(pathname)) { res.writeHead(404); res.end(); return; }
    file = path.join(root, 'index.html');
  }
  const type = TYPES[path.extname(file)] ?? 'application/octet-stream';
  const headers = { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': file.includes(`${path.sep}_expo${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache' };
  if (/javascript|html|json|css/.test(type) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) {
    const key = `${file}:${statSync(file).mtimeMs}`;
    if (!zipped.has(key)) zipped.set(key, gzipSync(readFileSync(file)));
    res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip' });
    res.end(zipped.get(key));
    return;
  }
  res.writeHead(200, headers);
  createReadStream(file).pipe(res);
}).listen(port, '0.0.0.0', () => console.log(`${app}: http://localhost:${port}`));

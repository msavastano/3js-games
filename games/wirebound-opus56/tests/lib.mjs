// Shared test helpers: a tiny static server and a headless browser with software WebGL.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium, devices } = createRequire(import.meta.url)('playwright');
export { devices };
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };

export function serve() {
  const srv = http.createServer((q, r) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': MIME[path.extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r);
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${srv.address().port}/`, close: () => srv.close() })));
}

export async function browser() { return chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); }

/** Opens a page that records every error. Uses a local copy of three when one is installed. */
export async function open(b, url, ctx = {}) {
  const c = await b.newContext({ viewport: { width: 1280, height: 720 }, ignoreHTTPSErrors: true, ...ctx }), page = await c.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push('page: ' + (e.stack ?? e.message)));
  page.on('console', (m) => { if (m.type() === 'error' || /THREE\.|shader/i.test(m.text())) errors.push(`${m.type()}: ${m.text()}`); });
  page.on('requestfailed', (q) => errors.push('request failed: ' + q.url()));
  let local = null; try { local = path.dirname(path.dirname(createRequire(import.meta.url).resolve('three'))); } catch { /* use the CDN */ }
  if (local) await page.route('https://cdn.jsdelivr.net/npm/three@*/**', (rt) => rt.fulfill({ path: path.join(local, new URL(rt.request().url()).pathname.replace(/^\/npm\/three@[^/]+\//, '')), contentType: 'text/javascript' }));
  await page.goto(url);
  return { page, errors, context: c };
}

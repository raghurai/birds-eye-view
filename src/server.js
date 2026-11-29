import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crawl } from './crawler.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const UI = path.join(here, '..', 'ui', 'index.html');

const jobs = new Map();
let nextId = 1;

function send(res, code, body, type) {
  res.writeHead(code, { 'Content-Type': type || 'application/json', 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 1e5) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch (e) { resolve({}); } });
  });
}

export function startServer(port) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');

    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      return send(res, 200, fs.readFileSync(UI, 'utf8'), 'text/html; charset=utf-8');
    }

    if (req.method === 'POST' && url.pathname === '/api/scan') {
      const body = await readBody(req);
      let target;
      try { target = new URL(String(body.url || '')); } catch (e) { return send(res, 400, { error: 'That doesn’t look like a link. Include http:// or https://' }); }
      if (!/^https?:$/.test(target.protocol)) return send(res, 400, { error: 'Only http and https links are supported.' });
      if (/(^|\.)figma\.com$/i.test(target.hostname)) {
        return send(res, 400, { error: 'Figma isn’t supported. Paste a link to a working prototype instead: a Claude artifact, a Cursor app on localhost, or a Lovable, v0, Bolt or Vercel preview.' });
      }
      const id = String(nextId++);
      const job = { id, status: 'running', log: [], result: null, error: null };
      jobs.set(id, job);
      crawl(target.href, {
        maxStates: Math.min(Number(body.maxStates) || 25, 60),
        onProgress: (p) => { job.log.push(p.text); if (job.log.length > 200) job.log.shift(); job.last = p; }
      }).then((r) => { job.result = r; job.status = 'done'; })
        .catch((e) => { job.error = String(e && e.message || e); job.status = 'error'; });
      return send(res, 200, { id });
    }

    const m = url.pathname.match(/^\/api\/job\/(\d+)$/);
    if (req.method === 'GET' && m) {
      const job = jobs.get(m[1]);
      if (!job) return send(res, 404, { error: 'No such scan' });
      return send(res, 200, { status: job.status, last: job.last || null, log: job.log.slice(-6), result: job.status === 'done' ? job.result : null, error: job.error });
    }

    send(res, 404, { error: 'Not found' });
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

// Serves two sample prototypes for trying Bird’s eye view:
//   http://localhost:5173       a simple checkout (plain HTML buttons, hash routes)
//   http://localhost:5173/app   an AI-style app (clickable divs, client-side routes, a modal)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const html = (res, file) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(fs.readFileSync(path.join(here, file))); };
const json = (res, body) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };

http.createServer((req, res) => {
  if (req.url.startsWith('/api/recommendations')) return json(res, { items: ['Canvas tote', 'Wool socks'] });
  if (req.url.startsWith('/api/projects')) return json(res, { items: ['Website redesign', 'Q1 launch'] });
  if (req.url.startsWith('/api/metrics')) return json(res, { kpis: [{ label: 'Active users', value: '12,480' }, { label: 'Revenue', value: '$84.2k' }, { label: 'Churn', value: '2.1%' }, { label: 'NPS', value: '46' }] });
  if (req.url === '/dashboard' || req.url.startsWith('/dashboard/')) return html(res, 'dashboard.html');
  if (req.url === '/app' || req.url.startsWith('/app/')) return html(res, 'app.html');
  html(res, 'index.html');
}).listen(5173, '127.0.0.1', () => console.log('Sample prototypes for Bird’s eye view at http://localhost:5173 and http://localhost:5173/app'));

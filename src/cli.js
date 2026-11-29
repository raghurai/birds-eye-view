#!/usr/bin/env node
import { exec } from 'node:child_process';
import { startServer } from './server.js';

const arg = process.argv[2];
const port = Number(process.env.PORT) || 4317;

await startServer(port);
const ui = 'http://localhost:' + port + (arg ? '/?url=' + encodeURIComponent(arg) : '');
console.log('\n  Bird’s eye view is running at ' + ui + '\n  Press Ctrl+C to stop.\n');

const opener = process.platform === 'win32' ? 'start "" ' : process.platform === 'darwin' ? 'open ' : 'xdg-open ';
exec(opener + '"' + ui + '"', () => {});

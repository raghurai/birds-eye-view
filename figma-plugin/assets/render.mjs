// Renders the Figma Community icon (128×128) and cover (1920×960).
// Run from the repo root: node figma-plugin/assets/render.mjs
import { chromium } from 'playwright';

const LOGO = (s, w) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"><path d="M5 6.5c2.3-2.2 4.7-2.2 7 0c2.3-2.2 4.7-2.2 7 0"/><path d="M2.5 15s3.6-5 9.5-5 9.5 5 9.5 5-3.6 5-9.5 5-9.5-5-9.5-5z"/><circle cx="12" cy="15" r="2.3"/></svg>`;
const CSS = `<style>body{margin:0;font-family:-apple-system,'SF Pro Display','Segoe UI Variable Display','Segoe UI',Inter,system-ui,sans-serif;color:#1D1D1F}</style>`;

const icon = `${CSS}<div style="width:128px;height:128px;background:#1D1D1F;display:grid;place-items:center">${LOGO(84, 1.9)}</div>`;

const card = (x, y, t, start) => `<div style="position:absolute;left:${x}px;top:${y}px;width:220px;height:150px;background:#fff;border:1px solid #D2D2D7;border-radius:14px;box-shadow:0 2px 8px rgba(0,0,0,.06);overflow:hidden">
  <div style="height:92px;background:#F5F5F7;border-bottom:1px solid #E5E5EA;padding:14px;box-sizing:border-box"><div style="width:110px;height:10px;border-radius:5px;background:#1D1D1F"></div><div style="width:150px;height:7px;border-radius:4px;background:#C7C7CC;margin-top:10px"></div><div style="width:60px;height:16px;border-radius:5px;background:#1D1D1F;margin-top:12px"></div></div>
  <div style="padding:14px;font-size:17px;font-weight:600">${t}</div>
  ${start ? '<div style="position:absolute;top:10px;right:10px;font-size:12px;font-weight:600;color:#fff;background:#1D1D1F;padding:2px 8px;border-radius:6px">Start</div>' : ''}</div>`;
const ghost = (x, y, k, t) => `<div style="position:absolute;left:${x}px;top:${y}px;width:220px;height:100px;box-sizing:border-box;border:2px dashed #C93400;background:#FFF8F3;border-radius:14px;padding:14px"><div style="font-size:13px;font-weight:700;color:#8A2400">+ Missing · ${k}</div><div style="font-size:17px;font-weight:600;margin-top:6px;line-height:1.3">${t}</div></div>`;
const pill = (x, y, t, miss) => `<div style="position:absolute;left:${x}px;top:${y}px;padding:3px 10px;border-radius:7px;font-size:14px;font-weight:600;background:${miss ? '#FFF8F3' : '#fff'};border:1px solid ${miss ? '#F3C9B0' : '#D2D2D7'};color:${miss ? '#8A2400' : '#1D1D1F'}">${t}</div>`;

const cover = `${CSS}<div style="position:relative;width:1920px;height:960px;overflow:hidden;background-color:#F5F5F7;background-image:radial-gradient(#D2D2D7 1.5px,transparent 1.5px);background-size:28px 28px">
<div style="position:absolute;left:140px;top:0;bottom:0;width:640px;display:flex;flex-direction:column;justify-content:center">
  <div style="width:96px;height:96px;border-radius:24px;background:#1D1D1F;display:grid;place-items:center">${LOGO(62, 1.9)}</div>
  <div style="font-size:92px;font-weight:700;letter-spacing:-0.025em;margin-top:40px;line-height:1">Bird’s eye view</div>
  <div style="font-size:34px;line-height:1.35;color:#6E6E73;margin-top:28px">See your prototype’s flow from above and find the screens it’s missing.</div>
</div>
<div style="position:absolute;left:880px;top:150px;width:900px;height:660px">
  <svg width="900" height="660" style="position:absolute;left:0;top:0" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M220 75 H328" stroke="#8E8E93" stroke-width="2.5"/><path d="M320 68 l9 7 -9 7" stroke="#8E8E93" stroke-width="2.5"/>
    <path d="M550 75 H658" stroke="#8E8E93" stroke-width="2.5"/><path d="M650 68 l9 7 -9 7" stroke="#8E8E93" stroke-width="2.5"/>
    <path d="M110 150 V430" stroke="#C93400" stroke-width="2.5" stroke-dasharray="8 7"/>
    <path d="M440 150 V430" stroke="#C93400" stroke-width="2.5" stroke-dasharray="8 7"/>
  </svg>
  ${card(0, 0, 'Welcome', 1)}${card(330, 0, 'Create account')}${card(660, 0, 'Your projects')}
  ${pill(230, 40, 'Get started')}${pill(570, 40, 'Sign up')}
  ${pill(124, 272, 'Data fails to load?', 1)}${pill(454, 272, 'Fields left empty?', 1)}
  ${ghost(0, 430, 'Error state', 'Error state when data fails to load')}${ghost(330, 430, 'Validation', 'Validation on “Create account”')}
</div></div>`;

const b = await chromium.launch();
let p = await b.newPage({ viewport: { width: 128, height: 128 } });
await p.setContent(icon); await p.screenshot({ path: 'figma-plugin/assets/icon.png' });
p = await b.newPage({ viewport: { width: 1920, height: 960 } });
await p.setContent(cover); await p.screenshot({ path: 'figma-plugin/assets/cover.png' });
await b.close();

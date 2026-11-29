// Bird’s eye view crawler: opens a prototype in a headless browser, clicks through it,
// builds a graph of screens and links, then tries the unhappy paths.
import { chromium } from 'playwright';
import crypto from 'node:crypto';

const TERMINAL = /\b(thank you|thanks|success|confirmed|order placed|all done|complete|you're all set|you’re all set)\b/i;
const SUBMIT = /\b(submit|continue|next|pay|place order|sign ?in|sign ?up|log ?in|save|send|create|checkout|confirm|register|apply)\b/i;
const ERROR_TEXT = /(error|something went wrong|try again|couldn.?t|could not|failed|offline|unavailable|no connection)/i;

// Runs inside the page. Must be self-contained.
function collect() {
  const SEL = 'a[href], button, [role=button], [role=link], [role=tab], [role=menuitem], input[type=submit], input[type=button], summary, [onclick]';
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) === 0) return false;
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
    return true;
  };
  // Candidates: real controls, plus elements that only *look* clickable (cursor: pointer).
  // AI-built React prototypes often use <div onClick> with no role, so the cursor is the only clue.
  const cand = new Set(document.querySelectorAll(SEL));
  const area = window.innerWidth * window.innerHeight;
  for (const el of document.body ? document.body.querySelectorAll('*') : []) {
    if (cand.has(el)) continue;
    const s = getComputedStyle(el);
    if (s.cursor !== 'pointer') continue;
    const parent = el.parentElement;
    if (parent && getComputedStyle(parent).cursor === 'pointer') continue; // keep the outermost pointer element
    const r = el.getBoundingClientRect();
    if (r.width * r.height > area * 0.5) continue; // a whole-page wrapper isn't a button
    cand.add(el);
  }
  const seen = new Set();
  const counts = {};
  const clickables = [];
  const els = [];
  for (const el of document.querySelectorAll('*')) { // document order keeps keys stable
    if (!cand.has(el) || seen.has(el) || !visible(el)) continue;
    // skip elements nested inside another clickable we already took
    let p = el.parentElement, nested = false;
    while (p) { if (seen.has(p)) { nested = true; break; } p = p.parentElement; }
    if (nested) continue;
    seen.add(el);
    els.push(el);
    const tag = el.tagName.toLowerCase();
    const text = (el.innerText || el.getAttribute('aria-label') || el.value || el.title || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    const base = tag + '|' + text;
    counts[base] = (counts[base] || 0) + 1;
    const key = base + '|' + counts[base];
    let href = tag === 'a' ? el.href : '';
    const external = !!href && (() => { try { const u = new URL(href); return u.origin !== location.origin && /^https?:/.test(u.protocol); } catch (e) { return false; } })();
    const isSubmit = (tag === 'button' && (el.type === 'submit' || !!el.form)) || (tag === 'input' && el.type === 'submit');
    clickables.push({ key, tag, text: text || '(no label)', href, external, isSubmit });
  }
  const heads = [...document.querySelectorAll('h1,h2,h3,[role=heading],[role=dialog] *:first-child')]
    .filter(visible).map((h) => (h.innerText || '').trim()).filter(Boolean).slice(0, 6);
  const inputs = [...document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]), textarea, select')].filter(visible).length;
  const bodyText = (document.body && document.body.innerText || '').replace(/\s+/g, ' ').trim();
  const alerts = [...document.querySelectorAll('[role=alert], [aria-live], [aria-invalid=true], .error, .errors, [class*=error]')]
    .filter(visible).map((e) => (e.innerText || '').trim()).filter(Boolean).join(' | ').slice(0, 200);
  const invalidCount = document.querySelectorAll(':invalid').length;
  const passwords = [...document.querySelectorAll('input[type=password]')].filter(visible).length;
  window.__fxEls = els; // same order as clickables, used by clickByKey
  return {
    path: location.pathname + location.hash,
    url: location.href,
    title: (() => {
      // an open dialog is the screen the user is looking at
      const d = [...document.querySelectorAll('[role=dialog], dialog[open], [aria-modal=true]')].filter(visible)[0];
      const dh = d && d.querySelector('h1,h2,h3,[role=heading]');
      return (dh && dh.innerText.trim()) || heads[0] || document.title || location.pathname;
    })(),
    heads, clickables, inputs,
    bodyText: bodyText.slice(0, 600), bodyLen: bodyText.length,
    alerts, invalidCount, passwords,
    overflowX: document.documentElement.scrollWidth > window.innerWidth + 2
  };
}

function fingerprint(s) {
  // Identify a screen by what it shows, not its URL: "/" and "/#cart" showing the same cart are one screen.
  const raw = [s.heads.join('/'), s.clickables.map((c) => c.key).join(','), s.inputs].join('#');
  return crypto.createHash('sha1').update(raw).digest('hex').slice(0, 12);
}

async function settle(page) {
  try { await page.waitForLoadState('networkidle', { timeout: 2500 }); } catch (e) { /* busy page */ }
  await page.waitForTimeout(350);
}

// Prototypes hosted inside a big iframe (e.g. shared artifacts) are explored inside that frame.
async function target(page) {
  try {
    const handle = await page.evaluateHandle(() => {
      const big = [...document.querySelectorAll('iframe')]
        .map((f) => { const r = f.getBoundingClientRect(); return { f, a: r.width * r.height }; })
        .sort((a, b) => b.a - a.a)[0];
      return big && big.a > window.innerWidth * window.innerHeight * 0.5 ? big.f : null;
    });
    const el = handle.asElement();
    if (el) { const fr = await el.contentFrame(); if (fr) { await fr.waitForLoadState('domcontentloaded').catch(() => {}); return fr; } }
  } catch (e) { /* fall through */ }
  return page.mainFrame();
}

async function clickByKey(frame, key) {
  const found = await frame.evaluate(({ key, src }) => {
    // eslint-disable-next-line no-new-func
    const collectFn = new Function('return (' + src + ')')();
    document.querySelectorAll('[data-fx-target]').forEach((e) => e.removeAttribute('data-fx-target'));
    const list = collectFn().clickables;
    const idx = list.findIndex((c) => c.key === key);
    if (idx < 0) return false;
    window.__fxEls[idx].setAttribute('data-fx-target', '1');
    return true;
  }, { key, src: collect.toString() });
  if (!found) return false;
  try {
    await frame.click('[data-fx-target="1"]', { timeout: 3000 });
    return true;
  } catch (e) {
    return false;
  }
}

export async function crawl(startUrl, opts = {}) {
  const maxStates = opts.maxStates || 25;
  const maxActions = opts.maxActions || 140;
  const progress = opts.onProgress || (() => {});
  const t0 = Date.now();

  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();

  let currentState = null;
  const crashes = new Map(); // message -> stateId
  page.on('pageerror', (e) => { const m = String(e.message || e).slice(0, 160); if (!crashes.has(m)) crashes.set(m, currentState); });

  let apiCalls = 0;
  page.on('request', (r) => { const t = r.resourceType(); if (t === 'fetch' || t === 'xhr') apiCalls++; });

  const states = new Map(); // fp -> state
  const byId = [];
  const edges = [];
  const noops = [];
  const external = [];
  let actions = 0;
  let truncated = false;

  async function open() {
    await page.goto(startUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await settle(page);
    return target(page);
  }

  async function replay(path) {
    try { return await replayInner(path); } catch (e) { return null; } // a slow or failed load skips this step, not the scan
  }
  async function replayInner(path) {
    let frame = await open();
    for (const k of path) {
      const ok = await clickByKey(frame, k);
      if (!ok) return null;
      await settle(page);
      frame = await target(page);
    }
    return frame;
  }

  async function addState(snap, fp, path, depth) {
    const shot = (await page.screenshot({ type: 'jpeg', quality: 45 })).toString('base64');
    const st = {
      id: byId.length, fp, path, depth,
      title: snap.title, url: snap.url, route: snap.path,
      clickables: snap.clickables, inputs: snap.inputs,
      bodyText: snap.bodyText, terminal: TERMINAL.test(snap.bodyText + ' ' + snap.title),
      shot
    };
    states.set(fp, st); byId.push(st);
    progress({ phase: 'map', text: 'Found screen: ' + st.title, states: byId.length });
    return st;
  }

  // ---- 1. map the flow
  progress({ phase: 'open', text: 'Opening ' + startUrl });
  let frame, first;
  try {
    frame = await open();
    first = await frame.evaluate(collect);
  } catch (e) {
    await browser.close();
    throw new Error('The prototype didn’t load within 45 seconds. Check the link opens in your browser, and that local prototypes have their dev server running.');
  }
  const startState = await addState(first, fingerprint(first), [], 0);

  // A sign-in or sign-up wall means we'd be mapping the login page, not the prototype.
  const loginWall = first.passwords > 0 || (/\b(sign up|log in to|sign in to|get started for free|create (an )?account|continue with google)\b/i.test(first.bodyText) && first.bodyLen < 2000);
  if (loginWall) {
    await browser.close();
    return {
      startUrl, loginWall: true,
      states: byId.map((s) => ({ id: s.id, title: s.title, url: s.url, route: s.route, depth: 0, terminal: false, shot: s.shot, links: s.clickables.length })),
      edges: [], external: [], issues: [],
      stats: { screens: 1, links: 0, actions: 0, seconds: Math.round((Date.now() - t0) / 1000), truncated: false }
    };
  }
  const queue = [startState];

  while (queue.length) {
    const s = queue.shift();
    for (const c of s.clickables.slice(0, 24)) {
      if (c.external) { external.push({ from: s.id, label: c.text, href: c.href }); continue; }
      if (actions >= maxActions) { truncated = true; break; }
      actions++;
      currentState = s.id;
      frame = await replay(s.path);
      if (!frame) continue;
      let snap;
      try {
        const ok = await clickByKey(frame, c.key);
        if (!ok) continue;
        await settle(page);
        frame = await target(page);
        snap = await frame.evaluate(collect);
      } catch (e) { continue; } // page navigated away or timed out: skip this click
      const fp = fingerprint(snap);
      if (fp === s.fp) { noops.push({ state: s.id, label: c.text }); continue; }
      let t = states.get(fp);
      if (!t) {
        if (byId.length >= maxStates) { truncated = true; continue; }
        t = await addState(snap, fp, s.path.concat(c.key), s.depth + 1);
        queue.push(t);
      }
      if (!edges.some((e) => e.from === s.id && e.to === t.id)) edges.push({ from: s.id, to: t.id, label: c.text });
      progress({ phase: 'map', text: s.title + ' → ' + t.title, states: byId.length, actions });
    }
    if (actions >= maxActions) { truncated = true; break; }
  }

  const issues = [];
  const add = (kind, stateIds, title, detail, fix, proven) => issues.push({ kind, stateIds, title, detail, fix, proven: proven !== false });

  // ---- 2. structural checks on the graph
  const out = (id) => edges.filter((e) => e.from === id).map((e) => e.to);
  const reach = (from, to) => {
    const seen = new Set([from]); const q = [from];
    while (q.length) { const x = q.shift(); if (x === to) return true; for (const y of out(x)) if (!seen.has(y)) { seen.add(y); q.push(y); } }
    return false;
  };

  const deadIds = new Set();
  for (const st of byId) {
    const internal = st.clickables.filter((c) => !c.external);
    if (internal.length === 0 && !st.terminal) {
      deadIds.add(st.id);
      add('deadend', [st.id], 'Dead end: “' + st.title + '”', 'This screen has nothing to click. Users who land here are stuck.', 'Add a way forward or back (e.g. a back link or a primary action).');
    }
  }
  const nobackSeen = new Set();
  for (const e of edges) {
    const B = byId[e.to];
    if (e.to === e.from || B.terminal || nobackSeen.has(B.id) || B.id === 0 || deadIds.has(B.id)) continue;
    if (!reach(e.to, e.from)) {
      nobackSeen.add(B.id);
      add('noback', [e.from, e.to], 'No way back from “' + B.title + '”', 'You can get here from “' + byId[e.from].title + '”, but nothing leads back.', 'Add a back or close action that returns to “' + byId[e.from].title + '”.', !truncated);
    }
  }
  const noopSeen = new Set();
  for (const n of noops) {
    const k = n.state + '|' + n.label;
    if (noopSeen.has(k)) continue; noopSeen.add(k);
    add('noop', [n.state], 'Button does nothing: “' + n.label + '”', 'Clicking it on “' + byId[n.state].title + '” changed nothing on screen.', 'Link it to a screen, or show feedback (a toast, a state change).');
  }
  for (const [msg, sid] of crashes) {
    add('crash', sid == null ? [0] : [sid], 'Script error while using the prototype', msg, 'Fix the error in code. Users may see a frozen or half-broken screen.');
  }

  // ---- 3. unhappy-path tests
  // 3a. empty form submission
  for (const st of byId) {
    if (!st.inputs) continue;
    const btn = st.clickables.find((c) => c.isSubmit) || st.clickables.find((c) => SUBMIT.test(c.text));
    if (!btn) continue;
    progress({ phase: 'test', text: 'Submitting “' + st.title + '” with empty fields' });
    currentState = st.id;
    const f = await replay(st.path);
    if (!f) continue;
    if (!(await clickByKey(f, btn.key))) continue;
    await settle(page);
    const ff = await target(page);
    let after; try { after = await ff.evaluate(collect); } catch (e) { continue; }
    const changed = fingerprint(after) !== st.fp;
    const feedback = after.invalidCount > 0 || !!after.alerts || ERROR_TEXT.test(after.bodyText) && after.bodyText !== st.bodyText;
    if (changed && !feedback) {
      add('emptyaccepted', [st.id], 'Missing: validation on “' + st.title + '”', 'Submitting “' + btn.text + '” with every field empty moved on to “' + after.title + '”.', 'Validate required fields and show an inline error.');
    } else if (!changed && !feedback) {
      add('nofeedback', [st.id], 'Missing: error message on “' + st.title + '”', 'Submitting empty fields did nothing and showed no message.', 'Show which fields need attention, next to each field.');
    }
  }

  // 3b. API failure
  if (apiCalls > 0) {
    progress({ phase: 'test', text: 'Loading with the network failing' });
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const p2 = await ctx2.newPage();
    await p2.route('**/*', (r) => { const t = r.request().resourceType(); return (t === 'fetch' || t === 'xhr') ? r.abort() : r.continue(); });
    try {
      await p2.goto(startUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await settle(p2);
      const f2 = await target(p2);
      const snap = await f2.evaluate(collect);
      if (!ERROR_TEXT.test(snap.bodyText + ' ' + snap.alerts)) {
        add('networkfail', [0], 'Missing: error state when data fails to load', 'With API requests failing, the first screen showed ' + (snap.bodyLen < 40 ? 'an almost blank page' : 'no error message') + '.', 'Design an error state with a “Try again” action.');
      }
    } catch (e) { /* ignore */ }
    await ctx2.close();
  }

  await browser.close();

  // Only report missing screens and states: the unhappy paths the prototype never designed.
  const ORDER = { networkfail: 1, emptyaccepted: 2, nofeedback: 3 };
  const missing = issues.filter((i) => ORDER[i.kind]);
  missing.sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);
  missing.forEach((it, i) => { it.id = i + 1; });

  return {
    startUrl,
    states: byId.map((s) => ({ id: s.id, title: s.title, url: s.url, route: s.route, depth: s.depth, terminal: s.terminal, shot: s.shot, links: s.clickables.length })),
    edges, external, issues: missing,
    stats: { screens: byId.length, links: edges.length, actions, seconds: Math.round((Date.now() - t0) / 1000), truncated }
  };
}

// Bird's eye view for Figma: reads the prototype connections on the current page,
// maps the flow, and lists only the screens that are missing. Read-only: it never edits the file.
const ERR = /\b(error|failed|failure|offline|retry|went wrong|couldn.?t|can.?t load|not found)\b/i;
const INVALID = /\b(invalid|required|validation|please enter|incorrect|must be)\b/i;
const EMPTY = /\b(empty|no results|nothing here|no items|you have no)\b/i;
const INPUT = /\b(input|field|text ?field|textbox|email|password|search)\b/i;
const SUBMIT = /\b(submit|continue|next|sign ?up|sign ?in|log ?in|create|save|send|pay|place order|confirm)\b/i;
const LIST = /\b(list|feed|table|results|cards?|items?|grid|inbox|projects|orders)\b/i;

function walk(n, f) { f(n); if ('children' in n) for (const c of n.children) walk(c, f); }

function words(frame) {
  const parts = [];
  walk(frame, (n) => { parts.push(n.name); if (n.type === 'TEXT') parts.push(n.characters); });
  return parts.join(' \n ');
}

function links(frame) {
  const out = [];
  walk(frame, (n) => {
    for (const r of (n.reactions || [])) {
      for (const a of (r.actions || (r.action ? [r.action] : []))) {
        if (a && a.type === 'NODE' && a.destinationId) out.push({ to: a.destinationId, via: n.name });
        if (a && a.type === 'BACK') out.push({ back: true, via: n.name });
      }
    }
  });
  return out;
}

function scan() {
  const frames = figma.currentPage.children
    .flatMap((n) => n.type === 'SECTION' ? n.children : [n])
    .filter((n) => n.type === 'FRAME' || n.type === 'COMPONENT');
  if (!frames.length) return { error: 'No frames on this page. Open the page that holds your prototype.' };

  const byId = new Map(frames.map((f) => [f.id, f]));
  const info = frames.map((f) => ({ f, text: words(f), out: links(f) }));
  const inFlow = info.filter((i) => i.out.length || info.some((j) => j.out.some((o) => o.to === i.f.id)));
  if (!inFlow.length) return { error: 'This page has no prototype connections yet. Connect your screens in Prototype mode, then run again.' };

  const all = info.map((i) => i.text).join(' \n ');
  const hasError = ERR.test(all), hasEmpty = EMPTY.test(all);
  const missing = [];

  for (const i of inFlow) {
    const fwd = i.out.filter((o) => o.to && byId.has(o.to));
    const submit = fwd.find((o) => SUBMIT.test(o.via));
    const name = i.f.name;
    if (INPUT.test(i.text) && submit && !INVALID.test(i.text) && !fwd.some((o) => INVALID.test(byId.get(o.to).name))) {
      missing.push({ id: i.f.id, kind: 'Validation', title: 'Validation on “' + name + '”',
        why: '“' + submit.via + '” goes straight to “' + byId.get(submit.to).name + '”. No screen or state covers empty or wrong input.' });
    }
    if (LIST.test(i.text) && !hasError) {
      missing.push({ id: i.f.id, kind: 'Error state', title: 'Error state when “' + name + '” fails to load',
        why: 'This screen shows loaded content, but no frame shows what happens when loading fails.' });
    }
    if (LIST.test(i.text) && !hasEmpty) {
      missing.push({ id: i.f.id, kind: 'Empty state', title: 'Empty state for “' + name + '”',
        why: 'No frame shows this screen before there is anything in it.' });
    }
  }
  return { screens: inFlow.length, links: inFlow.reduce((s, i) => s + i.out.length, 0), missing };
}

figma.showUI(__html__, { width: 360, height: 520, themeColors: true });
figma.ui.onmessage = async (m) => {
  if (m.type === 'scan') figma.ui.postMessage({ type: 'result', data: scan() });
  if (m.type === 'focus') {
    const n = await figma.getNodeByIdAsync(m.id);
    if (n) { figma.currentPage.selection = [n]; figma.viewport.scrollAndZoomIntoView([n]); }
  }
};

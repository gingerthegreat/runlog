// Tiny DOM helpers: element builder, SVG builder, sheet, toast, confirm, share.

const PROPS = new Set(['value', 'checked', 'selected', 'disabled', 'hidden', 'textContent', 'htmlFor', 'open']);

function isChild(x) {
  return x == null || typeof x !== 'object' || x instanceof Node || Array.isArray(x);
}

function append(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false || k === true) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}

function applyProps(el, props) {
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.classList.add(...String(v).split(/\s+/).filter(Boolean));
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'ref') v(el);
    else if (PROPS.has(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
}

/** Replace an element's children, skipping null/false like h() does. */
export function fill(el, ...kids) {
  el.replaceChildren();
  append(el, kids);
  return el;
}

/** h('div.card.today', { onClick }, ...children) */
export function h(tag, props, ...kids) {
  if (isChild(props)) {
    kids.unshift(props);
    props = null;
  }
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (props) applyProps(el, props);
  append(el, kids);
  return el;
}

/** SVG element builder: s('rect', { x: 0, ... }) */
export function s(tag, props, ...kids) {
  if (isChild(props)) {
    kids.unshift(props);
    props = null;
  }
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else el.setAttribute(k, v);
    }
  }
  append(el, kids);
  return el;
}

const ICONS = {
  today: 'M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  log: 'M12 7v10M7 12h10M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  plan: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  stats: 'M5 20V11M12 20V4M19 20v-6',
  rules: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5zM4 21a2 2 0 0 1 2-2h13v2H6',
  chevron: 'M9 6l6 6-6 6',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7',
  share: 'M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6',
  download: 'M12 3v12M7 10l5 5 5-5M5 21h14',
  upload: 'M12 15V3M7 8l5-5 5 5M5 21h14',
  warn: 'M12 9v4M12 17h.01M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
};

export function icon(name, size = 24) {
  return s('svg', {
    class: 'icon', width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
  }, s('path', { d: ICONS[name] }));
}

/** Small uppercase label above a value. */
export const label = (text) => h('div.label', text);

/** A metric: big tabular number with a unit and a small label. */
export function metric(lbl, value, unit, cls = '') {
  return h(`div.metric${cls ? '.' + cls : ''}`,
    label(lbl),
    h('div.metric-value', value === '' || value == null ? '–' : value, unit && value !== '' && value != null ? h('span.unit', unit) : null));
}

/** Bottom sheet. Returns { el, close }. */
export function openSheet(build, { onClose } = {}) {
  const root = document.getElementById('overlay');
  const backdrop = h('div.sheet-backdrop');
  const panel = h('div.sheet', { role: 'dialog', 'aria-modal': 'true' });
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    panel.classList.remove('in');
    backdrop.classList.remove('in');
    setTimeout(() => {
      backdrop.remove();
      panel.remove();
      if (!root.children.length) document.body.classList.remove('sheet-open');
    }, 260);
    onClose && onClose();
  };
  const closeBtn = h('button.sheet-close.press', { 'aria-label': 'Close', onClick: close }, icon('close', 20));
  panel.append(h('div.sheet-grip'), closeBtn, h('div.sheet-body', build(close)));
  backdrop.addEventListener('click', close);
  root.append(backdrop, panel);
  document.body.classList.add('sheet-open');
  requestAnimationFrame(() => {
    backdrop.classList.add('in');
    panel.classList.add('in');
  });
  // Swipe down on the grip area to close.
  let startY = null;
  panel.addEventListener('touchstart', (e) => {
    if (panel.scrollTop <= 0) startY = e.touches[0].clientY;
  }, { passive: true });
  panel.addEventListener('touchend', (e) => {
    if (startY != null && e.changedTouches[0].clientY - startY > 90) close();
    startY = null;
  });
  return { el: panel, close };
}

/** Confirm sheet. Resolves true/false. */
export function confirmSheet({ title, body, confirm = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    let answered = false;
    const done = (v) => {
      if (!answered) {
        answered = true;
        resolve(v);
      }
    };
    openSheet((close) => [
      h('h2.sheet-title', title),
      Array.isArray(body) ? h('div.stack', body.map((b) => h('p.muted', b))) : body ? h('p.muted', body) : null,
      h('div.stack',
        h(`button.btn.${danger ? 'btn-danger' : 'btn-primary'}.press`, { onClick: () => { done(true); close(); } }, confirm),
        h('button.btn.btn-ghost.press', { onClick: () => { done(false); close(); } }, 'Cancel')),
    ], { onClose: () => done(false) });
  });
}

let toastTimer;
export function toast(text) {
  let el = document.getElementById('toast');
  if (!el) {
    el = h('div.toast', { id: 'toast', role: 'status' });
    document.body.append(el);
  }
  el.textContent = text;
  el.classList.add('in');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('in'), 2200);
}

/** A warning card for a nudge { title, body, rule }. */
export function nudgeCard(n, ...extra) {
  return h('div.nudge', { role: 'alert' },
    h('div.nudge-head', icon('warn', 18), h('strong', n.title)),
    n.body ? h('p', n.body) : null,
    n.rule && n.rule !== n.body ? h('p.nudge-rule', n.rule) : null,
    ...extra);
}

/**
 * Share files through the iOS share sheet; fall back to a download.
 * Must be called straight from a tap (no awaits before it) to keep the user gesture.
 */
export async function shareFiles(files, title) {
  try {
    if (navigator.canShare && navigator.canShare({ files })) {
      await navigator.share({ files, title });
      return 'shared';
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return 'cancelled';
  }
  files.forEach(download);
  return 'downloaded';
}

export function download(file) {
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: file.name, style: { display: 'none' } });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** Open the system file picker and resolve with the chosen file's text. */
export function pickTextFile() {
  return new Promise((resolve) => {
    // No `accept` filter: older iOS versions grey out .json files when one is set.
    const input = h('input.visually-hidden', { type: 'file', tabindex: '-1', 'aria-hidden': 'true' });
    input.addEventListener('change', async () => {
      const f = input.files && input.files[0];
      input.remove();
      resolve(f ? { name: f.name, text: await f.text() } : null);
    });
    input.addEventListener('cancel', () => {
      input.remove();
      resolve(null);
    });
    document.body.append(input);
    input.click();
  });
}

/** Chip group: options [{value, label}], returns element. */
export function chips(options, current, onPick, { cls = '', allowClear = false, cols } = {}) {
  const wrap = h(`div.chips${cls ? '.' + cls : ''}`, { role: 'radiogroup', style: cols ? { gridTemplateColumns: `repeat(${cols}, 1fr)` } : null });
  options.forEach((o) => {
    const on = o.value === current;
    wrap.append(h(`button.chip.press${on ? '.on' : ''}${o.cls ? '.' + o.cls : ''}`, {
      type: 'button', role: 'radio', 'aria-checked': on ? 'true' : 'false',
      onClick: () => onPick(on && allowClear ? null : o.value),
    }, o.label));
  });
  return wrap;
}

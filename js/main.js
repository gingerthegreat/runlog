// Boot: load IndexedDB, show setup on first launch, then route between tabs.
import { loadState, hasData, requestPersist, today } from './store.js';
import { setRenderer } from './router.js';
import { h, icon } from './ui.js';
import todayScreen from './screens/today.js';
import logScreen from './screens/log.js';
import planScreen from './screens/plan.js';
import statsScreen from './screens/stats.js';
import rulesScreen from './screens/rules.js';
import setupScreen from './screens/setup.js';

const SCREENS = { today: todayScreen, log: logScreen, plan: planScreen, stats: statsScreen, rules: rulesScreen };
const TABS = [['today', 'Today'], ['log', 'Log'], ['plan', 'Plan'], ['stats', 'Stats'], ['rules', 'Rules']];
const scrollPos = {};
let current = null;
let renderedDay = null;

function parseHash() {
  const raw = location.hash.slice(1) || 'today';
  const [name, qs] = raw.split('?');
  return { name: SCREENS[name] ? name : 'today', params: new URLSearchParams(qs || '') };
}

function renderTabs(active) {
  const bar = document.getElementById('tabbar');
  bar.hidden = false;
  bar.replaceChildren(...TABS.map(([id, text]) => h(`a.tab${id === active ? '.on' : ''}`, {
    href: `#${id}`,
    'aria-current': id === active ? 'page' : null,
    onClick: (e) => {
      if (id === active && location.hash === `#${id}`) {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
  }, icon(id, 24), text)));
}

function render({ keepScroll = false } = {}) {
  const main = document.getElementById('main');
  if (!hasData()) {
    document.getElementById('tabbar').hidden = true;
    current = null;
    main.replaceChildren(setupScreen({ onDone: () => { location.hash = 'today'; render(); } }));
    return;
  }
  const { name, params } = parseHash();
  if (current && !keepScroll) scrollPos[current] = window.scrollY;
  const y = keepScroll ? window.scrollY : params.toString() ? 0 : scrollPos[name] || 0;
  current = name;
  renderedDay = today();
  renderTabs(name);
  main.replaceChildren(SCREENS[name](params));
  window.scrollTo(0, y);
}

/* ---------- Service worker + update prompt ---------- */
function showUpdate(reg) {
  if (document.getElementById('update')) return;
  const bar = h('div.banner', {
    id: 'update',
    style: {
      position: 'fixed', left: '16px', right: '16px', top: 'calc(env(safe-area-inset-top) + 8px)', zIndex: 70,
      maxWidth: '528px', margin: '0 auto',
    },
  },
  h('p', 'A new version is ready.'),
  h('button.btn.btn-primary.btn-sm.press', {
    onClick: () => {
      if (reg.waiting) reg.waiting.postMessage('skipWaiting');
      else location.reload();
    },
  }, 'Reload'));
  document.body.append(bar);
}

async function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.register('./sw.js');
    const hadController = !!navigator.serviceWorker.controller;
    if (reg.waiting && hadController) showUpdate(reg);
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      if (!nw) return;
      nw.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) showUpdate(reg);
      });
    });
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;
      reloading = true;
      location.reload();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  } catch (e) {
    console.warn('Service worker registration failed', e);
  }
}

async function boot() {
  const main = document.getElementById('main');
  try {
    await loadState();
  } catch (e) {
    main.replaceChildren(h('div.setup', h('h1', 'Storage error'), h('p', `This browser blocked local storage: ${e.message}`)));
    return;
  }
  if (hasData()) requestPersist();
  setRenderer(render);
  window.addEventListener('hashchange', () => render());
  // Re-render after midnight (Manila time) or when returning to the app on a new day.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && hasData() && today() !== renderedDay) render({ keepScroll: true });
  });
  render();
  registerSW();
}

boot();

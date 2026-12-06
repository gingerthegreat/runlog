// Rules: zones, rules, goals, strength routines, plus backup (export/import).
import { h, icon, label, confirmSheet, toast } from '../ui.js';
import { state, isPersisted, requestPersist, resetAll } from '../store.js';
import { refresh } from '../router.js';
import { fmtDate } from '../lib/time.js';
import { exportData, importFlow } from './common.js';

const APP_VERSION = '1.0.0';

function zonesCard() {
  if (!state.zones || !state.zones.length) return null;
  return h('div.card',
    h('div.label', { style: { marginBottom: '6px' } }, 'Heart-rate zones'),
    h('div.zones', state.zones.map((z) => h('div.zone',
      h('div.zn', z.zone), h('div.zhr', z.hr ? `HR ${z.hr}` : ''),
      z.pace ? h('div.zp', z.pace) : null, z.use ? h('div.zu', z.use) : null))),
    state.athlete && state.athlete.maxHR
      ? h('p.muted', { style: { fontSize: '13px', marginTop: '10px' } }, `Max HR ${state.athlete.maxHR} · easy cap ${state.athlete.easyHRCap || '–'}`)
      : null);
}

function rulesCard() {
  if (!state.rules || !state.rules.length) return null;
  return h('div.card', h('div.label', { style: { marginBottom: '8px' } }, 'Rules'), h('ol.rules', state.rules.map((r) => h('li', r))));
}

function goalsCard() {
  const goals = state.athlete && state.athlete.goals;
  if (!goals) return null;
  const a = state.athlete;
  return h('div.card',
    h('div.label', { style: { marginBottom: '6px' } }, `Goals${a.raceDate ? ` · ${fmtDate(a.raceDate)}` : ''}`),
    h('div.goals', Object.entries(goals).map(([k, g]) => h('div.goal',
      h('div.gk', k), h('div.gt', g.time || ''),
      g.pace || g.note ? h('div.gn', [g.pace, g.note].filter(Boolean).join(' · ')) : null))),
    a.cadenceTarget ? h('p.muted', { style: { fontSize: '13px', marginTop: '10px' } }, `Cadence target ${a.cadenceTarget.join('–')} spm`) : null);
}

function strengthCard() {
  const entries = Object.entries(state.strength || {});
  if (!entries.length) return null;
  return h('div.card.stack', h('div.label', 'Strength routines'),
    entries.map(([k, list]) => h('div.routine', h('h3', k.length <= 2 ? `Strength ${k}` : k), h('ul', list.map((x) => h('li', x))))));
}

function backupCard() {
  const last = state.meta.lastExport;
  const persistLine = h('p.muted', { style: { fontSize: '13px' } }, 'Checking storage…');
  isPersisted().then((p) => {
    persistLine.textContent = p === true
      ? 'Storage: persistent. Your data stays on this phone.'
      : p === false
        ? 'Storage: best effort. Export weekly as a backup.'
        : 'Storage: unknown. Export weekly as a backup.';
  });
  return h('div.card.stack',
    h('div', label('Backup and sharing'),
      h('p.muted', { style: { fontSize: '14px', marginTop: '4px' } },
        last ? `Last export ${fmtDate(last)}.` : 'Not exported yet.', ' Everything stays on this phone until you share it.')),
    h('div.grid2',
      h('button.btn.btn-secondary.press', { onClick: () => exportData('json') }, icon('share', 20), 'Export JSON'),
      h('button.btn.btn-secondary.press', { onClick: () => exportData('csv') }, icon('share', 20), 'Export CSV')),
    h('button.btn.btn-secondary.press', { onClick: () => importFlow() }, icon('upload', 20), 'Import JSON'),
    h('p.muted', { style: { fontSize: '13px' } },
      'Import restores a backup or loads an updated plan. Plan weeks in the file replace those weeks; your logs are always kept.'),
    persistLine,
    h('button.btn.btn-ghost.press', {
      onClick: async () => {
        const ok = await confirmSheet({
          title: 'Erase everything on this phone?',
          body: 'Deletes the plan and every log from this app. Export first if you want to keep them. This can’t be undone.',
          confirm: 'Erase all data', danger: true,
        });
        if (!ok) return;
        await resetAll();
        toast('Erased');
        location.hash = '';
        refresh();
      },
    }, 'Erase all data'));
}

export default function rulesScreen() {
  requestPersist();
  const root = h('div.screen',
    h('header.top', h('div', h('div.eyebrow', state.athlete && state.athlete.name ? state.athlete.name : 'Reference'), h('h1', 'Rules'))));
  [zonesCard(), rulesCard(), goalsCard(), strengthCard(), backupCard()].forEach((c) => c && root.append(c));
  root.append(h('p.muted', { style: { fontSize: '12px', textAlign: 'center' } }, `Run Log ${APP_VERSION}`));
  return root;
}

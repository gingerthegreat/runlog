// Pieces shared by several screens: status marks, log details, sheets, export/import.
import { h, icon, label, metric, nudgeCard, openSheet, shareFiles, toast, pickTextFile, confirmSheet } from '../ui.js';
import { state, today, setMeta, previewImport, applyImport } from '../store.js';
import { go, refresh } from '../router.js';
import { fmtDay, fmtKm, fmtShort, logPace } from '../lib/time.js';
import { EASY_TYPES, linkedLogs, logNudges, sessionStatus, sumKm } from '../lib/plan.js';
import { buildCSV, buildExport, validateData } from '../lib/io.js';

export const STATUS_TEXT = {
  done: 'Done', partial: 'Partial', missed: 'Missed', skipped: 'Skipped', today: 'Today', planned: 'Planned', rest: 'Rest',
};

export function statusMark(status, extraCls = '') {
  const glyph = status === 'done' ? icon('check', 14) : status === 'missed' ? icon('close', 12) : null;
  return h(`span.st.${status}${extraCls ? '.' + extraCls : ''}`, { role: 'img', 'aria-label': STATUS_TEXT[status] || status }, glyph);
}

export function typeTag(type, extra) {
  return h('div.type-tag', h('span.dot'), type, extra ? h('span.muted', ` · ${extra}`) : null);
}

export const planById = (id) => state.plan.find((p) => p.id === id) || null;

export function fmtRange(a, b) {
  const [da, ma] = fmtShort(a).split(' ');
  const [db, mb] = fmtShort(b).split(' ');
  return ma === mb ? `${da}–${db} ${mb}` : `${da} ${ma} – ${db} ${mb}`;
}

/** Where a new log for this session should be dated. */
export function logDateFor(session) {
  const t = today();
  return session.date < t ? session.date : t;
}

export function logItPath(session, date) {
  return `log?plan=${encodeURIComponent(session.id)}&date=${date || logDateFor(session)}`;
}

/** Metrics for one log, with planned km alongside when there is a session. */
export function logDetail(log, session) {
  const cap = Number(state.athlete && state.athlete.easyHRCap);
  const items = [];
  const isStrength = log.type === 'Strength' || log.session || log.exercises;
  if (!isStrength || log.distanceKm) {
    const planned = session && session.plannedKm ? ` / ${fmtKm(session.plannedKm)}` : '';
    if (log.distanceKm != null) items.push(metric('Distance', `${fmtKm(log.distanceKm)}${planned}`, 'km'));
    if (log.duration) items.push(metric('Time', log.duration));
    const pace = logPace(log);
    if (pace) items.push(metric('Pace', pace, '/km'));
    if (log.avgHR != null) {
      const hot = EASY_TYPES.includes(log.type) && cap && log.avgHR > cap;
      items.push(metric('Avg HR', log.avgHR, 'bpm', hot ? 'warn' : ''));
    }
    if (log.cadence != null) items.push(metric('Cadence', log.cadence, 'spm'));
  }
  if (log.rpe != null) items.push(metric('RPE', log.rpe, '/10'));
  if (log.shinPain != null) items.push(metric('Shin pain', log.shinPain, '/10', log.shinPain > 3 ? 'warn' : ''));
  if (log.sleepH != null) items.push(metric('Sleep', log.sleepH, 'h'));
  const parts = [];
  if (items.length) parts.push(h('div.metrics', items));
  if (isStrength) {
    const ex = Array.isArray(log.exercises) ? log.exercises : null;
    parts.push(h('div',
      label(log.session ? `Strength ${log.session}` : 'Strength'),
      ex
        ? h('ul.ex-list', { style: { marginTop: '8px' } }, ex.map((e) => h(`li${e.done ? '.done' : ''}`, icon(e.done ? 'check' : 'close', 16), e.name)))
        : null));
  }
  if (log.shoe) parts.push(h('div', label('Shoe'), h('div', { style: { marginTop: '3px' } }, log.shoe)));
  if (log.notes) parts.push(h('div', label('Notes'), h('p', { style: { marginTop: '3px' } }, log.notes)));
  return h('div.stack', parts);
}

function logBlock(log, session, close) {
  return h('div.logbox',
    h('div.spread',
      h('div', label(`${fmtDay(log.date)} · ${log.type}`)),
      h('button.link-btn.press', { onClick: () => { close(); go(`log?edit=${encodeURIComponent(log.id)}`); } }, 'Edit')),
    logDetail(log, session),
    ...logNudges(log, state, session).map((n) => nudgeCard(n)));
}

/** Full detail of a plan session: workout text, status and its logs. */
export function openSessionSheet(session) {
  const t = today();
  const logs = linkedLogs(session, state.logs);
  const status = sessionStatus(session, logs, t);
  openSheet((close) => [
    h('div',
      h('div.eyebrow', `Week ${session.week} · ${fmtDay(session.date)}`),
      h('h2.sheet-title', session.type)),
    h('div.row', statusMark(status), h('span', STATUS_TEXT[status]),
      session.plannedKm ? h('span.muted', `· ${fmtKm(session.plannedKm)} km planned`) : null,
      logs.length && session.plannedKm ? h('span.muted', `· ${fmtKm(sumKm(logs))} km done`) : null),
    h('p.workout', session.workout),
    ...logs.map((l) => logBlock(l, session, close)),
    session.type === 'Rest'
      ? null
      : h(`button.btn.${logs.length ? 'btn-secondary' : 'btn-primary'}.btn-lg.press`, {
        onClick: () => { close(); go(logItPath(session)); },
      }, logs.length ? 'Log another' : 'Log it'),
  ]);
}

/** Detail of a log that isn't linked to a plan session. */
export function openLogSheet(log) {
  const session = log.planId ? planById(log.planId) : null;
  openSheet((close) => [
    h('div', h('div.eyebrow', session ? `Week ${session.week} · linked` : 'Extra, not in the plan'), h('h2.sheet-title', log.type)),
    logBlock(log, session, close),
  ]);
}

/** After saving: show what was logged and any nudges. */
export function openSavedSheet(log, nudges) {
  const session = log.planId ? planById(log.planId) : null;
  openSheet((close) => [
    h('div', h('div.eyebrow', `Saved · ${fmtDay(log.date)}`), h('h2.sheet-title', log.type)),
    ...nudges.map((n) => nudgeCard(n)),
    logDetail(log, session),
    h('button.btn.btn-secondary.press', { onClick: close }, 'OK'),
  ]);
}

/** Share JSON and/or CSV. Call straight from a tap handler. */
export function exportData(kind) {
  const stamp = today();
  const files = [];
  if (kind === 'json' || kind === 'both') {
    files.push(new File([JSON.stringify(buildExport(state), null, 2)], `runlog-${stamp}.json`, { type: 'application/json' }));
  }
  if (kind === 'csv' || kind === 'both') {
    files.push(new File([buildCSV(state, stamp)], `runlog-${stamp}.csv`, { type: 'text/csv' }));
  }
  return shareFiles(files, 'Run Log export').then(async (result) => {
    if (result === 'cancelled') return result;
    await setMeta({ lastExport: stamp });
    toast(result === 'shared' ? 'Exported' : 'Downloaded');
    refresh();
    return result;
  });
}

function reportLines(r) {
  const lines = [];
  const planBits = [];
  if (r.planAdded) planBits.push(`${r.planAdded} new`);
  if (r.planChanged) planBits.push(`${r.planChanged} changed`);
  if (r.planRemoved) planBits.push(`${r.planRemoved} removed`);
  if (planBits.length) lines.push(`Plan sessions: ${planBits.join(', ')}.`);
  else if (r.planUnchanged) lines.push('Plan: no changes.');
  if (r.logsAdded || r.logsKept) lines.push(`Logs: ${r.logsAdded} new, ${r.logsKept} already on this phone (kept as they are).`);
  if (r.configUpdated.length) lines.push(`Updated: ${r.configUpdated.join(', ')}.`);
  if (r.orphanLogs) lines.push(`${r.orphanLogs} log(s) point to sessions no longer in the plan. They stay as extra runs.`);
  if (!lines.length) lines.push('Nothing new in this file.');
  return lines;
}

/** Pick a JSON file, preview what changes, then merge it. Your logs are never deleted. */
export async function importFlow() {
  const file = await pickTextFile();
  if (!file) return;
  let obj;
  try {
    obj = JSON.parse(file.text);
  } catch {
    toast('That file is not valid JSON');
    return;
  }
  const v = validateData(obj);
  if (!v.ok) {
    openSheet((close) => [
      h('h2.sheet-title', 'Can’t import this file'),
      h('div.stack', v.errors.map((e) => h('p.err', e))),
      h('button.btn.btn-secondary.press', { onClick: close }, 'OK'),
    ]);
    return;
  }
  const { report } = previewImport(obj);
  const ok = await confirmSheet({
    title: `Import ${file.name}?`,
    body: [...reportLines(report), 'Your existing logs are never deleted.'],
    confirm: 'Import',
  });
  if (!ok) return;
  await applyImport(obj);
  toast('Imported');
  refresh();
}

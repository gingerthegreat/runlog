// Plan: 12 collapsible week cards with planned vs actual km and session status.
import { h, icon } from '../ui.js';
import { state, today } from '../store.js';
import { fmtDate, fmtKm, fmtKm1, isoToUTC, logPace, weekdayName } from '../lib/time.js';
import { currentWeek, sumKm, summarizeWeeks } from '../lib/plan.js';
import { fmtRange, openLogSheet, openSessionSheet, statusMark } from './common.js';

const openWeeks = new Set();
let initialised = false;
let scrolled = false;

const dayNum = (iso) => new Date(isoToUTC(iso)).getUTCDate();

function sessionRow(s, t) {
  const { session, logs, status } = s;
  const done = logs.length ? sumKm(logs) : null;
  const km = session.plannedKm
    ? (done != null ? [fmtKm(done), h('span.muted', ` / ${fmtKm(session.plannedKm)}`)] : h('span.muted', `${fmtKm(session.plannedKm)} km`))
    : (done ? `${fmtKm(done)} km` : '');
  return h(`button.srow${session.date === t ? '.is-today' : ''}`, { onClick: () => openSessionSheet(session) },
    h('div.day', h('b', dayNum(session.date)), h('span', weekdayName(session.date))),
    h('div.what', h('div.t', session.type), h('div.w', session.workout)),
    h('div.km', km),
    statusMark(status));
}

function extraRow(log) {
  const detail = [log.duration, logPace(log) ? `${logPace(log)} /km` : '', log.notes].filter(Boolean).join(' · ');
  return h('button.srow.extra', { onClick: () => openLogSheet(log) },
    h('div.day', h('b', dayNum(log.date)), h('span', weekdayName(log.date))),
    h('div.what', h('div.t', `${log.type} · extra`), h('div.w', detail || 'Not in the plan')),
    h('div.km', log.distanceKm != null ? `${fmtKm(log.distanceKm)} km` : ''),
    statusMark('done', 'extra'));
}

function weekCard(w, t) {
  const open = openWeeks.has(w.week);
  const pct = w.plannedKm ? Math.min(100, (w.actualKm / w.plannedKm) * 100) : 0;
  const card = h(`div.card.week${open ? '.open' : ''}${w.isCurrent ? '.current' : ''}`, { id: `week-${w.week}` });
  const rows = [
    ...w.sessions.map((s) => ({ date: s.session.date, el: sessionRow(s, t) })),
    ...w.extras.map((l) => ({ date: l.date, el: extraRow(l) })),
  ].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  card.append(
    h('button.week-head', {
      'aria-expanded': open ? 'true' : 'false',
      onClick: (e) => {
        const isOpen = card.classList.toggle('open');
        e.currentTarget.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        if (isOpen) openWeeks.add(w.week);
        else openWeeks.delete(w.week);
      },
    },
    h('div.spread',
      h('div', { style: { minWidth: 0 } },
        h('div.label', `Week ${w.week} · ${fmtRange(w.start, w.end)}${w.isCurrent ? ' · now' : ''}`),
        h('div.week-title', w.focus || `Week ${w.week}`)),
      h('div.row', { style: { gap: '6px', flex: 'none' } },
        h('span.week-km', fmtKm1(w.actualKm), h('span.muted', ` / ${fmtKm1(w.plannedKm)} km`)),
        h('span.chev', icon('chevron', 18)))),
    h('div.bar', h('i', { style: { width: `${pct}%` } }))),
    h('div.week-body', rows.map((r) => r.el)),
  );
  return card;
}

export default function planScreen() {
  const t = today();
  const sums = summarizeWeeks(state, t);
  const cur = currentWeek(sums, t);
  if (!initialised) {
    if (cur) openWeeks.add(cur.week);
    initialised = true;
  }
  const race = state.athlete && state.athlete.raceDate;
  const root = h('div.screen',
    h('header.top', h('div',
      h('div.eyebrow', `${sums.length} weeks${race ? ` · race ${fmtDate(race)}` : ''}`),
      h('h1', 'Plan'))));
  sums.forEach((w) => root.append(weekCard(w, t)));
  if (!scrolled && cur && cur.week !== sums[0].week) {
    scrolled = true;
    requestAnimationFrame(() => {
      const el = document.getElementById(`week-${cur.week}`);
      if (el) el.scrollIntoView({ block: 'start' });
    });
  }
  return root;
}

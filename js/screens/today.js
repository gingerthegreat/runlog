// Today: today's session, tomorrow's, race countdown, nudges, Sunday export banner.
import { h, icon, label, nudgeCard } from '../ui.js';
import { state, today, setMeta } from '../store.js';
import { go, refresh } from '../router.js';
import { addDays, daysBetween, fmtDay, fmtKm, fmtKm1, fmtDate, logPace } from '../lib/time.js';
import {
  currentWeek, exportDue, linkedLogs, logNudges, longRunNudge, sessionStatus, sessionsOn, sleepAdvice,
  summarizeWeeks, SHIN_LIMIT, SLEEP_MIN_H,
} from '../lib/plan.js';
import {
  STATUS_TEXT, exportData, logDetail, logItPath, openLogSheet, openSessionSheet, statusMark, typeTag,
} from './common.js';

function countdown(t) {
  const race = state.athlete && state.athlete.raceDate;
  if (!race) return null;
  const d = daysBetween(t, race);
  if (d < 0) return h('div.countdown', h('div.label', 'Race'), h('div.metric-value', 'Done'));
  if (d === 0) return h('div.countdown', h('div.label', fmtDate(race)), h('div.metric-value', { style: { color: 'var(--accent)' } }, 'Race day'));
  return h('div.countdown', h('div.big', d), h('div.label', d === 1 ? 'Day to race' : 'Days to race'));
}

function exportBanner(t) {
  return h('div.banner',
    h('p', 'Sunday backup: export your log.'),
    h('button.btn.btn-primary.btn-sm.press', { onClick: () => exportData('both') }, 'Export'),
    h('button.x.press', {
      'aria-label': 'Dismiss',
      onClick: async () => { await setMeta({ bannerDismissed: t }); refresh(); },
    }, icon('close', 18)));
}

function sleepCheck(t) {
  const saved = state.meta.sleepCheck && state.meta.sleepCheck.date === t ? state.meta.sleepCheck.hours : '';
  const nudgeBox = h('div');
  const showNudge = (v) => {
    const n = Number(v);
    nudgeBox.replaceChildren(v !== '' && n < SLEEP_MIN_H ? nudgeCard(sleepAdvice(state, n)) : '');
  };
  showNudge(saved);
  const input = h('input.input', {
    type: 'text', inputmode: 'decimal', placeholder: '–', value: saved, style: { width: '96px', textAlign: 'right' },
    'aria-label': 'Hours of sleep last night',
    onInput: (e) => showNudge(e.target.value.replace(',', '.')),
    onChange: (e) => {
      const v = e.target.value.replace(',', '.').trim();
      setMeta({ sleepCheck: v === '' || isNaN(Number(v)) ? null : { date: t, hours: Number(v) } });
    },
  });
  return h('div.stack',
    h('div.spread', { style: { alignItems: 'center' } },
      h('div', h('div', 'Sleep last night'), h('div.hint', { style: { padding: 0 } }, 'Quality day check')),
      h('div.input-unit', input, h('span.suffix', 'h'))),
    nudgeBox);
}

function todayCard(session, t) {
  const logs = linkedLogs(session, state.logs);
  const status = sessionStatus(session, logs, t);
  const card = h('div.card.today.stack', { style: { gap: '14px' } });
  card.append(h('div.spread',
    h('div.stack', { style: { gap: '6px' } }, typeTag(session.type),
      logs.length ? h('div.row', { style: { gap: '8px' } }, statusMark(status), h('span.muted', { style: { fontSize: '15px' } }, STATUS_TEXT[status])) : null),
    session.plannedKm ? h('div.big', fmtKm(session.plannedKm), h('span.unit', 'km')) : null));
  card.append(h('p.workout', session.workout));
  if (logs.length) {
    for (const l of logs) {
      card.append(h('div.divider'));
      card.append(h('div.spread', label('What you did'),
        h('button.link-btn.press', { style: { minHeight: '24px' }, onClick: () => go(`log?edit=${encodeURIComponent(l.id)}`) }, 'Edit')));
      card.append(logDetail(l, session));
      logNudges(l, state, session).forEach((n) => card.append(nudgeCard(n)));
    }
  } else if (session.type !== 'Rest') {
    if (session.type === 'Quality') card.append(sleepCheck(t));
    card.append(h('button.btn.btn-primary.btn-lg.press', { onClick: () => go(logItPath(session, t)) }, 'Log it'));
  }
  return card;
}

function restCard(t) {
  return h('div.card.today.stack',
    typeTag('Rest day'),
    h('p.workout', 'Nothing planned today.'),
    h('button.btn.btn-secondary.press', { onClick: () => go(`log?date=${t}`) }, 'Log an activity'));
}

function miniSession(session) {
  return h('button.card.card-tight.press', { style: { textAlign: 'left', width: '100%' }, onClick: () => openSessionSheet(session) },
    h('div.spread',
      h('div.stack', { style: { gap: '4px', minWidth: 0 } }, typeTag(session.type), h('p.workout-sm', session.workout)),
      session.plannedKm ? h('div.metric-value', { style: { marginTop: 0 } }, fmtKm(session.plannedKm), h('span.unit', 'km')) : null));
}

function extraRow(log, t) {
  const bits = [log.distanceKm != null ? `${fmtKm(log.distanceKm)} km` : null, log.duration, logPace(log) ? `${logPace(log)} /km` : null].filter(Boolean);
  const session = log.planId ? state.plan.find((p) => p.id === log.planId) : null;
  const mark = session
    ? statusMark(sessionStatus(session, linkedLogs(session, state.logs), t))
    : statusMark('done', 'extra');
  return h('button.card.card-tight.press', { style: { textAlign: 'left', width: '100%' }, onClick: () => (session ? openSessionSheet(session) : openLogSheet(log)) },
    h('div.spread',
      h('div', typeTag(log.type, session ? `for ${fmtDay(session.date)}` : 'extra'),
        h('div.muted', { style: { marginTop: '4px', fontSize: '15px' } }, bits.join(' · ') || log.notes || '')),
      mark));
}

function weekCard(w, t) {
  const pct = w.plannedKm ? Math.min(100, (w.actualKm / w.plannedKm) * 100) : 0;
  const when = w.isCurrent ? '' : t < w.start ? ' · upcoming' : ' · finished';
  return h('button.card.card-tight.press.stack', { style: { textAlign: 'left', width: '100%', gap: '10px' }, onClick: () => go('plan') },
    h('div.spread',
      h('div', label(`Week ${w.week}${when}`), h('div', { style: { fontWeight: 650, marginTop: '2px' } }, w.focus)),
      h('div', { style: { textAlign: 'right', flex: 'none' } },
        h('div.week-km', fmtKm1(w.actualKm), h('span.muted', ` / ${fmtKm1(w.plannedKm)} km`)),
        h('div.muted', { style: { fontSize: '13px' } }, `${w.done} of ${w.required} sessions`))),
    h('div.bar', h('i', { style: { width: `${pct}%` } })));
}

export default function todayScreen() {
  const t = today();
  const sums = summarizeWeeks(state, t);
  const wk = currentWeek(sums, t);
  const root = h('div.screen');

  if (exportDue(t, state.meta.lastExport) && state.meta.bannerDismissed !== t) root.append(exportBanner(t));

  root.append(h('header.top',
    h('div', h('div.eyebrow', `${fmtDay(t)}${wk && wk.isCurrent ? ` · Week ${wk.week}` : ''}`), h('h1', 'Today')),
    countdown(t)));

  const todays = sessionsOn(state.plan, t);
  if (todays.length) todays.forEach((s) => root.append(todayCard(s, t)));
  else root.append(restCard(t));

  // Activities logged today that aren't the planned session.
  const shownIds = new Set(todays.flatMap((s) => linkedLogs(s, state.logs).map((l) => l.id)));
  const others = state.logs.filter((l) => l.date === t && !shownIds.has(l.id));
  if (others.length) {
    root.append(h('div.label.section-label', 'Also today'));
    others.forEach((l) => root.append(extraRow(l, t)));
  }

  // Nudges that aren't tied to today's card.
  const nudges = [];
  const lr = longRunNudge(sums, t, state.rules);
  if (lr) {
    nudges.push(nudgeCard(lr,
      h('button.btn.btn-secondary.press', { onClick: () => go(logItPath(lr.session, t)) }, 'Log the long run')));
  }
  const yesterday = addDays(t, -1);
  const sore = state.logs.filter((l) => l.date === yesterday && Number(l.shinPain) > SHIN_LIMIT).pop();
  if (sore) {
    const n = logNudges(sore, state).find((x) => x.id === 'shin');
    if (n) nudges.push(nudgeCard({ ...n, title: `Yesterday: ${n.title.toLowerCase()}` }));
  }
  nudges.forEach((n) => root.append(n));

  const tomorrow = addDays(t, 1);
  const next = sessionsOn(state.plan, tomorrow);
  root.append(h('div.label.section-label', `Tomorrow · ${fmtDay(tomorrow)}`));
  if (next.length) next.forEach((s) => root.append(miniSession(s)));
  else root.append(h('div.card.card-tight.muted', 'Rest day'));

  if (wk) {
    root.append(h('div.label.section-label', 'This week'));
    root.append(weekCard(wk, t));
  }
  return root;
}

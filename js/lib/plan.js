// Pure plan maths: weeks, session status, week summaries, nudges. No DOM.
import { addDays, daysBetween, fmtDay, mondayOf, weekday } from './time.js';

export const LOG_TYPES = ['Easy', 'Quality', 'Long run', 'Optional', 'Strength', 'Walk', 'Race', 'Other'];
/** Log types whose distance counts as running km. */
export const RUN_TYPES = ['Easy', 'Quality', 'Long run', 'Optional', 'Race'];
/** Runs that should stay under the easy HR cap. */
export const EASY_TYPES = ['Easy', 'Long run', 'Optional'];
/** A run session counts as done at 90% of its planned km. */
export const DONE_RATIO = 0.9;
export const SHIN_LIMIT = 3;
export const SLEEP_MIN_H = 5;

export const isRunLog = (log) => RUN_TYPES.includes(log.type);

export function round1(x) {
  return Math.round((x + Number.EPSILON) * 10) / 10;
}

export function sumRunKm(logs) {
  return round1(logs.filter(isRunLog).reduce((t, l) => t + (Number(l.distanceKm) || 0), 0));
}

export function sumKm(logs) {
  return round1(logs.reduce((t, l) => t + (Number(l.distanceKm) || 0), 0));
}

export const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

/**
 * The plan's weeks with Monday–Sunday bounds, sessions and focus.
 * Week numbers come from both `weeks` (focus labels) and `plan` (sessions).
 */
export function weekList(data) {
  const plan = data.plan || [];
  const focus = new Map((data.weeks || []).map((w) => [w.week, w.focus || '']));
  const nums = [...new Set([...plan.map((p) => p.week), ...focus.keys()])]
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
  if (!plan.length) return [];
  const firstDate = plan.reduce((m, p) => (p.date < m ? p.date : m), plan[0].date);
  const firstWeek = Math.min(...plan.map((p) => p.week));
  const planStart = mondayOf(firstDate);
  return nums.map((week) => {
    const sessions = plan.filter((p) => p.week === week).sort(byDate);
    const start = sessions.length ? mondayOf(sessions[0].date) : addDays(planStart, 7 * (week - firstWeek));
    return { week, focus: focus.get(week) || '', start, end: addDays(start, 6), sessions };
  });
}

export function linkedLogs(session, logs) {
  return logs.filter((l) => l.planId === session.id);
}

/**
 * done | partial | missed | skipped (optional, not done) | today | planned | rest
 */
export function sessionStatus(session, logs, today) {
  if (session.type === 'Rest') return 'rest';
  if (logs.length) {
    if (session.type === 'Strength' || !session.plannedKm) {
      const incomplete = logs.every(
        (l) => Array.isArray(l.exercises) && l.exercises.length && l.exercises.some((e) => !e.done),
      );
      return incomplete ? 'partial' : 'done';
    }
    return sumKm(logs) >= session.plannedKm * DONE_RATIO ? 'done' : 'partial';
  }
  if (session.date < today) return session.type === 'Optional' ? 'skipped' : 'missed';
  if (session.date === today) return 'today';
  return 'planned';
}

const STATUS_SCORE = { done: 1, partial: 0.5 };

/** Full summary for every plan week. */
export function summarizeWeeks(data, today) {
  const logs = data.logs || [];
  const planIds = new Set((data.plan || []).map((p) => p.id));
  return weekList(data).map((w) => {
    const sessions = w.sessions.map((session) => {
      const linked = linkedLogs(session, logs);
      return { session, logs: linked, status: sessionStatus(session, linked, today) };
    });
    const inWeek = logs.filter((l) => l.date >= w.start && l.date <= w.end).sort(byDate);
    const extras = inWeek.filter((l) => !l.planId || !planIds.has(l.planId));
    const required = sessions.filter((s) => s.session.type !== 'Rest' && s.session.type !== 'Optional');
    const score = required.reduce((t, s) => t + (STATUS_SCORE[s.status] || 0), 0);
    const plannedKm = round1(w.sessions.reduce((t, s) => t + (Number(s.plannedKm) || 0), 0));
    const actualKm = sumRunKm(inWeek);
    const count = (st) => required.filter((s) => s.status === st).length;
    return {
      ...w,
      sessions,
      extras,
      logs: inWeek,
      plannedKm,
      actualKm,
      kmPct: plannedKm ? Math.round((actualKm / plannedKm) * 100) : 0,
      required: required.length,
      done: count('done'),
      partial: count('partial'),
      missed: count('missed'),
      completionPct: required.length ? Math.min(100, Math.round((score / required.length) * 100)) : 0,
      isCurrent: today >= w.start && today <= w.end,
    };
  });
}

/** The week containing today; the first week before the plan, the last after it. */
export function currentWeek(summaries, today) {
  if (!summaries.length) return null;
  return (
    summaries.find((w) => today >= w.start && today <= w.end) ||
    (today < summaries[0].start ? summaries[0] : summaries[summaries.length - 1])
  );
}

export function sessionsOn(plan, date) {
  return (plan || []).filter((p) => p.date === date);
}

/** Planned vs actual long-run km per week (the race counts in race week). */
export function longRunSeries(summaries) {
  const LONG = ['Long run', 'Race'];
  return summaries.map((w) => {
    const planned = w.sessions
      .filter((s) => LONG.includes(s.session.type))
      .reduce((m, s) => Math.max(m, Number(s.session.plannedKm) || 0), 0);
    const linked = w.sessions.filter((s) => LONG.includes(s.session.type)).flatMap((s) => s.logs);
    const typed = w.logs.filter((l) => LONG.includes(l.type));
    const actual = [...linked, ...typed].reduce((m, l) => Math.max(m, Number(l.distanceKm) || 0), 0);
    return { week: w.week, planned: planned || null, actual: actual || null };
  });
}

/** Avg HR on easy-type runs, oldest first. */
export function easyHRSeries(logs) {
  return logs
    .filter((l) => EASY_TYPES.includes(l.type) && Number(l.avgHR) > 0)
    .sort(byDate)
    .map((l) => ({ date: l.date, hr: Number(l.avgHR), km: Number(l.distanceKm) || 0 }));
}

/** Least-squares slope of y over index, used for the HR trend direction. */
export function slope(values) {
  const n = values.length;
  if (n < 2) return 0;
  const mx = (n - 1) / 2;
  const my = values.reduce((t, v) => t + v, 0) / n;
  let num = 0;
  let den = 0;
  values.forEach((v, i) => {
    num += (i - mx) * (v - my);
    den += (i - mx) ** 2;
  });
  return den ? num / den : 0;
}

/** Shoe km = start km from the data + every logged km in that shoe. */
export function shoeMileage(shoes, logs) {
  return (shoes || []).map((s) => {
    const logged = sumKm(logs.filter((l) => l.shoe === s.name));
    return { ...s, logged, total: round1((Number(s.startKm) || 0) + logged) };
  });
}

/** First rule whose text matches. Rules live in the data, never in the UI. */
export function findRule(rules, re) {
  return (rules || []).find((r) => re.test(r)) || null;
}

/** Nudges for a single log (or a log being typed). */
export function logNudges(log, data, planSession) {
  const out = [];
  const cap = Number(data.athlete && data.athlete.easyHRCap);
  const hr = Number(log.avgHR);
  if (EASY_TYPES.includes(log.type) && cap && hr > cap) {
    out.push({
      id: 'hr',
      title: 'That was above easy.',
      body: `Avg HR ${hr}, your easy cap is ${cap}.`,
      rule: findRule(data.rules, /easy and long runs/i),
    });
  }
  const shin = Number(log.shinPain);
  if (log.shinPain != null && log.shinPain !== '' && shin > SHIN_LIMIT) {
    out.push({
      id: 'shin',
      title: `Shin pain ${shin}/10`,
      body: findRule(data.rules, /stress.?fracture/i) || 'Check the pain rules before your next run.',
      rule: findRule(data.rules, /shin/i),
    });
  }
  const sleep = Number(log.sleepH);
  const quality = log.type === 'Quality' || (planSession && planSession.type === 'Quality');
  if (log.sleepH != null && log.sleepH !== '' && sleep < SLEEP_MIN_H && quality) {
    out.push({ id: 'sleep', ...sleepAdvice(data, sleep) });
  }
  return out;
}

export function sleepAdvice(data, hours) {
  return {
    title: 'Do it as an easy run',
    body: `${hours} h sleep is under ${SLEEP_MIN_H} h. Swap today's quality session for an easy run.`,
    rule: findRule(data.rules, /sleep/i),
  };
}

/**
 * The week's long run has passed without a log, and the week isn't over:
 * nudge to fit it in by Sunday.
 */
export function longRunNudge(summaries, today, rules) {
  const w = summaries.find((s) => today >= s.start && today <= s.end);
  if (!w) return null;
  const lr = w.sessions.find((s) => s.session.type === 'Long run' && s.status === 'missed');
  if (!lr) return null;
  const left = daysBetween(today, w.end);
  const when = left === 0 ? 'Today is the last day of the week.' : `${left + 1} days left this week, including today.`;
  return {
    id: 'longrun',
    title: 'Long run still to do',
    body: `Planned for ${fmtDay(lr.session.date)}: ${String(lr.session.workout || '').replace(/[.\s]+$/, '')}. ${when} Move it into one of them, in place of an easier run.`,
    rule: findRule(rules, /long run first/i),
    session: lr.session,
  };
}

/** True on Sundays when nothing was exported since this week's Monday. */
export function exportDue(today, lastExportISO) {
  if (weekday(today) !== 6) return false;
  return !lastExportISO || lastExportISO < mondayOf(today);
}

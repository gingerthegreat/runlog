// Pure import/export logic: validation, merging, CSV. No DOM.
import { formatDuration, isValidISO, logPace, parseDuration, weekdayName } from './time.js';
import { byDate, sessionStatus, linkedLogs, weekList } from './plan.js';

export const FORMAT = 'runlog-v1';
export const CONFIG_KEYS = ['athlete', 'zones', 'rules', 'strength', 'weeks'];

/** 32-bit FNV-1a hash as base36, for stable ids on logs that arrive without one. */
export function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** Two logs with the same signature describe the same activity. */
export function logSignature(l) {
  return [l.date, l.type, l.planId || '', l.distanceKm ?? '', l.duration || '', l.session || ''].join('|');
}

const num = (v) => (v === '' || v == null || !isFinite(Number(v)) ? undefined : Number(v));

/** Clean a log from any source; unknown fields are kept for forward compatibility. */
export function normalizeLog(raw) {
  const l = { ...raw };
  for (const k of ['distanceKm', 'avgHR', 'cadence', 'rpe', 'shinPain', 'sleepH']) {
    l[k] = num(l[k]);
    if (l[k] === undefined) delete l[k];
  }
  if (l.duration != null && l.duration !== '') {
    const sec = parseDuration(l.duration);
    if (sec) l.duration = formatDuration(sec);
  } else {
    delete l.duration;
  }
  for (const k of ['planId', 'shoe', 'notes', 'session']) {
    if (l[k] == null || l[k] === '') delete l[k];
  }
  if (!Array.isArray(l.exercises) || !l.exercises.length) delete l.exercises;
  if (!l.id) l.id = 'l' + hash(logSignature(l) + '|' + (l.notes || ''));
  return l;
}

/** Check an imported object. Returns { ok, errors, counts }. */
export function validateData(obj) {
  const errors = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, errors: ['This file is not a JSON object.'], counts: {} };
  }
  const has = (k) => obj[k] !== undefined;
  if (!has('plan') && !has('logs') && !CONFIG_KEYS.some(has)) {
    errors.push('No plan, logs, rules or athlete found in this file.');
  }
  if (has('plan')) {
    if (!Array.isArray(obj.plan)) errors.push('"plan" must be a list.');
    else {
      const ids = new Set();
      obj.plan.forEach((p, i) => {
        if (!p || typeof p.id !== 'string' || !p.id) errors.push(`Plan item ${i + 1} has no id.`);
        else if (ids.has(p.id)) errors.push(`Plan id ${p.id} appears twice.`);
        else ids.add(p.id);
        if (p && !isValidISO(p.date)) errors.push(`Plan item ${p.id || i + 1} has a bad date.`);
        if (p && !Number.isFinite(p.week)) errors.push(`Plan item ${p.id || i + 1} has no week number.`);
        if (p && typeof p.type !== 'string') errors.push(`Plan item ${p.id || i + 1} has no type.`);
      });
    }
  }
  if (has('logs')) {
    if (!Array.isArray(obj.logs)) errors.push('"logs" must be a list.');
    else obj.logs.forEach((l, i) => {
      if (!l || !isValidISO(l.date)) errors.push(`Log ${i + 1} has a bad date.`);
      if (l && typeof l.type !== 'string') errors.push(`Log ${i + 1} has no type.`);
    });
  }
  if (has('weeks') && !Array.isArray(obj.weeks)) errors.push('"weeks" must be a list.');
  if (has('rules') && !Array.isArray(obj.rules)) errors.push('"rules" must be a list.');
  if (has('zones') && !Array.isArray(obj.zones)) errors.push('"zones" must be a list.');
  return {
    ok: errors.length === 0,
    errors: errors.slice(0, 8),
    counts: {
      sessions: Array.isArray(obj.plan) ? obj.plan.length : 0,
      weeks: Array.isArray(obj.plan) ? new Set(obj.plan.map((p) => p && p.week)).size : 0,
      logs: Array.isArray(obj.logs) ? obj.logs.length : 0,
    },
  };
}

const samePlanItem = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Merge an imported file into the current data. Logs are never removed:
 * - plan: the weeks present in the file replace those weeks; other weeks stay.
 * - logs: new ones are added; a log already on the phone (same id or same
 *   date/type/distance/time) keeps the phone's version.
 * - weeks: merged by week number. athlete/zones/rules/strength: replaced if present.
 */
export function mergeData(current, incoming) {
  const next = {
    ...current,
    plan: [...(current.plan || [])],
    logs: [...(current.logs || [])],
  };
  const report = {
    planAdded: 0, planChanged: 0, planRemoved: 0, planUnchanged: 0,
    logsAdded: 0, logsKept: 0, configUpdated: [], orphanLogs: 0,
  };

  for (const k of ['athlete', 'zones', 'rules', 'strength']) {
    if (incoming[k] !== undefined) {
      if (JSON.stringify(incoming[k]) !== JSON.stringify(current[k])) report.configUpdated.push(k);
      next[k] = incoming[k];
    }
  }
  if (Array.isArray(incoming.weeks)) {
    const map = new Map((current.weeks || []).map((w) => [w.week, w]));
    incoming.weeks.forEach((w) => map.set(w.week, w));
    const merged = [...map.values()].sort((a, b) => a.week - b.week);
    if (JSON.stringify(merged) !== JSON.stringify(current.weeks || [])) report.configUpdated.push('weeks');
    next.weeks = merged;
  }

  if (Array.isArray(incoming.plan)) {
    const covered = new Set(incoming.plan.map((p) => p.week));
    const before = new Map((current.plan || []).map((p) => [p.id, p]));
    const map = new Map();
    (current.plan || []).filter((p) => !covered.has(p.week)).forEach((p) => map.set(p.id, p));
    incoming.plan.forEach((p) => map.set(p.id, { ...p }));
    next.plan = [...map.values()].sort(byDate);
    for (const p of incoming.plan) {
      const old = before.get(p.id);
      if (!old) report.planAdded++;
      else if (samePlanItem(old, p)) report.planUnchanged++;
      else report.planChanged++;
    }
    report.planRemoved = [...before.keys()].filter((id) => !map.has(id)).length;
  }

  if (Array.isArray(incoming.logs)) {
    const ids = new Set(next.logs.map((l) => l.id));
    const sigs = new Set(next.logs.map(logSignature));
    for (const raw of incoming.logs) {
      const log = normalizeLog(raw);
      if (ids.has(log.id) || sigs.has(logSignature(log))) {
        report.logsKept++;
        continue;
      }
      next.logs.push(log);
      ids.add(log.id);
      sigs.add(logSignature(log));
      report.logsAdded++;
    }
    next.logs.sort(byDate);
  }

  const planIds = new Set(next.plan.map((p) => p.id));
  report.orphanLogs = next.logs.filter((l) => l.planId && !planIds.has(l.planId)).length;
  return { next, report };
}

/** Everything, in the same shape as training-data.json, ready to re-import. */
export function buildExport(data, exportedAt = new Date().toISOString()) {
  const out = { format: FORMAT, exportedAt };
  for (const k of CONFIG_KEYS) if (data[k] !== undefined) out[k] = data[k];
  out.plan = data.plan || [];
  out.logs = data.logs || [];
  return out;
}

export function csvEscape(v) {
  if (v == null) return '';
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCSV(rows) {
  return rows.map((r) => r.map(csvEscape).join(',')).join('\r\n');
}

export const CSV_HEADER = [
  'date', 'weekday', 'week', 'status', 'type', 'plan_id', 'planned_type', 'planned_workout', 'planned_km',
  'distance_km', 'duration', 'pace_min_per_km', 'avg_hr', 'cadence', 'rpe', 'shin_pain', 'sleep_h', 'shoe',
  'strength_routine', 'exercises_done', 'notes',
];

/**
 * One row per log, plus one row per plan session with nothing logged
 * (status missed / skipped / planned), sorted by date.
 */
export function buildCSV(data, today) {
  const plan = data.plan || [];
  const logs = data.logs || [];
  const byId = new Map(plan.map((p) => [p.id, p]));
  const weeks = weekList(data);
  const weekOf = (date) => {
    const w = weeks.find((x) => date >= x.start && date <= x.end);
    return w ? w.week : '';
  };
  const rows = [];
  for (const l of logs) {
    const p = l.planId ? byId.get(l.planId) : null;
    const status = p ? sessionStatus(p, linkedLogs(p, logs), today) : 'extra';
    const ex = Array.isArray(l.exercises)
      ? `${l.exercises.filter((e) => e.done).length}/${l.exercises.length}`
      : '';
    rows.push([
      l.date, weekdayName(l.date), p ? p.week : weekOf(l.date), status, l.type, l.planId || '',
      p ? p.type : '', p ? p.workout : '', p && p.plannedKm != null ? p.plannedKm : '',
      l.distanceKm ?? '', l.duration || '', logPace(l), l.avgHR ?? '', l.cadence ?? '', l.rpe ?? '',
      l.shinPain ?? '', l.sleepH ?? '', l.shoe || '', l.session || '', ex, l.notes || '',
    ]);
  }
  for (const p of plan) {
    if (linkedLogs(p, logs).length) continue;
    rows.push([
      p.date, weekdayName(p.date), p.week, sessionStatus(p, [], today), '', p.id, p.type, p.workout,
      p.plannedKm ?? '', '', '', '', '', '', '', '', '', '', '', '', '',
    ]);
  }
  rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return '﻿' + toCSV([CSV_HEADER, ...rows]) + '\r\n';
}

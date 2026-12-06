// App state held in memory, persisted to IndexedDB on every change.
import * as db from './db.js';
import { CONFIG_KEYS, mergeData, normalizeLog } from './lib/io.js';
import { byDate } from './lib/plan.js';
import { DEFAULT_TZ, todayISO } from './lib/time.js';

export const state = {
  athlete: null,
  zones: [],
  rules: [],
  strength: {},
  weeks: [],
  plan: [],
  logs: [],
  meta: {},
};

export async function loadState() {
  const { kv, plan, logs } = await db.readAll();
  for (const k of CONFIG_KEYS) if (kv[k] !== undefined) state[k] = kv[k];
  state.meta = kv.meta || {};
  state.plan = plan.sort(byDate);
  state.logs = logs.sort(byDate);
}

export const hasData = () => state.plan.length > 0;
export const tz = () => (state.athlete && state.athlete.timezone) || DEFAULT_TZ;
export const today = () => todayISO(tz());

function snapshot() {
  const s = {};
  for (const k of CONFIG_KEYS) s[k] = state[k];
  s.plan = state.plan;
  s.logs = state.logs;
  return s;
}

/** Preview an import without saving it. */
export function previewImport(incoming) {
  return mergeData(snapshot(), incoming);
}

export async function applyImport(incoming) {
  const { next, report } = mergeData(snapshot(), incoming);
  const kv = { meta: state.meta };
  for (const k of CONFIG_KEYS) kv[k] = next[k];
  await db.writeAll({ kv, plan: next.plan, logs: next.logs });
  for (const k of CONFIG_KEYS) state[k] = next[k];
  state.plan = next.plan;
  state.logs = next.logs;
  return report;
}

export async function saveLog(raw) {
  const now = new Date().toISOString();
  const log = normalizeLog({ ...raw, updatedAt: now, createdAt: raw.createdAt || now });
  if (!raw.id) log.id = 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  await db.putLog(log);
  const i = state.logs.findIndex((l) => l.id === log.id);
  if (i >= 0) state.logs[i] = log;
  else state.logs.push(log);
  state.logs.sort(byDate);
  return log;
}

export async function removeLog(id) {
  await db.deleteLog(id);
  state.logs = state.logs.filter((l) => l.id !== id);
}

export async function setMeta(patch) {
  state.meta = { ...state.meta, ...patch };
  await db.putKV('meta', state.meta);
}

export async function resetAll() {
  await db.clearAll();
  Object.assign(state, { athlete: null, zones: [], rules: [], strength: {}, weeks: [], plan: [], logs: [], meta: {} });
}

/** Ask the browser not to evict our data. Safe to call often. */
export async function requestPersist() {
  try {
    if (!navigator.storage || !navigator.storage.persist) return null;
    if (navigator.storage.persisted && (await navigator.storage.persisted())) return true;
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}

export async function isPersisted() {
  try {
    return navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null;
  } catch {
    return null;
  }
}

// Log: a fast one-thumb form. Date, type and plan session are pre-filled;
// distance + time (typed on the number pad) give pace; chips for RPE, shin pain and shoe.
import { h, chips, fill, nudgeCard, toast, confirmSheet, icon } from '../ui.js';
import { state, today, saveLog, removeLog } from '../store.js';
import { go } from '../router.js';
import {
  addDays, fmtDay, fmtKm, formatDuration, formatDurationTyping, formatPace, isValidISO, mondayOf,
  paceSecPerKm, parseDuration, parseKm,
} from '../lib/time.js';
import { LOG_TYPES, logNudges, sessionsOn } from '../lib/plan.js';
import { openSavedSheet, planById } from './common.js';

let draft = null; // survives switching tabs
let draftKey = null;

const str = (v) => (v == null ? '' : String(v));
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const logTypeFor = (sessionType) => (LOG_TYPES.includes(sessionType) ? sessionType : 'Other');
const strengthKeys = () => Object.keys(state.strength || {});
const MOVABLE = ['Long run', 'Quality'];

function routineFor(session) {
  if (!session) return null;
  return strengthKeys().find((k) => new RegExp(`Strength\\s+${escapeRe(k)}\\b`).test(session.workout || '')) || null;
}

function exercisesFor(key) {
  const list = (state.strength || {})[key];
  return Array.isArray(list) ? list.map((name) => ({ name, done: false })) : null;
}

/** Last shoe used for this type, else the shoe whose `use` mentions it. */
function defaultShoe(type) {
  if (type === 'Strength' || type === 'Walk') return '';
  const shoes = (state.athlete && state.athlete.shoes) || [];
  const names = new Set(shoes.map((s) => s.name));
  for (let i = state.logs.length - 1; i >= 0; i--) {
    const l = state.logs[i];
    if (l.type === type && l.shoe && names.has(l.shoe)) return l.shoe;
  }
  const re = type === 'Quality' || type === 'Race' ? /quality|speed|tempo|race/i : type === 'Long run' ? /long/i : /easy/i;
  const match = shoes.find((s) => re.test(s.use || ''));
  return match ? match.name : '';
}

/** Pick the plan session a log on this date most likely belongs to. */
function autoPlan(date, type, selfId) {
  const opts = sessionsOn(state.plan, date).filter((s) => s.type !== 'Rest');
  if (!type) return opts.length ? opts[0].id : '';
  const same = opts.find((s) => logTypeFor(s.type) === type);
  if (same) return same.id;
  if (MOVABLE.includes(type)) {
    // A long run or quality session moved to another day of the same week.
    const start = mondayOf(date);
    const end = addDays(start, 6);
    const moved = state.plan.find((s) => s.date >= start && s.date <= end && s.type === type
      && !state.logs.some((l) => l.planId === s.id && l.id !== selfId));
    if (moved) return moved.id;
  }
  if (type === 'Walk' || type === 'Other') return '';
  const compatible = opts.find((s) => (s.type === 'Strength') === (type === 'Strength'));
  return compatible ? compatible.id : '';
}

function applySession(f) {
  const s = f.planId ? planById(f.planId) : null;
  if (!s) return;
  if (!f.touched.type) f.type = logTypeFor(s.type);
  if (f.type === 'Strength' && !f.touched.routine) {
    f.routine = routineFor(s);
    f.exercises = f.routine ? exercisesFor(f.routine) : null;
  }
  if (!f.touched.shoe) f.shoe = defaultShoe(f.type);
}

function fresh(date, planId) {
  const f = {
    id: null, orig: null, date, type: null, planId: '', dist: '', dur: '', hr: '', cad: '', rpe: null, shin: null,
    sleep: '', shoe: '', notes: '', routine: null, exercises: null,
    touched: { type: false, plan: false, shoe: false, routine: false },
  };
  if (planId && planById(planId)) {
    f.planId = planId;
    f.touched.plan = true;
  } else {
    f.planId = autoPlan(date, null);
  }
  applySession(f);
  if (!f.type) f.type = 'Easy';
  if (!f.touched.shoe && !f.shoe) f.shoe = defaultShoe(f.type);
  const sc = state.meta.sleepCheck;
  if (sc && sc.date === date) f.sleep = String(sc.hours);
  return f;
}

function fromLog(log) {
  return {
    id: log.id, orig: log, date: log.date, type: log.type, planId: log.planId || '',
    dist: str(log.distanceKm), dur: str(log.duration), hr: str(log.avgHR), cad: str(log.cadence),
    rpe: log.rpe ?? null, shin: log.shinPain ?? null, sleep: str(log.sleepH), shoe: log.shoe || '',
    notes: log.notes || '', routine: log.session || null,
    exercises: Array.isArray(log.exercises) ? log.exercises.map((e) => ({ ...e })) : null,
    touched: { type: true, plan: true, shoe: true, routine: true },
  };
}

const sleepNum = (s) => Number(String(s).replace(',', '.'));

function validate(f) {
  if (!isValidISO(f.date)) return 'Pick a date';
  if (!f.type) return 'Pick a type';
  if (f.type !== 'Strength') {
    if (f.dist !== '' && parseKm(f.dist) == null) return 'Distance should be a number, like 5.2';
    if (f.dur !== '' && !parseDuration(f.dur)) return 'Time should look like 40:32 or 1:05:10';
    if (f.hr !== '' && !(Number.isInteger(Number(f.hr)) && f.hr >= 30 && f.hr <= 230)) return 'Avg HR looks off';
    if (f.cad !== '' && !(Number(f.cad) >= 60 && Number(f.cad) <= 260)) return 'Cadence looks off';
  }
  if (f.sleep !== '' && !(sleepNum(f.sleep) >= 0 && sleepNum(f.sleep) <= 24)) return 'Sleep should be hours, like 7.5';
  return null;
}

function toLog(f) {
  const log = { ...(f.orig || {}) };
  Object.assign(log, {
    id: f.id || undefined,
    date: f.date,
    type: f.type,
    planId: f.planId || undefined,
    rpe: f.rpe ?? undefined,
    shinPain: f.shin ?? undefined,
    sleepH: f.sleep === '' ? undefined : sleepNum(f.sleep),
    notes: f.notes.trim() || undefined,
  });
  if (f.type === 'Strength') {
    Object.assign(log, {
      session: f.routine || undefined, exercises: f.exercises || undefined,
      distanceKm: undefined, duration: undefined, avgHR: undefined, cadence: undefined, shoe: undefined,
    });
  } else {
    const sec = parseDuration(f.dur);
    Object.assign(log, {
      session: undefined, exercises: undefined,
      distanceKm: parseKm(f.dist) ?? undefined,
      duration: sec ? formatDuration(sec) : undefined,
      avgHR: f.hr === '' ? undefined : Number(f.hr),
      cadence: f.type !== 'Walk' && f.cad !== '' ? Number(f.cad) : undefined,
      shoe: f.shoe || undefined,
    });
  }
  return log;
}

function field(text, control) {
  return h('div', h('label.label.field-label', text), control);
}

function unitInput(props, suffix) {
  return h('div.input-unit', h('input.input', { type: 'text', autocomplete: 'off', enterkeyhint: 'next', ...props }), h('span.suffix', suffix));
}

export default function logScreen(params) {
  const t = today();
  const key = params.toString();
  if (params.get('edit')) {
    const log = state.logs.find((l) => l.id === params.get('edit'));
    if (!log) {
      draft = null;
      return h('div.screen', h('header.top', h('h1', 'Log')), h('p.muted', 'That entry no longer exists.'),
        h('button.btn.btn-secondary.press', { onClick: () => go('log') }, 'New entry'));
    }
    if (!draft || draftKey !== key) {
      draft = fromLog(log);
      draftKey = key;
    }
  } else if (!draft || (key && draftKey !== key) || (!key && draft.id)) {
    draft = fresh(isValidISO(params.get('date')) ? params.get('date') : t, params.get('plan'));
    draftKey = key;
  }
  let f = draft;

  const root = h('div.screen.with-savebar');
  const nudgeBox = h('div.stack');
  const paceVal = h('div.metric-value', { style: { marginTop: 0 } }, '–');

  function updateLive() {
    const pace = formatPace(paceSecPerKm(parseKm(f.dist), parseDuration(f.dur)));
    paceVal.replaceChildren(pace || '–', pace ? h('span.unit', '/km') : '');
    const probe = { type: f.type, avgHR: f.hr, shinPain: f.shin, sleepH: f.sleep === '' ? '' : sleepNum(f.sleep) };
    nudgeBox.replaceChildren(...logNudges(probe, state, planById(f.planId)).map((n) => nudgeCard(n)));
  }

  function planSelect() {
    const sel = h('select.select', {
      'aria-label': 'Plan session',
      onChange: (e) => {
        f.planId = e.target.value;
        f.touched.plan = true;
        applySession(f);
        paint();
      },
    }, h('option', { value: '' }, 'No plan session (extra)'));
    const from = addDays(mondayOf(f.date), -7);
    const to = addDays(mondayOf(f.date), 13);
    const pool = state.plan.filter((s) => s.type !== 'Rest' && ((s.date >= from && s.date <= to) || s.id === f.planId));
    const weeks = [...new Set(pool.map((s) => s.week))];
    for (const w of weeks) {
      const group = h('optgroup', { label: `Week ${w}` });
      pool.filter((s) => s.week === w).forEach((s) => {
        group.append(h('option', { value: s.id }, `${fmtDay(s.date)} · ${s.type}${s.plannedKm ? ` ${fmtKm(s.plannedKm)} km` : ''}`));
      });
      sel.append(group);
    }
    sel.value = f.planId;
    return sel;
  }

  function strengthSection() {
    const keys = strengthKeys();
    const parts = [field('Routine', chips(keys.map((k) => ({ value: k, label: k })), f.routine, (v) => {
      f.routine = v;
      f.touched.routine = true;
      f.exercises = v ? exercisesFor(v) : null;
      paint();
    }, { cols: Math.max(1, Math.min(keys.length, 4)) }))];
    if (f.exercises) {
      const done = f.exercises.filter((e) => e.done).length;
      const all = done === f.exercises.length;
      parts.push(h('div.spread', { style: { alignItems: 'center' } },
        h('span.label', `${done} of ${f.exercises.length} done`),
        h('button.link-btn.press', {
          onClick: () => {
            f.exercises.forEach((e) => (e.done = !all));
            paint();
          },
        }, all ? 'Untick all' : 'Tick all')));
      parts.push(h('div.checklist', f.exercises.map((e) => h(`button.check.press${e.done ? '.on' : ''}`, {
        type: 'button', role: 'checkbox', 'aria-checked': e.done ? 'true' : 'false',
        onClick: () => {
          e.done = !e.done;
          paint();
        },
      }, h('span.box', icon('check', 16)), h('span.txt', e.name)))));
    }
    return h('div.form-group', parts);
  }

  function runSection() {
    const dist = unitInput({
      class: 'input-big', inputmode: 'decimal', placeholder: '0.0', value: f.dist, 'aria-label': 'Distance in km',
      onInput: (e) => { f.dist = e.target.value; updateLive(); },
    }, 'km');
    const dur = h('input.input.input-big', {
      type: 'text', inputmode: 'numeric', enterkeyhint: 'next', autocomplete: 'off', placeholder: 'mm:ss', value: f.dur,
      'aria-label': 'Time, digits only: 4032 is 40:32',
      onInput: (e) => {
        const v = formatDurationTyping(e.target.value);
        e.target.value = v;
        f.dur = v;
        updateLive();
      },
    });
    const parts = [
      h('div.grid2', field('Distance', dist), field('Time', dur)),
      h('div.pace-readout', h('span.label', 'Pace'), paceVal),
      h('div.grid2',
        field('Avg HR', unitInput({ inputmode: 'numeric', placeholder: '–', value: f.hr, 'aria-label': 'Average heart rate', onInput: (e) => { f.hr = e.target.value.trim(); updateLive(); } }, 'bpm')),
        f.type === 'Walk' ? h('div') : field('Cadence', unitInput({ inputmode: 'numeric', placeholder: 'optional', value: f.cad, 'aria-label': 'Average cadence', onInput: (e) => { f.cad = e.target.value.trim(); } }, 'spm'))),
    ];
    return h('div.form-group', parts);
  }

  function paint() {
    const isStrength = f.type === 'Strength';
    const shoes = (state.athlete && state.athlete.shoes) || [];
    const dateInput = h('input.input', {
      type: 'date', value: f.date, 'aria-label': 'Date',
      onChange: (e) => {
        if (!isValidISO(e.target.value)) return;
        f.date = e.target.value;
        if (!f.touched.plan) {
          f.planId = autoPlan(f.date, f.touched.type ? f.type : null, f.id);
          applySession(f);
        }
        paint();
      },
    });

    fill(root, 
      h('header.top',
        h('div', h('div.eyebrow', f.id ? 'Edit entry' : fmtDay(f.date)), h('h1', 'Log')),
        f.id
          ? h('button.link-btn.press', { onClick: () => history.back() }, 'Cancel')
          : h('button.link-btn.press', {
            onClick: () => {
              f = draft = fresh(today(), null);
              draftKey = '';
              paint();
            },
          }, 'Clear')),
      h('div', { style: { display: 'grid', gridTemplateColumns: '132px 1fr', gap: '10px' } }, dateInput, planSelect()),
      chips(LOG_TYPES.map((x) => ({ value: x, label: x })), f.type, (v) => {
        if (!v) return;
        f.type = v;
        f.touched.type = true;
        if (!f.touched.plan) f.planId = autoPlan(f.date, v, f.id);
        if (v === 'Strength' && !f.routine) {
          f.routine = routineFor(planById(f.planId));
          f.exercises = f.routine ? exercisesFor(f.routine) : null;
        }
        if (!f.touched.shoe) f.shoe = defaultShoe(v);
        paint();
      }, { cols: 4 }),
      isStrength ? strengthSection() : runSection(),
      field('RPE · effort 1–10', chips([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ value: n, label: n })), f.rpe, (v) => {
        f.rpe = v;
        paint();
      }, { allowClear: true, cols: 5 })),
      field('Shin pain 0–10', chips([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ value: n, label: n, cls: n > 3 ? 'hot' : '' })), f.shin, (v) => {
        f.shin = v;
        paint();
      }, { allowClear: true, cols: 6 })),
      h('div.spread', { style: { alignItems: 'center' } },
        h('label.label', { style: { margin: 0 } }, 'Sleep last night'),
        h('div', { style: { width: '120px' } }, unitInput({
          inputmode: 'decimal', placeholder: '–', value: f.sleep, 'aria-label': 'Hours of sleep last night', style: { textAlign: 'right' },
          onInput: (e) => { f.sleep = e.target.value.trim(); updateLive(); },
        }, 'h'))),
      !isStrength && shoes.length
        ? field('Shoe', chips(shoes.map((s) => ({ value: s.name, label: s.name })), f.shoe || null, (v) => {
          f.shoe = v || '';
          f.touched.shoe = true;
          paint();
        }, { allowClear: true, cls: 'wide' }))
        : null,
      field('Notes', h('textarea.textarea', {
        placeholder: 'How did it feel?', value: f.notes, rows: 3,
        onInput: (e) => { f.notes = e.target.value; },
      })),
      nudgeBox,
      f.id
        ? h('button.btn.btn-danger.press', {
          onClick: async () => {
            const ok = await confirmSheet({ title: 'Delete this entry?', body: `${f.type} on ${fmtDay(f.date)}. This can’t be undone.`, confirm: 'Delete', danger: true });
            if (!ok) return;
            await removeLog(f.id);
            draft = null;
            go('today');
            toast('Deleted');
          },
        }, 'Delete entry')
        : null,
      h('div.savebar', h('button.btn.btn-primary.btn-lg.press', { onClick: (e) => save(e.currentTarget) }, f.id ? 'Save changes' : 'Save')),
    );
    updateLive();
  }

  async function save(btn) {
    const err = validate(f);
    if (err) {
      toast(err);
      return;
    }
    btn.disabled = true;
    try {
      const wasEdit = !!f.id;
      const saved = await saveLog(toLog(f));
      draft = null;
      draftKey = null;
      const nudges = logNudges(saved, state, planById(saved.planId));
      go('today');
      toast(wasEdit ? 'Saved changes' : 'Saved');
      if (nudges.length) setTimeout(() => openSavedSheet(saved, nudges), 200);
    } catch (e) {
      btn.disabled = false;
      toast(`Couldn’t save: ${e.message}`);
    }
  }

  // Return on a text field jumps to the next one.
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    e.preventDefault();
    const inputs = [...root.querySelectorAll('input.input')];
    const next = inputs[inputs.indexOf(e.target) + 1];
    if (next) next.focus();
    else e.target.blur();
  });

  paint();
  return root;
}

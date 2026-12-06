import { test, assert } from './harness.js';
import { fixture } from './fixture.js';
import { buildCSV, buildExport, csvEscape, mergeData, normalizeLog, validateData } from '../js/lib/io.js';

const empty = () => ({ athlete: null, zones: [], rules: [], strength: {}, weeks: [], plan: [], logs: [] });

test('importing a new plan for some weeks keeps every log and the other weeks', () => {
  const cur = fixture();
  const incoming = {
    plan: [
      { id: 'b1', week: 2, date: '2025-03-11', type: 'Quality', workout: 'Tempo, longer', plannedKm: 9 },
      { id: 'b4', week: 2, date: '2025-03-15', type: 'Long run', workout: 'Easy 13 km', plannedKm: 13 },
    ],
  };
  const { next, report } = mergeData(cur, incoming);
  assert.equal(next.logs.length, cur.logs.length, 'logs untouched');
  assert.deepEqual(next.plan.map((p) => p.id), ['a1', 'a2', 'a3', 'a4', 'a5', 'b1', 'b4']);
  assert.equal(next.plan.find((p) => p.id === 'b1').plannedKm, 9);
  assert.equal(report.planChanged, 1);
  assert.equal(report.planAdded, 1);
  assert.equal(report.planRemoved, 2, 'b2 and b3 left week 2');
});

test('logs pointing at removed sessions are kept and reported', () => {
  const cur = fixture();
  cur.logs.push({ id: 'x6', date: '2025-03-13', type: 'Long run', planId: 'b2', distanceKm: 12 });
  const { next, report } = mergeData(cur, { plan: [{ id: 'b9', week: 2, date: '2025-03-13', type: 'Long run', workout: 'x', plannedKm: 12 }] });
  assert.ok(next.logs.some((l) => l.id === 'x6'));
  assert.equal(report.orphanLogs, 1);
});

test('re-importing the same file adds no duplicate logs', () => {
  const raw = fixture().logs.map(({ id, ...rest }) => rest); // like training-data.json: no ids
  const first = mergeData(empty(), { logs: raw });
  assert.equal(first.report.logsAdded, 5);
  const second = mergeData(first.next, { logs: raw });
  assert.equal(second.report.logsAdded, 0);
  assert.equal(second.report.logsKept, 5);
  assert.equal(second.next.logs.length, 5);
});

test('ids for id-less logs are stable', () => {
  const a = normalizeLog({ date: '2025-03-04', type: 'Easy', distanceKm: 5, duration: '30:00' });
  const b = normalizeLog({ date: '2025-03-04', type: 'Easy', distanceKm: 5, duration: '30:00' });
  assert.equal(a.id, b.id);
});

test('the phone’s edited log wins over an older backup', () => {
  const cur = fixture();
  cur.logs[1] = { ...cur.logs[1], distanceKm: 5.5, notes: 'edited on phone' };
  const backup = fixture();
  const { next } = mergeData(cur, { logs: backup.logs });
  const x2 = next.logs.find((l) => l.id === 'x2');
  assert.equal(x2.distanceKm, 5.5);
  assert.equal(x2.notes, 'edited on phone');
});

test('export then import into an empty phone restores everything', () => {
  const data = fixture();
  const exported = JSON.parse(JSON.stringify(buildExport(data, '2025-03-10T00:00:00Z')));
  assert.equal(exported.format, 'runlog-v1');
  const { next } = mergeData(empty(), exported);
  assert.deepEqual(next.plan.map((p) => p.id), data.plan.map((p) => p.id));
  assert.deepEqual(next.logs.map((l) => l.id), data.logs.map((l) => l.id));
  assert.deepEqual(next.rules, data.rules);
  assert.equal(next.athlete.easyHRCap, 150);
});

test('weeks merge by number', () => {
  const { next } = mergeData(fixture(), { weeks: [{ week: 2, focus: 'Peak' }, { week: 3, focus: 'Taper' }] });
  assert.deepEqual(next.weeks.map((w) => w.focus), ['Base', 'Peak', 'Taper']);
});

test('validateData catches broken files', () => {
  assert.ok(validateData(fixture()).ok);
  assert.equal(validateData(fixture()).counts.sessions, 8);
  assert.ok(!validateData([]).ok);
  assert.ok(!validateData({ hello: 1 }).ok);
  assert.ok(!validateData({ plan: [{ id: 'a', week: 1, date: '2025-02-30', type: 'Easy' }] }).ok, 'bad date');
  assert.ok(!validateData({ plan: [{ id: 'a', week: 1, date: '2025-03-01', type: 'Easy' }, { id: 'a', week: 1, date: '2025-03-02', type: 'Easy' }] }).ok, 'duplicate id');
  assert.ok(!validateData({ logs: [{ date: 'yesterday', type: 'Easy' }] }).ok);
});

test('csvEscape quotes commas, quotes and newlines', () => {
  assert.equal(csvEscape('plain'), 'plain');
  assert.equal(csvEscape('3 × 1 km, 2 min jog'), '"3 × 1 km, 2 min jog"');
  assert.equal(csvEscape('say "hi"'), '"say ""hi"""');
  assert.equal(csvEscape('a\nb'), '"a\nb"');
  assert.equal(csvEscape(null), '');
  assert.equal(csvEscape(0), '0');
});

test('CSV has every log plus unlogged plan sessions', () => {
  const csv = buildCSV(fixture(), '2025-03-10');
  assert.ok(csv.startsWith('﻿date,weekday,week,status,type'), 'BOM + header');
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 1 + 5 + 5, 'header + 5 logs + 5 sessions with no log (a4, a5, b1, b2, b3)');
  assert.ok(lines.some((l) => l.startsWith('2025-03-08,Sat,1,missed,,a4,Easy')), 'missed session row');
  assert.ok(lines.some((l) => l.startsWith('2025-03-04,Tue,1,partial,Quality,a2,Quality,Intervals,6,5.2,40:32,7:48,164')), 'log row with pace');
  assert.ok(lines.some((l) => l.startsWith('2025-03-07,Fri,1,extra,Walk')), 'walk is an extra');
});

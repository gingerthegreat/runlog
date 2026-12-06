import { test, assert } from './harness.js';
import { fixture } from './fixture.js';
import {
  currentWeek, exportDue, logNudges, longRunNudge, longRunSeries, sessionStatus, shoeMileage, slope,
  summarizeWeeks, weekList,
} from '../js/lib/plan.js';

test('weekList: Monday–Sunday bounds and focus', () => {
  const weeks = weekList(fixture());
  assert.deepEqual(weeks.map((w) => [w.week, w.start, w.end, w.focus]), [
    [1, '2025-03-03', '2025-03-09', 'Base'],
    [2, '2025-03-10', '2025-03-16', 'Build'],
  ]);
});

test('week summary: planned vs actual km', () => {
  const [w1] = summarizeWeeks(fixture(), '2025-03-10');
  assert.equal(w1.plannedKm, 25, '6 + 10 + 5 + 4');
  assert.equal(w1.actualKm, 18.1, '5.2 + 3.4 + 9.5; the walk is not running km');
  assert.equal(w1.kmPct, 72);
});

test('week summary: session states', () => {
  const [w1] = summarizeWeeks(fixture(), '2025-03-10');
  const states = Object.fromEntries(w1.sessions.map((s) => [s.session.id, s.status]));
  assert.deepEqual(states, { a1: 'done', a2: 'partial', a3: 'done', a4: 'missed', a5: 'skipped' });
  assert.deepEqual(w1.extras.map((l) => l.id), ['x3', 'x4'], 'unlinked logs are extras');
});

test('week summary: completion % counts partial as half, ignores optional', () => {
  const [w1] = summarizeWeeks(fixture(), '2025-03-10');
  assert.equal(w1.required, 4);
  assert.equal(w1.done, 2);
  assert.equal(w1.partial, 1);
  assert.equal(w1.missed, 1);
  assert.equal(w1.completionPct, 63, '(1 + 0.5 + 1 + 0) / 4 = 62.5%');
});

test('week summary: future sessions are planned, today is today, rest is rest', () => {
  const [, w2] = summarizeWeeks(fixture(), '2025-03-11');
  const states = w2.sessions.map((s) => s.status);
  assert.deepEqual(states, ['today', 'planned', 'rest']);
  assert.equal(w2.completionPct, 0);
  assert.ok(w2.isCurrent);
});

test('sessionStatus: 90% of planned km counts as done', () => {
  const s = { id: 's', date: '2025-03-04', type: 'Easy', plannedKm: 10 };
  assert.equal(sessionStatus(s, [{ distanceKm: 9 }], '2025-03-05'), 'done');
  assert.equal(sessionStatus(s, [{ distanceKm: 8.9 }], '2025-03-05'), 'partial');
  assert.equal(sessionStatus(s, [{ distanceKm: 5 }, { distanceKm: 4 }], '2025-03-05'), 'done', 'split runs add up');
});

test('sessionStatus: strength with unticked exercises is partial', () => {
  const s = { id: 's', date: '2025-03-03', type: 'Strength', plannedKm: null };
  assert.equal(sessionStatus(s, [{ exercises: [{ name: 'a', done: true }, { name: 'b', done: false }] }], '2025-03-04'), 'partial');
  assert.equal(sessionStatus(s, [{ exercises: [{ name: 'a', done: true }] }], '2025-03-04'), 'done');
  assert.equal(sessionStatus(s, [{ session: 'A' }], '2025-03-04'), 'done', 'no checklist recorded');
});

test('currentWeek clamps to the plan', () => {
  const sums = summarizeWeeks(fixture(), '2025-03-12');
  assert.equal(currentWeek(sums, '2025-03-12').week, 2);
  assert.equal(currentWeek(sums, '2025-01-01').week, 1);
  assert.equal(currentWeek(sums, '2025-06-01').week, 2);
});

test('long run nudge: missed and the week is not over', () => {
  const d = fixture();
  const n = longRunNudge(summarizeWeeks(d, '2025-03-14'), '2025-03-14', d.rules);
  assert.ok(n, 'nudge expected on Friday');
  assert.equal(n.session.id, 'b2');
  assert.ok(n.body.includes('3 days left'), n.body);
  assert.ok(/long run first/.test(n.rule));
  assert.equal(longRunNudge(summarizeWeeks(d, '2025-03-13'), '2025-03-13', d.rules), null, 'not on the day itself');
  assert.equal(longRunNudge(summarizeWeeks(d, '2025-03-17'), '2025-03-17', d.rules), null, 'not after Sunday');
  d.logs.push({ id: 'y', date: '2025-03-15', type: 'Long run', planId: 'b2', distanceKm: 6 });
  assert.equal(longRunNudge(summarizeWeeks(d, '2025-03-15'), '2025-03-15', d.rules), null, 'partial counts as done-ish');
});

test('log nudges: HR above easy, shin pain, short sleep before quality', () => {
  const d = fixture();
  const ids = (log, session) => logNudges(log, d, session).map((n) => n.id);
  assert.deepEqual(ids({ type: 'Easy', avgHR: 152 }), ['hr']);
  assert.deepEqual(ids({ type: 'Long run', avgHR: 150 }), [], 'exactly at the cap is fine');
  assert.deepEqual(ids({ type: 'Quality', avgHR: 175 }), [], 'quality runs may go above');
  assert.deepEqual(ids({ type: 'Easy', shinPain: 4 }), ['shin']);
  assert.deepEqual(ids({ type: 'Easy', shinPain: 3 }), []);
  assert.ok(/Stress-fracture/.test(logNudges({ type: 'Easy', shinPain: 6 }, d)[0].body));
  assert.deepEqual(ids({ type: 'Quality', sleepH: 4.5 }), ['sleep']);
  assert.deepEqual(ids({ type: 'Easy', sleepH: 4.5 }, { type: 'Quality' }), ['sleep'], 'quality day by plan');
  assert.deepEqual(ids({ type: 'Easy', sleepH: 4.5 }), []);
  assert.deepEqual(ids({ type: 'Quality', sleepH: '' }), [], 'blank sleep is not zero');
});

test('Sunday export reminder', () => {
  assert.equal(exportDue('2025-03-09', null), true);
  assert.equal(exportDue('2025-03-09', '2025-03-03'), false, 'exported this week');
  assert.equal(exportDue('2025-03-09', '2025-03-02'), true, 'last export was last week');
  assert.equal(exportDue('2025-03-08', null), false, 'only on Sundays');
});

test('long-run series and shoe mileage', () => {
  const d = fixture();
  const lr = longRunSeries(summarizeWeeks(d, '2025-03-10'));
  assert.deepEqual(lr, [{ week: 1, planned: 10, actual: 9.5 }, { week: 2, planned: 12, actual: null }]);
  const shoes = shoeMileage(d.athlete.shoes, d.logs);
  assert.deepEqual(shoes.map((s) => [s.name, s.logged, s.total]), [['Shoe A', 12.9, 112.9], ['Shoe B', 5.2, 55.2]]);
});

test('slope sign follows the trend', () => {
  assert.ok(slope([150, 148, 146]) < 0);
  assert.ok(slope([140, 145]) > 0);
  assert.equal(slope([147]), 0);
});

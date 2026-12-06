import { test, assert } from './harness.js';
import {
  addDays, daysBetween, formatDuration, formatDurationTyping, formatPace, logPace, mondayOf, paceSecPerKm,
  parseDuration, parseKm, todayISO, weekday,
} from '../js/lib/time.js';

test('parseDuration: mm:ss and h:mm:ss', () => {
  assert.equal(parseDuration('40:32'), 2432);
  assert.equal(parseDuration('1:05:10'), 3910);
  assert.equal(parseDuration(' 27:47 '), 1667);
  assert.equal(parseDuration('75:30'), 4530, 'minutes past 60 without hours');
});

test('parseDuration: digits from the number pad', () => {
  assert.equal(parseDuration('4032'), 2432);
  assert.equal(parseDuration('403'), 243);
  assert.equal(parseDuration('10510'), 3910);
  assert.equal(parseDuration('45'), 2700, 'one or two digits mean minutes');
});

test('parseDuration: decimal-pad separators', () => {
  assert.equal(parseDuration('40.32'), 2432);
  assert.equal(parseDuration('1,05,10'), 3910);
});

test('parseDuration: rejects impossible or empty input', () => {
  for (const bad of ['', '   ', null, undefined, 'abc', '0', '0:00', '40:75', '1:60:00', '1234567', '12:3:4:5']) {
    assert.equal(parseDuration(bad), null, `input ${JSON.stringify(bad)}`);
  }
});

test('formatDuration', () => {
  assert.equal(formatDuration(2432), '40:32');
  assert.equal(formatDuration(3910), '1:05:10');
  assert.equal(formatDuration(59), '0:59');
  assert.equal(formatDuration(3600), '1:00:00');
  assert.equal(formatDuration(0), '');
});

test('formatDurationTyping inserts colons from the right', () => {
  const cases = { '': '', '4': '4', '40': '40', '403': '4:03', '4032': '40:32', '10510': '1:05:10', '40:3': '4:03', '1234567': '12:34:56', '0403': '4:03' };
  for (const [input, out] of Object.entries(cases)) assert.equal(formatDurationTyping(input), out, `typing ${input}`);
});

test('typed digits round-trip through parse', () => {
  for (const digits of ['403', '4032', '10510', '235959']) {
    assert.equal(parseDuration(formatDurationTyping(digits)), parseDuration(digits), digits);
  }
});

test('pace in min/km', () => {
  assert.equal(formatPace(paceSecPerKm(5.2, 2432)), '7:48');
  assert.equal(formatPace(paceSecPerKm(21.1, 7200)), '5:41', 'a 2-hour half marathon');
  assert.equal(formatPace(359.6), '6:00', 'rounds 59.6 s up to the next minute');
  assert.equal(logPace({ distanceKm: 6.2, duration: '47:18' }), '7:38');
  assert.equal(paceSecPerKm(0, 2432), null);
  assert.equal(paceSecPerKm(5, null), null);
  assert.equal(logPace({ distanceKm: 5 }), '');
});

test('parseKm accepts comma or dot', () => {
  assert.equal(parseKm('5,2'), 5.2);
  assert.equal(parseKm('5.'), 5);
  assert.equal(parseKm('.5'), 0.5);
  assert.equal(parseKm('10'), 10);
  assert.equal(parseKm(''), null);
  assert.equal(parseKm('abc'), null);
  assert.equal(parseKm('-3'), null);
});

test('todayISO uses Manila time, not the device zone', () => {
  assert.equal(todayISO('Asia/Manila', new Date('2026-12-05T15:59:00Z')), '2026-12-05');
  assert.equal(todayISO('Asia/Manila', new Date('2026-12-05T16:00:00Z')), '2026-12-06');
});

test('date arithmetic', () => {
  assert.equal(weekday('2025-03-03'), 0, 'Monday');
  assert.equal(weekday('2025-03-09'), 6, 'Sunday');
  assert.equal(mondayOf('2025-03-09'), '2025-03-03');
  assert.equal(addDays('2024-02-28', 1), '2024-02-29');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(daysBetween('2026-12-05', '2027-02-14'), 71);
});

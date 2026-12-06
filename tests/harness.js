// A zero-dependency test harness that runs in the browser (tests/index.html)
// and in Node (node tests/run.mjs).
const tests = [];

export function test(name, fn) {
  tests.push({ name, fn });
}

const show = (v) => JSON.stringify(v);

export const assert = {
  equal(actual, expected, msg) {
    if (actual !== expected) throw new Error(`${msg ? msg + ': ' : ''}expected ${show(expected)}, got ${show(actual)}`);
  },
  deepEqual(actual, expected, msg) {
    if (show(actual) !== show(expected)) throw new Error(`${msg ? msg + ': ' : ''}expected ${show(expected)}, got ${show(actual)}`);
  },
  ok(value, msg) {
    if (!value) throw new Error(msg || `expected a truthy value, got ${show(value)}`);
  },
  close(actual, expected, eps = 1e-9, msg) {
    if (Math.abs(actual - expected) > eps) throw new Error(`${msg ? msg + ': ' : ''}expected ≈${expected}, got ${actual}`);
  },
};

export async function run() {
  const results = [];
  for (const t of tests) {
    try {
      await t.fn();
      results.push({ name: t.name, ok: true });
    } catch (e) {
      results.push({ name: t.name, ok: false, error: e.message });
    }
  }
  return results;
}

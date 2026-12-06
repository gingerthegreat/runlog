// First launch: pick training-data.json from the Files app and load it into IndexedDB.
import { h, icon, pickTextFile, toast } from '../ui.js';
import { applyImport, requestPersist } from '../store.js';
import { validateData } from '../lib/io.js';

export default function setupScreen({ onDone }) {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const errors = h('div.stack');
  const btn = h('button.btn.btn-primary.btn-lg.press', { onClick: () => pick() }, 'Load my data');

  const fail = (lines) => errors.replaceChildren(...lines.map((e) => h('p.err', e)));

  async function pick() {
    errors.replaceChildren();
    const file = await pickTextFile();
    if (!file) return;
    let obj;
    try {
      obj = JSON.parse(file.text);
    } catch {
      fail([`${file.name} isn’t a JSON file. Pick training-data.json.`]);
      return;
    }
    const v = validateData(obj);
    if (!v.ok) return fail(v.errors);
    if (!Array.isArray(obj.plan) || !obj.plan.length) return fail(['This file has no training plan in it.']);
    btn.disabled = true;
    btn.textContent = 'Loading…';
    try {
      const report = await applyImport(obj);
      await requestPersist();
      toast(`Loaded ${v.counts.sessions} sessions and ${report.logsAdded} logs`);
      onDone();
    } catch (e) {
      btn.disabled = false;
      btn.textContent = 'Load my data';
      fail([`Couldn’t save the data: ${e.message}`]);
    }
  }

  return h('div.setup',
    h('img.mark', { src: 'icons/icon-192.png', alt: '' }),
    h('div.stack', { style: { gap: '8px' } },
      h('h1', 'Run Log'),
      h('p', 'Your training plan and log, stored only on this phone. No account, works offline.')),
    ios && !standalone
      ? h('div.nudge',
        h('div.nudge-head', icon('warn', 18), h('strong', 'Add to Home Screen first')),
        h('p', 'Tap Share, then Add to Home Screen, and open Run Log from the new icon. Load your data there: the Home Screen app keeps its own storage, separate from Safari.'))
      : null,
    h('div.card.stack',
      h('div.label', 'Load my data'),
      h('p', { style: { color: 'var(--text)' } }, 'Pick training-data.json from the Files app. Save it there first from email or Google Drive.'),
      btn,
      errors),
    h('p', { style: { fontSize: '13px' } }, 'The file is read on this phone and saved to its storage. Nothing is uploaded.'));
}

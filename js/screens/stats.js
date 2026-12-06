// Stats: weekly planned vs actual km, long-run progression, this week's completion,
// shoe mileage, and avg HR on easy runs. Charts are hand-built SVG (no library).
import { h, s, label, fill } from '../ui.js';
import { state, today } from '../store.js';
import { fmtDay, fmtKm, fmtKm1 } from '../lib/time.js';
import { currentWeek, easyHRSeries, longRunSeries, shoeMileage, slope, summarizeWeeks } from '../lib/plan.js';

const C = {
  actual: '#FF6A13',
  planned: '#5A5A60',
  surface: '#151518',
  grid: '#2A2A2F',
  text: '#F4F4F5',
  muted: '#8E8E93',
  warn: '#FF9F0A',
  hilite: '#1E1E22',
};
const W = 340;
const PAD = { l: 28, r: 6, t: 10, b: 22 };

function niceMax(v, step) {
  return Math.max(step, Math.ceil((v || 0) / step) * step);
}

/** Column with a 4px rounded data end and a square baseline. */
function columnPath(x, y, w, hgt) {
  const r = Math.min(4, w / 2, hgt);
  const b = y + hgt;
  return `M${x},${b}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${b}Z`;
}

function yAxis(svg, max, step, H, fmt = (v) => v) {
  for (let v = 0; v <= max; v += step) {
    const y = PAD.t + (H - PAD.t - PAD.b) * (1 - v / max);
    svg.append(s('line', { class: 'grid', x1: PAD.l, x2: W - PAD.r, y1: y, y2: y }));
    svg.append(s('text', { x: PAD.l - 6, y: y + 3.5, 'text-anchor': 'end' }, fmt(v)));
  }
}

function legend(items) {
  return h('div.legend', items.map(([name, color, shape]) => h('span',
    h('i', { style: { background: color, borderRadius: shape === 'dot' ? '50%' : '3px' } }), name)));
}

/* ---------- Weekly km ---------- */
function weeklyChart(sums, cur) {
  const H = 180;
  const n = sums.length;
  const max = Math.max(...sums.map((w) => Math.max(w.plannedKm, w.actualKm)));
  const step = max > 40 ? 10 : 5;
  const yMax = niceMax(max, step);
  const gw = (W - PAD.l - PAD.r) / n;
  const bw = Math.min(12, (gw - 8) / 2);
  const plotH = H - PAD.t - PAD.b;
  const yOf = (v) => PAD.t + plotH * (1 - v / yMax);
  let selected = cur ? cur.week : sums[0].week;
  const readout = h('div.readout');
  const holder = h('div');

  const draw = () => {
    const svg = s('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Planned and actual km for each week' });
    sums.forEach((w, i) => {
      if (w.week === selected) {
        svg.append(s('rect', { x: PAD.l + i * gw + 1, y: PAD.t, width: gw - 2, height: plotH, rx: 6, fill: C.hilite }));
      }
    });
    yAxis(svg, yMax, step, H);
    sums.forEach((w, i) => {
      const x0 = PAD.l + i * gw + (gw - (bw * 2 + 2)) / 2;
      if (w.plannedKm > 0) svg.append(s('path', { d: columnPath(x0, yOf(w.plannedKm), bw, plotH + PAD.t - yOf(w.plannedKm)), fill: C.planned }));
      if (w.actualKm > 0) svg.append(s('path', { d: columnPath(x0 + bw + 2, yOf(w.actualKm), bw, plotH + PAD.t - yOf(w.actualKm)), fill: C.actual }));
      svg.append(s('text', {
        x: PAD.l + i * gw + gw / 2, y: H - 6, 'text-anchor': 'middle',
        class: w.week === selected ? 'now-label' : null,
      }, w.week));
      svg.append(s('rect', {
        x: PAD.l + i * gw, y: 0, width: gw, height: H, fill: 'transparent', style: 'cursor:pointer',
        onClick: () => { selected = w.week; draw(); },
      }));
    });
    holder.replaceChildren(svg);
    const w = sums.find((x) => x.week === selected);
    fill(readout, 
      h('span.muted', `Week ${w.week} · `),
      h('span', fmtKm1(w.actualKm)), h('span.muted', ` of ${fmtKm1(w.plannedKm)} km`),
      w.isCurrent ? h('span.muted', ' · this week') : null);
  };
  draw();
  return h('div.card.stack',
    h('div', label('Weekly km'), h('div.muted', { style: { fontSize: '13px', marginTop: '2px' } }, 'Runs only. Walks are not counted. Tap a week.')),
    readout, holder,
    legend([['Planned', C.planned], ['Actual', C.actual]]));
}

/* ---------- Long runs ---------- */
function lineChart({ series, n, yMax, step, H, xLabel, onPick, refLine, selectedIdx }) {
  const plotH = H - PAD.t - PAD.b;
  const gw = (W - PAD.l - PAD.r) / n;
  const xOf = (i) => PAD.l + i * gw + gw / 2;
  const yMin = refLine && refLine.min != null ? refLine.min : 0;
  const yOf = (v) => PAD.t + plotH * (1 - (v - yMin) / (yMax - yMin));
  const svg = s('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img' });
  if (selectedIdx != null) svg.append(s('rect', { x: xOf(selectedIdx) - gw / 2 + 1, y: PAD.t, width: gw - 2, height: plotH, rx: 6, fill: C.hilite }));
  for (let v = yMin; v <= yMax; v += step) {
    const y = yOf(v);
    svg.append(s('line', { class: 'grid', x1: PAD.l, x2: W - PAD.r, y1: y, y2: y }));
    svg.append(s('text', { x: PAD.l - 6, y: y + 3.5, 'text-anchor': 'end' }, v));
  }
  if (refLine && refLine.value != null) {
    const y = yOf(refLine.value);
    svg.append(s('line', { x1: PAD.l, x2: W - PAD.r, y1: y, y2: y, stroke: C.warn, 'stroke-width': 1 }));
    svg.append(s('text', { x: PAD.l + 3, y: y - 4, 'text-anchor': 'start' }, refLine.label));
  }
  for (const ser of series) {
    let d = '';
    let pen = false;
    ser.values.forEach((v, i) => {
      if (v == null) { pen = false; return; }
      d += `${pen ? 'L' : 'M'}${xOf(i)},${yOf(v)}`;
      pen = true;
    });
    if (d) svg.append(s('path', { d, fill: 'none', stroke: ser.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    ser.values.forEach((v, i) => {
      if (v == null) return;
      const fill = ser.pointColor ? ser.pointColor(v, i) : ser.color;
      svg.append(s('circle', { cx: xOf(i), cy: yOf(v), r: 4, fill, stroke: C.surface, 'stroke-width': 2 }));
    });
  }
  for (let i = 0; i < n; i++) {
    const lbl = xLabel(i);
    if (lbl !== '') svg.append(s('text', { x: xOf(i), y: H - 6, 'text-anchor': 'middle', class: i === selectedIdx ? 'now-label' : null }, lbl));
    svg.append(s('rect', { x: xOf(i) - gw / 2, y: 0, width: gw, height: H, fill: 'transparent', style: 'cursor:pointer', onClick: () => onPick(i) }));
  }
  return svg;
}

function longRunCard(sums, cur) {
  const data = longRunSeries(sums);
  const max = Math.max(...data.map((d) => Math.max(d.planned || 0, d.actual || 0)));
  const yMax = niceMax(max, 5);
  let sel = Math.max(0, sums.findIndex((w) => cur && w.week === cur.week));
  const holder = h('div');
  const readout = h('div.readout');
  const draw = () => {
    holder.replaceChildren(lineChart({
      series: [
        { color: C.planned, values: data.map((d) => d.planned) },
        { color: C.actual, values: data.map((d) => d.actual) },
      ],
      n: data.length, yMax, step: 5, H: 170, selectedIdx: sel,
      xLabel: (i) => data[i].week,
      onPick: (i) => { sel = i; draw(); },
    }));
    const d = data[sel];
    fill(readout, 
      h('span.muted', `Week ${d.week} · `),
      h('span', d.actual ? `${fmtKm(d.actual)} km` : '–'),
      h('span.muted', d.planned ? ` of ${fmtKm(d.planned)} km planned` : ' · no long run planned'));
  };
  draw();
  return h('div.card.stack',
    h('div', label('Long-run progression'), h('div.muted', { style: { fontSize: '13px', marginTop: '2px' } }, 'Longest long run or race each week')),
    readout, holder,
    legend([['Planned', C.planned, 'dot'], ['Done', C.actual, 'dot']]));
}

/* ---------- Easy HR ---------- */
function hrCard() {
  const cap = Number(state.athlete && state.athlete.easyHRCap) || null;
  const pts = easyHRSeries(state.logs);
  const head = h('div', label('Avg HR on easy runs'),
    h('div.muted', { style: { fontSize: '13px', marginTop: '2px' } }, 'Easy, long and optional runs'));
  if (!pts.length) return h('div.card.stack', head, h('p.muted', 'Log an easy run with avg HR to see the trend.'));
  const hrs = pts.map((p) => p.hr);
  const lo = Math.floor((Math.min(...hrs, cap || Infinity) - 6) / 5) * 5;
  const hi = Math.ceil((Math.max(...hrs, cap || 0) + 4) / 5) * 5;
  const step = hi - lo > 30 ? 10 : 5;
  const last = pts.slice(-5);
  const avg = Math.round(last.reduce((t, p) => t + p.hr, 0) / last.length);
  const sl = slope(hrs);
  const trendText = pts.length < 3
    ? 'Need 3+ runs for a trend'
    : Math.abs(sl) < 0.3 ? 'Holding steady' : `${sl < 0 ? 'Falling' : 'Rising'} ${Math.abs(sl).toFixed(1)}/run`;
  let sel = pts.length - 1;
  const holder = h('div');
  const readout = h('div.readout');
  const draw = () => {
    holder.replaceChildren(lineChart({
      series: [{
        color: '#C7C7CC', values: hrs,
        pointColor: (v) => (cap && v > cap ? C.warn : C.text),
      }],
      n: pts.length, yMax: hi, step, H: 170, selectedIdx: sel,
      refLine: { min: lo, value: cap, label: cap ? `cap ${cap}` : '' },
      xLabel: (i) => (i === 0 || i === pts.length - 1 || i === sel ? fmtDay(pts[i].date).split(' ').slice(1).join(' ') : ''),
      onPick: (i) => { sel = i; draw(); },
    }));
    const p = pts[sel];
    fill(readout, 
      h('span', `${p.hr} bpm`),
      h('span.muted', ` · ${fmtDay(p.date)} · ${fmtKm(p.km)} km`),
      cap && p.hr > cap ? h('span', { style: { color: C.warn } }, ' · above easy') : null);
  };
  draw();
  return h('div.card.stack', head,
    h('div.grid2',
      h('div', label(`Avg of last ${last.length}`), h('div.metric-value', avg, h('span.unit', 'bpm'))),
      h('div', label('Trend'), h('div', { style: { fontWeight: 650, marginTop: '5px' } }, trendText))),
    readout, holder);
}

/* ---------- Completion + shoes ---------- */
function completionCard(w) {
  const pct = w.plannedKm ? Math.min(100, (w.actualKm / w.plannedKm) * 100) : 0;
  return h('div.card.stack',
    label(`Week ${w.week} completion`),
    h('div.spread', { style: { alignItems: 'flex-end' } },
      h('div.stat-big', `${w.completionPct}`, h('span.unit', { style: { fontSize: '20px' } }, '%')),
      h('div', { style: { textAlign: 'right' } },
        h('div', { style: { fontWeight: 650 } }, `${w.done} done · ${w.partial} partial · ${w.missed} missed`),
        h('div.muted', { style: { fontSize: '14px' } }, `of ${w.required} sessions · optional not counted`))),
    h('div.bar', h('i', { style: { width: `${pct}%` } })),
    h('div.spread',
      h('span.muted', { style: { fontSize: '14px' } }, 'Run km'),
      h('span.week-km', fmtKm1(w.actualKm), h('span.muted', ` / ${fmtKm1(w.plannedKm)} km`))));
}

function shoesCard() {
  const shoes = shoeMileage(state.athlete && state.athlete.shoes, state.logs);
  if (!shoes.length) return null;
  return h('div.card.stack',
    label('Shoe mileage'),
    shoes.map((sh) => h('div.shoe',
      h('div.spread', { style: { alignItems: 'baseline' } },
        h('div', { style: { fontWeight: 650 } }, sh.name),
        h('div.metric-value', { style: { marginTop: 0 } }, fmtKm1(sh.total), h('span.unit', 'km'))),
      h('div.muted', { style: { fontSize: '14px' } }, `${fmtKm1(sh.startKm)} start + ${fmtKm1(sh.logged)} logged${sh.use ? ` · ${sh.use}` : ''}`))));
}

export default function statsScreen() {
  const t = today();
  const sums = summarizeWeeks(state, t);
  const cur = currentWeek(sums, t);
  const root = h('div.screen', h('header.top', h('div', h('div.eyebrow', 'Training'), h('h1', 'Stats'))));
  if (!sums.length) {
    root.append(h('p.muted', 'No plan loaded.'));
    return root;
  }
  if (cur) root.append(completionCard(cur));
  root.append(weeklyChart(sums, cur));
  root.append(longRunCard(sums, cur));
  root.append(hrCard());
  const shoes = shoesCard();
  if (shoes) root.append(shoes);
  return root;
}

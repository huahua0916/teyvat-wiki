import { statLabels } from '../engine.ts';

// Subtract the numbers as shown on screen so the three columns always agree.
function comparison(before, after, unit = '', precision = unit === '%' ? 1 : 0) {
  const scale = 10 ** precision;
  const fmt = (n) => (n / scale).toLocaleString('zh-CN', {
    minimumFractionDigits: precision === 1 ? 1 : 0, maximumFractionDigits: precision
  }) + unit;
  const current = Math.round(after * scale);
  const known = Number.isFinite(before);
  const initial = known ? Math.round(before * scale) : 0;
  const diff = known ? current - initial : 0;
  return {
    before: known ? fmt(initial) : '—', after: fmt(current), known, diff,
    change: diff ? (diff > 0 ? '+' : '−') + fmt(Math.abs(diff)) : '—',
    tone: diff > 0 ? 'lp-up' : diff < 0 ? 'lp-down' : ''
  };
}

export function statComparison(key, before, after) {
  return statLabels[key].includes('%')
    ? comparison(Number.isFinite(before) ? before * 100 : undefined, after * 100, '%')
    : comparison(before, after);
}

function extraValues(result) {
  const rows = new Map();
  function add(label, value, unit) {
    const key = label + unit;
    rows.set(key, { label, unit, value: (rows.get(key)?.value ?? 0) + value });
  }
  for (const row of result.special) add(row.label, row.value, row.unit);
  for (const [label, value] of Object.entries(result.other)) add(label, value, '%');
  for (const source of result.additional) {
    for (const [label, value] of Object.entries(source.other)) add(label, value, '%');
  }
  return rows;
}

export function panelChanges(before, after, stats) {
  const changes = [];
  for (const [key, label] of stats) {
    const row = statComparison(key, before.panel[key], after.panel[key]);
    if (row.diff) changes.push({ label, ...row });
  }
  const first = extraValues(before), last = extraValues(after);
  for (const [key, { label, unit }] of new Map([...first, ...last])) {
    const row = comparison(first.get(key)?.value ?? 0, last.get(key)?.value ?? 0, unit, 2);
    if (row.diff) changes.push({ label, ...row });
  }
  return changes;
}

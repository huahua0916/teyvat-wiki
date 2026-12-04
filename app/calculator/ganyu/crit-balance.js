import tables from '../../domain/artifact-values.json' with { type: 'json' };
import { mainRank, pieceLevel } from './precision.js';

const isCrit = (stat) => stat === 'cr' || stat === 'cd';
const rateOf = (affix) => (affix.stat === 'cr' ? affix.value : 0);
const opposite = (stat) => (stat === 'cr' ? 'cd' : 'cr');
const tablesByRollCount = new Map();

// Prefer the closest tier total and the fewest rolls for indistinguishable totals.
// An unrecognised manual entry stays one transferable amount.
function rollAmounts(row, rank, maxRolls) {
  const tiers = tables.sub[rank]?.[row.stat];
  if (!tiers?.length) return [row.value];
  const key = [rank, row.stat, maxRolls].join('/');
  if (!tablesByRollCount.has(key)) {
    const totals = new Map();
    function visit(start, rolls, total) {
      if (rolls.length && (!totals.has(total) || totals.get(total).length > rolls.length))
        totals.set(total, rolls);
      if (rolls.length === maxRolls) return;
      for (let i = start; i < tiers.length; i++) visit(i, [...rolls, tiers[i]], total + tiers[i]);
    }
    visit(0, [], 0);
    tablesByRollCount.set(key, totals);
  }
  const target = row.value * 100;
  let error = 5.01,
    best;
  for (const [sum, rolls] of tablesByRollCount.get(key)) {
    const diff = Math.abs(sum - target);
    if (diff < error || (diff === error && rolls.length < best?.length)) {
      error = diff;
      best = rolls;
    }
  }
  if (!best) return [row.value];
  const sum = best.reduce((a, b) => a + b, 0);
  return best.map((n) => (row.value * n) / sum);
}

function pieceOptions(piece, index) {
  const active = piece.subs.map((s, i) => (isCrit(s.stat) && s.value > 0 ? i : -1)).filter((i) => i >= 0);
  const originalRate = [piece.main, ...piece.subs].reduce((n, s) => n + rateOf(s), 0);
  const options = new Map([[Math.round(originalRate * 1000), { rate: originalRate, piece }]]);
  const subBudget = active.reduce(
    (n, i) => n + piece.subs[i].value / (piece.subs[i].stat === 'cd' ? 2 : 1),
    0,
  );
  const allotments = new Set([0, subBudget]);
  if (active.length === 2) {
    const rank = mainRank(piece),
      limit = Math.min(6, Math.max(1, rank - 4 + Math.floor(pieceLevel(piece) / 4)));
    const lines = active.map((i) => piece.subs[i]);
    let units = lines.flatMap((line) =>
      rollAmounts(line, rank, limit).map((v) => v / (line.stat === 'cd' ? 2 : 1)),
    );
    // Two filled lines need an initial roll each. Keep ambiguous totals whole
    // if splitting them would require more rolls than the piece could have.
    if (units.length > limit + 1) units = lines.map((line) => line.value / (line.stat === 'cd' ? 2 : 1));
    const sums = new Set([0]);
    for (const unit of units) for (const v of [...sums]) sums.add(v + unit);
    allotments.clear();
    for (const v of sums) if (v > 1e-8 && subBudget - v > 1e-8) allotments.add(v);
  }
  const mains = [piece.main];
  if (index === 4 && isCrit(piece.main.stat) && piece.main.value > 0) {
    mains.push({
      stat: opposite(piece.main.stat),
      value: piece.main.value * (piece.main.stat === 'cr' ? 2 : 0.5),
    });
  }
  for (const main of mains)
    for (const rate of allotments) {
      const damage = 2 * (subBudget - rate);
      if ((main.stat === 'cr' && rate > 1e-8) || (main.stat === 'cd' && damage > 1e-8)) continue;
      const affixes = [];
      if (rate > 1e-8) affixes.push({ stat: 'cr', value: rate });
      if (damage > 1e-8) affixes.push({ stat: 'cd', value: damage });
      if (affixes.length !== active.length) continue;
      const total = rate + rateOf(main),
        key = Math.round(total * 1000);
      if (options.has(key)) continue;
      const subs = piece.subs.slice();
      active.forEach((slot, i) => {
        subs[slot] = affixes[i];
      });
      options.set(key, { rate: total, piece: { ...piece, main, subs } });
    }
  return [...options.values()];
}

export function critPlans(artifacts) {
  // Equal total rate at a fixed double-crit budget gives the same damage. Keep one representative.
  let plans = [{ rate: 0, previous: null }];
  for (const [i, piece] of artifacts.entries()) {
    const options = pieceOptions(piece, i),
      next = new Map();
    for (const previous of plans)
      for (const option of options) {
        const rate = previous.rate + option.rate,
          key = Math.round(rate * 1000);
        if (!next.has(key)) next.set(key, { rate, previous, piece: option.piece });
      }
    plans = [...next.values()];
  }
  return plans.sort((a, b) => a.rate - b.rate);
}

function piecesFor(plan) {
  const pieces = [];
  for (let node = plan; node.previous; node = node.previous) pieces.push(node.piece);
  return pieces.reverse();
}

export function balancedHit(plans, evaluate) {
  const first = plans[0],
    base = evaluate(piecesFor(first));
  // Starting at the smallest artifact rate makes the engine's capped hit rate sufficient,
  // including guaranteed critical hits. All other damage factors stay fixed.
  const ideal = Math.max(0, Math.min(1 - base.cr, (base.cd / 2 - base.cr) / 2));
  const target = first.rate + ideal * 100;
  let lo = 0,
    hi = plans.length - 1;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (plans[mid].rate < target) lo = mid + 1;
    else hi = mid;
  }
  const score = (plan) => {
    const delta = (plan.rate - first.rate) / 100;
    return Math.min(1, base.cr + delta) * (base.cd - 2 * delta);
  };
  const upper = plans[lo],
    lower = plans[Math.max(0, lo - 1)];
  const best = score(upper) > score(lower) ? upper : lower;
  return best === first ? base : evaluate(piecesFor(best));
}

export function closestBand(bands, target) {
  let best = null;
  for (const band of bands) {
    if (
      best === null ||
      Math.abs(band - target) < Math.abs(best - target) ||
      (Math.abs(band - target) === Math.abs(best - target) && band < best)
    )
      best = band;
  }
  return best;
}

export function commonCritBand(options) {
  if (!options.length) return null;
  const shared = [...options[0].bands.keys()].filter((band) =>
    options.every((weapon) => weapon.bands.has(band)),
  );
  const exact = shared.filter((band) => options.every((weapon) => weapon.bands.get(band).difference <= 1e-9));
  return closestBand(exact.length ? exact : shared, 800);
}

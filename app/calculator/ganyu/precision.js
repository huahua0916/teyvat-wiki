import statTables from '../../domain/artifact-values.json' with { type: 'json' };
import { sets } from '../engine.ts';
const rarities = new Map(sets.map(set => [set.id, set.rarity]));
const rollBuckets = new Map();
const flatStat = stat => ['hp', 'atk', 'def', 'em'].includes(stat);
const mainRank = p => p.rarity || rarities.get(p.set) || 0;
const rankCap = rank => [0, 4, 4, 12, 16, 20][rank] || 0;
const pieceLevel = p => p.level ?? rankCap(mainRank(p));
function renderedNumber(stat, value) {
  const scale = flatStat(stat) ? 1 : 10;
  return Math.round(Math.fround(Math.fround(value) * scale)) / scale;
}
function fieldNumber(row) {
  return row.input ?? row.shown ?? renderedNumber(row.stat, row.value);
}
function displayAffix(row) {
  const value = row.shown ?? renderedNumber(row.stat, row.input ?? row.value);
  return flatStat(row.stat) ? String(value) : Number(value).toFixed(1) + '%';
}
// Keep all distinct unrounded totals per display value. Float32 accumulation also
// accounts for boundary cases where a different roll order changes the final digit.
function rollLookup(rank, stat, maxCount) {
  const key = [rank, stat, maxCount].join('/');
  if (rollBuckets.has(key)) return rollBuckets.get(key);
  const totals = new Map(),
    exact = new Set();
  const tiers = statTables.sub[rank]?.[stat] || [];
  const percent = !flatStat(stat);
  function addRolls(count, sum, game) {
    if (count === maxCount) return;
    for (const tier of tiers) {
      const next = sum + tier,
        amount = tier / 100;
      const part = percent ? Math.fround(Math.fround(amount / 100) * 100) : amount;
      const nextGame = Math.fround(game + part);
      const display = renderedNumber(stat, nextGame);
      if (!totals.has(display)) totals.set(display, new Set());
      totals.get(display).add(next);
      exact.add(next);
      addRolls(count + 1, next, nextGame);
    }
  }
  addRolls(0, 0, 0);
  const bucket = {
    totals,
    exact
  };
  rollBuckets.set(key, bucket);
  return bucket;
}
function manualRow(piece, stat, input) {
  if (!input) return {
    stat,
    value: 0
  };
  const rank = mainRank(piece);
  const totalRolls = Math.max(0, rank - 1) + Math.floor(pieceLevel(piece) / 4);
  const maxCount = totalRolls > 0 ? Math.max(1, totalRolls - 3) : 0;
  const pool = rollLookup(rank, stat, maxCount);
  const step = flatStat(stat) ? 1 : 10;
  let value;
  if (Math.abs(input * step - Math.round(input * step)) < 1e-8) {
    const choices = pool.totals.get(input);
    if (choices?.size === 1) value = choices.values().next().value / 100;
  } else if (Math.abs(input * 100 - Math.round(input * 100)) < 1e-7 && pool.exact.has(Math.round(input * 100))) {
    value = input;
  }
  return {
    stat,
    input,
    value: value ?? input,
    precision: value === undefined ? 'display' : 'resolved'
  };
}
export { mainRank, rankCap, pieceLevel, renderedNumber, fieldNumber, displayAffix, manualRow };


export function fillMaxMain(piece) {
  piece.main.value = statTables.main[mainRank(piece)]?.[piece.main.stat]?.[pieceLevel(piece)] ?? 0;
}

// Normalize older manual entries once, using the same precision as the equipment editor.
export function prepareBuild(build) {
  for (const piece of build?.artifacts ?? []) {
    if (!rarities.get(piece.set)) continue;
    for (const [i, row] of piece.subs.entries()) {
      if (row.value && !row.precision) piece.subs[i] = manualRow(piece, row.stat, row.input ?? row.value);
    }
    fillMaxMain(piece);
  }
  return build;
}

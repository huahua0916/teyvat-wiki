import { artifactMainValue, flatStat, renderedNumber, resolveRoll } from '../../domain/artifact-rolls.ts';
import { sets } from '../engine.ts';
const rarities = new Map(sets.map(set => [set.id, set.rarity]));
const mainRank = p => p.rarity || rarities.get(p.set) || 0;
const rankCap = rank => [0, 4, 4, 12, 16, 20][rank] || 0;
const pieceLevel = p => p.level ?? rankCap(mainRank(p));
function fieldNumber(row) {
  return row.input ?? row.shown ?? renderedNumber(row.stat, row.value);
}
function displayAffix(row) {
  const value = row.shown ?? renderedNumber(row.stat, row.input ?? row.value);
  return flatStat(row.stat) ? String(value) : Number(value).toFixed(1) + '%';
}
function manualRow(piece, stat, input) {
  if (!input) return { stat, value: 0 };
  const match = resolveRoll(mainRank(piece), pieceLevel(piece), stat, input);
  return { stat, input, value: match?.affix.value ?? input, precision: match?.affix.precision ?? 'display' };
}
export { mainRank, rankCap, pieceLevel, renderedNumber, fieldNumber, displayAffix, manualRow };


export function fillMaxMain(piece) {
  piece.main.value = artifactMainValue(mainRank(piece), pieceLevel(piece), piece.main.stat);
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

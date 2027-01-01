import { emptyArtifacts } from '../engine.ts';
import { mainRank, pieceLevel, fieldNumber, manualRow, fillMaxMain, rankCap } from './precision.js';
import { equipped, relicEntries } from './artifact-display.js';

export function allowedRanks(p, i) {
  const entry = relicEntries[p.set];
  if (!entry?.names[i]) return [];
  return [
    ...new Set([
      ...(entry.ranks || [mainRank(p)]),
      ...(entry.exceptions || []).filter((e) => e.slot === i).map((e) => e.rarity),
    ]),
  ].sort((a, b) => a - b);
}
export function changePieceGrade(p, rank, level, slot) {
  const values = p.subs.map((r) => fieldNumber(r));
  p.rarity = rank;
  p.level = level;
  p.subs = p.subs.map((r, i) => manualRow(p, r.stat, values[i]));
  fillMaxMain(p, slot);
}

export const subNames = {
  cr: '暴击率',
  cd: '暴击伤害',
  atkPct: '攻击力百分比',
  er: '元素充能效率',
  em: '元素精通',
  hpPct: '生命值百分比',
  defPct: '防御力百分比',
  atk: '攻击力',
  hp: '生命值',
  def: '防御力',
};
export function alignSubRows(rows, main) {
  const taken = new Set([main]),
    replace = [];
  // Reserve entered stats first so an empty placeholder cannot displace a filled row.
  for (const i of rows.map((_, i) => i).sort((a, b) => Number(rows[b].value > 0) - Number(rows[a].value > 0))) {
    const row = rows[i];
    delete row.pending;
    if (!subNames[row.stat] || taken.has(row.stat)) replace.push(i);
    else taken.add(row.stat);
  }
  for (const i of replace) {
    const stat = Object.keys(subNames).find((key) => !taken.has(key));
    rows[i] = {
      stat,
      value: 0,
    };
    taken.add(stat);
  }
}

export function applyBundle(b, id, characterId, elementStat, slots) {
  const sand = ['10000046', '10000060', '10000089'].includes(characterId)
    ? 'hpPct'
    : characterId === '10000034' ? 'defPct'
    : ['10000047', '10000073'].includes(characterId) ? 'em'
    : characterId === '10000052'
    ? 'er'
    : 'atkPct';
  const mains = ['hp', 'atk', sand, elementStat, 'cr'];
  const empty = emptyArtifacts();
  b.artifacts = b.artifacts.map((piece, i) => {
    if (piece.set === id || (slots && !slots.includes(i))) return piece;
    const filled = equipped(piece);
    const next = filled ? piece : empty[i];
    const rank = mainRank(next);
    const level = pieceLevel(next);
    next.set = id;
    delete next.source;
    if (!filled) next.main.stat = mains[i];
    alignSubRows(next.subs, next.main.stat);
    const allowed = allowedRanks(next, i);
    if (allowed.includes(rank)) {
      next.rarity = rank;
      next.level = level;
      fillMaxMain(next);
    } else {
      const max = allowed.at(-1);
      changePieceGrade(next, max, rankCap(max), i);
    }
    return next;
  });
}

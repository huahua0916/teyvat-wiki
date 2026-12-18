import tables from './artifact-values.json' with { type: 'json' };
import type { Stat } from './artifact-stats.ts';

export const flatStat = (stat: Stat) => ['hp', 'atk', 'def', 'em'].includes(stat);

export function renderedNumber(stat: Stat, value: number) {
  const scale = flatStat(stat) ? 1 : 10;
  return Math.round(Math.fround(Math.fround(value) * scale)) / scale;
}

export function artifactMainValue(rank: number, level: number, stat: Stat) {
  const values: Partial<Record<Stat, number[]>> = tables.main[String(rank) as keyof typeof tables.main] ?? {};
  return values[stat]?.[level] ?? 0;
}

type Rolls = Map<number, Set<number>>;
const cache = new Map<string, Map<number, Rolls>>();
function subTiers(rank: number, stat: Stat) {
  const tiers: Partial<Record<Stat, number[]>> = tables.sub[String(rank) as keyof typeof tables.sub] ?? {};
  return tiers[stat] ?? [];
}
const upgradeLimit = (rank:number, level:number) => Math.max(0, rank - 1 + Math.floor(level / 4) - 4);

export function maxSubValue(rank:number, level:number, stat:Stat) {
  return (upgradeLimit(rank,level) + 1) * Math.max(...subTiers(rank,stat)) / 100;
}

// Index both game displays and exact inputs by the number of upgrades after the first roll.
// Accumulate in float32 like the game, retaining every distinct unrounded sum in hundredths.
function rollTable(rank: number, stat: Stat) {
  const key = rank + '/' + stat;
  const cached = cache.get(key);
  if (cached) return cached;
  const table = new Map<number, Rolls>();
  const tiers = subTiers(rank,stat);
  const percent = !flatStat(stat);
  function record(input: number, upgrades: number, total: number) {
    if (!table.has(input)) table.set(input, new Map());
    const options = table.get(input)!;
    if (!options.has(upgrades)) options.set(upgrades, new Set());
    options.get(upgrades)!.add(total);
  }
  function visit(upgrades: number, sum: number, game: number) {
    for (const tier of tiers) {
      const total = sum + tier;
      const amount = tier / 100;
      const part = percent ? Math.fround(Math.fround(amount / 100) * 100) : amount;
      const next = Math.fround(game + part);
      record(renderedNumber(stat, next), upgrades, total);
      if (total % (percent ? 10 : 100)) record(total / 100, upgrades, total);
      if (upgrades < 5) visit(upgrades + 1, total, next);
    }
  }
  visit(0, 0, 0);
  cache.set(key, table);
  return table;
}

export function resolveRoll(rank: number, level: number, stat: Stat, input: number) {
  const options = rollTable(rank, stat).get(input);
  if (!options) return;
  const limit = upgradeLimit(rank,level);
  const counts: number[] = [];
  const totals = new Set<number>();
  for (const [count, values] of options) {
    if (count > limit) continue;
    counts.push(count);
    for (const n of values) totals.add(n);
  }
  if (!counts.length) return;
  const exact = totals.size === 1;
  return {
    counts,
    affix: {
      stat, shown: renderedNumber(stat, input),
      value: exact ? totals.values().next().value! / 100 : input,
      precision: exact ? 'resolved' as const : 'display' as const,
    },
  };
}

// A piece starts with one of two substat counts. Until it has four, each +4 adds a
// new stat. Only subsequent rolls contribute to the per-row upgrade markers.
export function possibleUpgrades(rank: number, level: number, count: number) {
  const steps = Math.floor(level / 4);
  return [rank - 2, rank - 1].filter(initial => initial >= 0 && Math.min(4, initial + steps) === count)
    .map(initial => initial + steps - count);
}

export function planRolls(rank: number, level: number, rows: number[][]) {
  const expected = possibleUpgrades(rank, level, rows.length);
  const actual = new Set<number>();
  const choices = rows.map(() => new Set<number>());
  function walk(i: number, used: number, path: number[]) {
    if (i === rows.length) {
      actual.add(used);
      if (expected.includes(used)) path.forEach((n, j) => choices[j]!.add(n));
      return;
    }
    for (const count of rows[i]!) walk(i + 1, used + count, [...path, count]);
  }
  walk(0, 0, []);
  return {
    valid: expected.some(n => actual.has(n)), expected, actual,
    upgrades: choices.map(row => row.size === 1 ? row.values().next().value : undefined),
  };
}

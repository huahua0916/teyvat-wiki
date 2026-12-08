import profiles from '../data/showcase-affix-weights.json' with { type: 'json' };
import { subStats, type Stat } from './artifact-stats.ts';
import type { ShowcasePiece } from './character-showcase.ts';
import type { Detail } from '../types.ts';

// Genshin default profiles and normalization from miao-plugin (ArtisMark and meta-gs/artifact).
type ScoreKey = Stat | 'dmg';
type Profile = Partial<Record<ScoreKey, number>>;
export type ShowcaseBaseStats = Record<'hp' | 'atk' | 'def', number>;
const characters: Record<string, Profile> = profiles;
export function showcaseProfile(name: string): Profile | undefined {
  return characters[name === '空' || name === '荧' ? '旅行者' : name];
}
export function affixWeight(profile: Profile | undefined, stat: ScoreKey) {
  return profile?.[stat.replace(/Pct$/, '') as ScoreKey] ?? 0;
}
export function showcaseBaseStats(rows: Detail['stats']): ShowcaseBaseStats | undefined {
  const values = rows.find(row => row.label === 'Lv.90 · 突破 6 阶')?.values;
  const get = (label: string) => Number(values?.find(v => v.label === label)?.value.replaceAll(',', ''));
  const base = { hp:get('基础生命值'), atk:get('基础攻击力'), def:get('基础防御力') };
  return Object.values(base).every(n => Number.isFinite(n) && n > 0) ? base : undefined;
}

const tiers = ['D', 'C', 'B', 'A', 'S', 'SS', 'SSS', 'ACE', 'MAX'] as const;
export function grade(score: number) {
  return tiers[Math.min(tiers.length - 1, Math.floor(score / 7))]!;
}
const rollFactors: Profile = {
  hp:1.875 * 41, hpPct:1.5, atk:5, atkPct:1.5, def:6, defPct:1.875,
  cr:1, cd:2, em:6, er:1 / 0.6, dmg:1.5, physical:1.875, healing:1.5 / 1.3,
};
const mainCandidates: ScoreKey[][] = [
  ['hp'], ['atk'], ['atkPct','defPct','hpPct','em','er'],
  ['atkPct','defPct','hpPct','em','dmg','physical'],
  ['atkPct','defPct','hpPct','em','healing','cr','cd'],
];
const elements: Record<string, Stat> = {火:'pyro',水:'hydro',雷:'electro',冰:'cryo',岩:'geo',风:'anemo',草:'dendro'};

function scorePieces(pieces: (ShowcasePiece | null)[], profile: Profile, base: ShowcaseBaseStats, element: string, id: string) {
  const coefficients: Profile = {};
  const rollWeights: Profile = {};
  for (const key of Object.keys(rollFactors) as ScoreKey[]) {
    const roll = 3.885 * rollFactors[key]!;
    const weight = affixWeight(profile, key);
    let coefficient = weight / roll;
    if (key === 'hp' || key === 'atk' || key === 'def') {
      // Evaluate flat stats against a level-90 character and a standard 520-ATK weapon.
      const reference = base[key] + (key === 'atk' ? 520 : 0);
      coefficient = weight / (3.885 * rollFactors[(key + 'Pct') as Stat]!) * 100 / reference;
    }
    coefficients[key] = coefficient;
    rollWeights[key] = (key === 'hp' || key === 'atk' || key === 'def') ? coefficient * roll : weight;
  }
  const weight = (stat: ScoreKey) => rollWeights[stat] ?? 0;
  function ceiling(main: ScoreKey, variableMain: boolean) {
    const best = subStats.filter(s => s !== main).map(weight).sort((a,b) => b-a).slice(0,4);
    return (variableMain ? 2 * weight(main) : 0) + 5 * best[0]! + best.reduce((a,b) => a+b,0);
  }
  return pieces.map((piece, slot) => {
    if (!piece) return null;
    const stat = piece.main.stat;
    const matchingElement = elements[element] === stat || (id === '10000128' && Object.values(elements).includes(stat));
    const main = slot === 3 && matchingElement ? 'dmg' : stat;
    const variableMain = slot >= 2;
    const best = mainCandidates[slot]!.reduce((a,b) => weight(a) > weight(b) ? a : b);
    const divisor = Math.max(ceiling(main, variableMain), ceiling(best, variableMain));
    const mainWeight = weight(main);
    const fullCredit = main === 'er' || (['atkPct','hpPct','defPct'].includes(main) && mainWeight >= 75);
    const ratio = variableMain && !fullCredit && weight(best) ? Math.min(1, mainWeight / weight(best)) : 1;
    const mainPoints = variableMain ? (coefficients[main] ?? 0) * piece.main.value / 4 : 0;
    const raw = piece.subs.reduce((sum, sub) => sum + (coefficients[sub.stat] ?? 0) * sub.value, mainPoints);
    return divisor > 0 ? Math.min(70, raw * (1 + ratio) / 2 * 66 / divisor) : null;
  });
}

const summaryOrder = ['cd','cr','em','atkPct','atk','er','hpPct','hp','defPct','def'] as const;
const summaryLabels = {cd:'暴伤',cr:'暴击',em:'精通',atkPct:'攻击',atk:'小攻击',er:'充能',hpPct:'生命',hp:'小生命',defPct:'防御',def:'小防御'};

export function showcaseScore(pieces: (ShowcasePiece | null)[], name: string, id: string, element: string, base?: ShowcaseBaseStats) {
  const profile = showcaseProfile(name);
  const scores = profile && base ? scorePieces(pieces, profile, base, element, id) : pieces.map(() => null);
  const equipped = pieces.some(Boolean);
  const scored = equipped && pieces.every((p,i) => !p || scores[i] != null);
  const total = scored ? scores.reduce<number>((sum,n) => sum + (n ?? 0), 0) : null;
  const sums: Partial<Record<Stat, number>> = {};
  let mainCrit = 0;
  for (const piece of pieces) {
    if (!piece) continue;
    if (piece.main.stat === 'cr') mainCrit += 2 * piece.main.value;
    if (piece.main.stat === 'cd') mainCrit += piece.main.value;
    for (const {stat,value} of piece.subs) sums[stat] = (sums[stat] ?? 0) + value;
  }
  const subs = summaryOrder.filter(key => sums[key] !== undefined).map(key => ({
    key, label:summaryLabels[key], value:sums[key]!, percent:!['atk','hp','def','em'].includes(key),
    weight:affixWeight(profile,key),
  }));
  return {scores, total, tier:total === null ? null : grade(total / 5),
    crit:equipped ? mainCrit + 2 * (sums.cr ?? 0) + (sums.cd ?? 0) : null, subs};
}

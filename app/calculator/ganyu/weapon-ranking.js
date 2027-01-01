import { weapons } from '../engine.ts';
import { equipmentParty, comparisonBuffControls, fullBuffDamage, buffValues, weaponById } from './combat.js';
import { partyRequirementsFor } from './talent-groups.js';
import { critPlans, balancedHit, closestBand, commonCritBand } from './crit-balance.js';
import { artifactCritBudget, weaponCritBudget, idealCritOptions } from './ideal-affixes.js';

export const bows = weapons
  .filter((w) => w.maxAscension === 6)
  .sort((a, b) => b.rarity - a.rarity || a.id - b.id);
const defaultBows = [
  15502, 15511, 15508, 15507, 15512, 15509, 15501, 15514, 15414, 15406, 15424, 15405,
].filter((id) => bows.some((w) => w.id === id));
export const rankKey = (id, refinement) => id + ':' + refinement;
export const defaultRankKey = (w) => rankKey(w.id, w.rarity === 5 ? 1 : Math.min(5, w.maxRefinement));
export const variants = new Map(
  bows.flatMap((weapon) =>
    Array.from({ length: weapon.maxRefinement }, (_, i) => [
      rankKey(weapon.id, i + 1),
      { weapon, refinement: i + 1 },
    ]),
  ),
);
export const initialRankKeys = defaultBows.map((id) => defaultRankKey(weaponById.get(id)));
export function hitContext(snapshot, prefs) {
  const settings = prefs?.hitConditions;
  if (!settings) return snapshot;
  return {
    ...snapshot,
    enemy: { ...snapshot.enemy, aura: settings.aura ?? snapshot.enemy.aura },
    a: { ...snapshot.a, sharedBuffs: { ...snapshot.a.sharedBuffs, ...settings.buffs } },
  };
}
function rankContext(snapshot, weaponId, prefs) {
  const reference = hitContext(snapshot, prefs);
  const team = prefs?.weaponParties?.[weaponId];
  if (!team) return reference;
  // Translate legacy per-bow presets without changing resonance or artifacts.
  const p = equipmentParty(team);
  const settings = {
    15512: { magicHand: Math.min(3, p.same + 1) },
    15514: { vulture: Math.min(2, p.other) },
    15431: { chain: p.chain },
    15435: { stoneSame: p.same, stoneOther: p.other },
    15416: { totalEnergy: 60 + p.energy },
    15433: { netMoon: p.moon },
  }[weaponId];
  if (!settings) return reference;
  return {
    ...reference,
    a: { ...reference.a, equipmentBuffs: { ...settings, ...reference.a.equipmentBuffs } },
  };
}
function rankBuild(reference, key, prefs) {
  const { weapon, refinement } = variants.get(key);
  return {
    ...reference.a,
    weaponId: weapon.id,
    weaponLevel: 90,
    weaponAscension: 6,
    refinement,
    equipmentBuffs: { ...reference.a.equipmentBuffs, ...prefs?.buffs?.[key] },
  };
}
export function weaponContext(snapshot, key, prefs) {
  const reference = rankContext(snapshot, variants.get(key).weapon.id, prefs);
  const build = rankBuild(reference, key, prefs),
    party = equipmentParty(reference);
  const block = comparisonBuffControls(build, party).find((b) => b.weapon);
  const needs = partyRequirementsFor([build]);
  return { reference, build, party, block, needs, values: buffValues([block], build.equipmentBuffs) };
}
export function damageRows(build, reference, party, crit) {
  const calculation = fullBuffDamage(build, reference.enemy, build, party, crit);
  if (calculation.errors?.length) throw Error(calculation.errors[0]);
  return calculation.rows;
}
export function weaponRanking(reference, rankItems, hit, mode, prefs = {}) {
  const plans = mode === 'balanced' ? critPlans(reference.a.artifacts) : null;
  const relicCrit = mode === 'equal-rate' ? artifactCritBudget(reference.a.artifacts) : 0;
  const entries = Array.from(rankItems, (key) => {
    const { weapon, refinement } = variants.get(key);
    const context = rankContext(reference, weapon.id, prefs);
    const build = rankBuild(context, key, prefs);
    const party = equipmentParty(context);
    const evaluate = (artifacts) =>
      damageRows({ ...build, artifacts }, context, party).find((r) => r.id === hit);
    const options =
      mode === 'equal-rate'
        ? idealCritOptions(
            relicCrit + weaponCritBudget(weapon, build.weaponLevel, build.weaponAscension),
            (crit) => damageRows(build, context, party, crit).find((r) => r.id === hit),
          )
        : null;
    const row = options ? null : plans ? balancedHit(plans, evaluate) : evaluate(build.artifacts);
    return { key, weapon, refinement, options, row };
  });
  const target =
    mode === 'equal-rate' ? (prefs.targetCritBand ?? commonCritBand(entries.map((e) => e.options))) : null;
  const eligible = [],
    omitted = [];
  for (const { key, weapon, refinement, options, row: fixedRow } of entries) {
    const row = options ? options.at(target) : fixedRow;
    if (options && !row) {
      const bands = [...options.bands.keys()].sort((a, b) => a - b);
      omitted.push({
        weapon,
        refinement,
        nearest: target === null ? null : closestBand(bands, target),
        min: bands[0],
        max: bands.at(-1),
      });
      continue;
    }
    if (!row || !Number.isFinite(row.expected)) throw Error('无法计算该伤害项。');
    eligible.push({
      key,
      weapon,
      name: weapon.name,
      refinement,
      reaction: row.reaction,
      expected: row.expected - row.reactionDamage,
      critical: row.crit - row.reactionDamage,
      rate: row.cr,
      critDamage: row.cd,
    });
  }
  return { rows: eligible, target, omitted };
}
export function orderDamageEntries(damageEntries, rankOrder) {
  const sorted = [...damageEntries].sort((a, b) => b[rankOrder] - a[rankOrder]);
  const highest = sorted[0]?.[rankOrder];
  return sorted.map((row, index) => ({
    ...row,
    value: row[rankOrder],
    place: index + 1,
    share: highest > 0 ? row[rankOrder] / highest : null,
  }));
}

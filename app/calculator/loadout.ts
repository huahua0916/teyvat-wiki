import { artifactConfigs } from './damage/config/artifacts/index.ts';
import catalog from '../data/catalog.json' with { type: 'json' };
import { GANYU_ID } from '../domain/my-characters.ts';
import { expandTravelerEntries } from '../utils/traveler-variants.ts';
import { compareCatalogEntries, defaultCatalogSort } from '../utils/catalog-sort.ts';
import type { Entry } from '../types';
import data from './data.json' with { type: 'json' };
import stats from './loadout-stats.json' with { type: 'json' };
import { defaultBuild, setCounts, sets, statLabels, type Build, type Stat } from './engine.ts';
import { specialBonuses } from './special-bonuses.ts';
import { applyStaticEffects } from './static-effects.ts';
import type { WeaponParty } from './weapon-passive.ts';
import { soloParty, type PartyInput } from './equipment-party.ts';

const entries = catalog.entries as Entry[];
const byCatalogId = new Map(sets.map(set => [String(set.catalogId), set]));
export const loadoutArtifactSets = entries
  .filter(entry => entry.kind === 'artifacts' && !entry.hidden)
  .sort((a, b) => compareCatalogEntries(a, b, defaultCatalogSort))
  .flatMap(entry => byCatalogId.get(entry.id) ?? []);
export const loadoutCharacters = expandTravelerEntries(entries.filter(c => c.kind === 'characters' && !c.hidden))
  .sort((a, b) => compareCatalogEntries(a, b, defaultCatalogSort))
  .map(c => ({ ...c, key: c.variantElement ? c.id + '-' + c.variantElement : c.id }));
const characters = new Map(loadoutCharacters.map(c => [c.key, c]));
// Legacy five-piece plans only carry the traveler's base ID.
for (const c of loadoutCharacters) {
  if (c.variantElement && !characters.has(c.id)) characters.set(c.id, c);
}

type CharacterGrowth = { hp: number; atk: number; def: number; stat: string; bonus: number };
type WeaponGrowth = {
  atk: number; stat: string; bonus: number; maxRefinement: number;
  passiveName: string; ranks: { description: string }[];
};
const characterGrowth: Record<string, CharacterGrowth> = stats.characters;
const weaponGrowth: Record<string, WeaponGrowth> = stats.equipment;
const weapons = entries.filter(e => e.kind === 'weapons' && !e.hidden).map(e => ({
  id: Number(e.id), name: e.name, rarity: e.rarity, weaponType: e.weaponType, image: e.image,
  maxAscension: e.rarity <= 2 ? 4 : 6, maxRefinement: weaponGrowth[e.id]!.maxRefinement,
  passiveName: weaponGrowth[e.id]!.passiveName,
  refinements: weaponGrowth[e.id]!.ranks.map(rank => rank.description),
})).sort((a,b) => b.rarity - a.rarity || a.id - b.id);

export function loadoutProfile(key: string = GANYU_ID, mode: 'loadout' | 'calculator' = 'loadout') {
  if (mode === 'calculator' && characters.get(key)?.key !== key) throw new Error('请选择有效角色及其元素。');
  const character = characters.get(key) ?? characters.get(GANYU_ID)!;
  const compatible = weapons.filter(w => w.weaponType === character.weaponType);
  const ganyu = character.id === GANYU_ID;
  return {
    character, damage: mode === 'calculator', avatarKey: ganyu ? 'ganyu' : character.key,
    weapons: compatible, weaponById: new Map(compatible.map(w => [w.id, w])),
  };
}
export type LoadoutProfile = ReturnType<typeof loadoutProfile>;

// A select such as 决斗之枪's enemy count has a real effect even at
// index zero. Only these controls require a separate off switch.
export function hasActiveFirstChoice(controls: { choices?: string[] }[]) {
  return controls.some(control => control.choices && !['未触发', '无'].includes(control.choices[0]!));
}

export function pruneLoadoutConditions(profile: LoadoutProfile, build: Build, party: PartyInput) {
  if (!build.panelConditions && !build.weaponTriggers) return;
  const { conditions, passive } = loadoutPanel(profile, build, party);
  if (build.panelConditions) {
    const active = conditions.filter(c => !c.linked && c.value);
    if (active.length) build.panelConditions = Object.fromEntries(active.map(c => [c.key, c.value]));
    else delete build.panelConditions;
  }
  if (build.weaponTriggers?.enabled) {
    const active = passive.triggers.filter(c => c.value);
    if (active.length || hasActiveFirstChoice(passive.triggers)) {
      build.weaponTriggers.values = Object.fromEntries(active.map(c => [c.key, c.value]));
    } else delete build.weaponTriggers;
  }
}

export function newLoadout(profile: LoadoutProfile) {
  const build = defaultBuild('当前配装');
  build.talentMode = 'effective';
  build.avatarKey = profile.avatarKey;
  if (!profile.damage) build.weaponId = 0;
  else if (!profile.weaponById.has(build.weaponId)) build.weaponId = profile.weapons[0]!.id;
  return build;
}

const bonusStats: Record<string, Stat> = {
  HP_PERCENT:'hpPct', ATTACK_PERCENT:'atkPct', DEFENSE_PERCENT:'defPct',
  ELEMENT_MASTERY:'em', CRITICAL:'cr', CRITICAL_HURT:'cd', CHARGE_EFFICIENCY:'er', HEAL_ADD:'healing',
  FIRE_ADD_HURT:'pyro', ICE_ADD_HURT:'cryo', WIND_ADD_HURT:'anemo', GRASS_ADD_HURT:'dendro',
  ROCK_ADD_HURT:'geo', WATER_ADD_HURT:'hydro', ELEC_ADD_HURT:'electro', PHYSICAL_ADD_HURT:'physical',
};
const bonusKey = (stat: string) => bonusStats[stat.replace(/^FIGHT_PROP_/, '')];
function levelIndex(level: number, ascension: number) {
  return data.character.states.findIndex(row => row.level === level && row.ascension === ascension);
}

export function loadoutWeaponStats(build: Pick<Build, 'weaponId' | 'weaponLevel' | 'weaponAscension'>) {
  if (build.weaponId === 0) return { attack: 0, secondary: null };
  const weapon = weaponGrowth[build.weaponId]!;
  const index = levelIndex(build.weaponLevel, build.weaponAscension);
  const stat = bonusKey(weapon.stat);
  return {
    attack: stats.growth[weapon.atk]![index]!,
    secondary: stat ? { stat, value: stats.growth[weapon.bonus]![index]! } : null,
  };
}

export function loadoutPanel(profile: LoadoutProfile, build: Build, party: PartyInput = {},
  combat?: {
    additions: Partial<Record<Stat, number>>
    weaponParty: WeaponParty
    beforeWeapon?: (base: Record<Stat, number>, panel: Record<Stat, number>) => {
      baseAttack: number
      changes: { name: string; bonuses: Partial<Record<Stat, number>> }[]
    }
  }) {
  if (party.teamEnabled === false) party = soloParty(party);
  const c = characterGrowth[profile.character.id]!;
  const weapon = loadoutWeaponStats(build);
  const ci = levelIndex(build.level, build.ascension);
  const at = (curve: number, index: number) => stats.growth[curve]![index]!;
  const base = Object.fromEntries(Object.keys(statLabels).map(k => [k, 0])) as Record<Stat, number>;
  Object.assign(base, {
    hp: at(c.hp, ci), atk: at(c.atk, ci) + weapon.attack, def: at(c.def, ci),
    cr: .05, cd: .50, er: 1,
  });
  const ascension = bonusKey(c.stat)!;
  // The source already includes base crit in the character's specialized stat.
  base[ascension] = at(c.bonus, ci) + (ascension === 'er' ? 1 : 0);
  const panel = { ...base };
  if (weapon.secondary) panel[weapon.secondary.stat] += weapon.secondary.value;
  for (const piece of build.artifacts) {
    for (const row of [piece.main, ...piece.subs]) {
      panel[row.stat] += row.value / (statLabels[row.stat].includes('%') ? 100 : 1);
    }
  }
  const counts = setCounts(build);
  const setEffects = [];
  for (const [set, count] of Object.entries(counts)) {
    const effect = artifactConfigs[set]?.stat;
    if (count < 2 || !effect) continue;
    panel[effect[0]] += effect[1];
    setEffects.push({
      name: artifactConfigs[set]!.name + ' 2件',
      bonuses: { [effect[0]]: effect[1] }, other: {}, team: false,
    });
  }
  // Trial rolls and conditional set stats are inputs to weapon conversions.
  // Fixed actor effects belong before percent totals and weapon conversions.
  if (combat) {
    for (const [stat, amount] of Object.entries(combat.additions)) panel[stat as Stat] += amount;
    const actor = combat.beforeWeapon?.(base, panel);
    if (actor) {
      base.atk += actor.baseAttack;
      panel.atk += actor.baseAttack;
      for (const effect of actor.changes) {
        for (const [stat, amount] of Object.entries(effect.bonuses)) panel[stat as Stat] += amount;
        setEffects.push({ ...effect, other: {}, team: false });
      }
    }
  }
  const sheet = applyStaticEffects(profile.character, build, party, base, panel, counts, combat);
  sheet.effects.push(...setEffects);
  return { ...sheet, ...specialBonuses(profile, build, party, counts, sheet) };
}

// Derive each comparison from the same equipment. Recalculate conversions
// (e.g. HP to ATK) after each layer, without stacking any effect twice.
export function loadoutLayers(profile: LoadoutProfile, build: Build, party: PartyInput = {}) {
  const enabled = party.teamEnabled ?? Boolean(party.partyElements?.some(Boolean));
  const requested = build.weaponTriggers?.enabled === true || Object.values(build.panelConditions ?? {}).some(Boolean);
  const idle = requested ? { ...build, weaponTriggers: undefined, panelConditions: undefined } : build;
  const solo = loadoutPanel(profile, idle, { ...party, teamEnabled: false });
  const team = enabled ? loadoutPanel(profile, idle, party) : solo;
  const current = requested ? loadoutPanel(profile, build, { ...party, teamEnabled: enabled }) : team;
  const combat = current.conditions.some(c => c.value) ||
    (build.weaponTriggers?.enabled === true && current.passive.triggers.length > 0);
  return { solo, team, current, enabled, combat };
}

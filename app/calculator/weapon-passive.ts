import type { Build, Stat } from './engine.ts';
import { statLabels } from '../domain/artifact-stats.ts';
import { elementSlots, equipmentParty, loadoutMoonSign, type PartyInput } from './equipment-party.ts';
import stats from './loadout-stats.json' with { type: 'json' };

import { weaponConfigs } from './damage/config/weapons/index.ts';
const characters: Record<string, { region: string; energy: number }> = stats.characters;
const travelerEnergy: Record<string, number> = stats.travelerEnergy;
export const elementKeys: Record<string, Stat> = {
  火: 'pyro', 水: 'hydro', 雷: 'electro', 冰: 'cryo', 风: 'anemo', 岩: 'geo', 草: 'dendro',
};
export interface PassiveControl {
  key: string;
  label: string;
  max: number;
  value: number;
  choices?: string[];
  unit?: string;
}
// Keep calculation identifiers independent of the labels in the loadout UI.
// Values in damage are ratios, while special and other use percentage points.
const damageLabels = {
  normal: '普攻伤害', charged: '重击伤害', plunge: '下落攻击伤害', skill: '战技伤害', burst: '爆发伤害',
  normalCharged: '普攻与重击伤害', attacks: '普攻、重击与下落攻击伤害', skills: '战技与爆发伤害',
  all: '伤害加成', target: '对目标增伤', slime: '对史莱姆增伤', weak: '命中要害伤害',
  active: '场上角色伤害', backstageHex: '后台魔导角色伤害',
  skillCr: '战技暴击率', burstCr: '爆发暴击率', burstCd: '爆发暴击伤害', plungeCr: '下落攻击暴击率',
  plungeCd: '下落攻击暴击伤害', normalChargedCr: '普攻与重击暴击率',
  skillDef: '战技附加值（防御力倍率）', normalChargedDef: '普攻与重击附加值（防御力倍率）',
  normalHp: '普攻附加值（生命值倍率）', normalAtk: '普攻附加值（攻击力倍率）',
  normalSkillEm: '普攻与战技附加值（精通倍率）', chargedEm: '重击附加值（精通倍率）',
  pike: '普攻与重击追加伤害（攻击力倍率）',
  bloom: '绽放伤害', electroCharged: '感电伤害', cores: '超绽放与烈绽放伤害',
  lunarCharged: '月感电伤害', lunarBloom: '月绽放伤害', lunarCrystallize: '月结晶伤害', lunarCd: '月曜反应暴击伤害',
  star: '星烁伤害', starCd: '星烁暴击伤害', starSwirl: '星扩散伤害', starSuperconduct: '星超导伤害',
  starBoth: '星超导与星扩散伤害', starSuperconductCd: '星超导暴击伤害', activeStarSuperconduct: '场上角色星超导伤害',
};
type WeaponEffect = keyof typeof damageLabels;
export type WeaponDamage = Partial<Record<WeaponEffect, number>>;
type Sheet = Record<Stat, number>;
type Actor = { id: string; element: string };

export function burstCost(actor: Actor) {
  return actor.id === '10000005' || actor.id === '10000007'
    ? travelerEnergy[actor.element]! : characters[actor.id]!.energy;
}

// A trial supplies only passive counters. It cannot grant resonance or
// create allies for the character's talents and artifact set.
export type WeaponParty = {
  same: number; other: number; chain: number; liyue: number;
  hydro: number; cryo: number; electro: number; elements: number;
  moon: number; totalEnergy: number;
};

export function weaponConditionsFor(build: Build): Record<string, number> {
  const conditions = build.weaponConditions ?? {};
  return weaponConfigs[build.weaponId]?.restore?.(conditions) ?? conditions;
}

// Weapon values use percentage points. Loadout triggers are opt-in and
// independent of both legacy conditions and the damage calculator's buffs.
function preparePassive(actor: Actor, build: Build, input: PartyInput, base: Sheet, panel: Sheet,
  mode: 'static' | 'combat' = 'static', trial?: WeaponParty) {
  const isLoadout = mode === 'static';
  const triggered = !isLoadout || build.weaponTriggers?.enabled === true;
  const { weaponId: id, refinement } = build;
  const weapon = weaponConfigs[id];
  const rank = weapon?.ranks[refinement - 1];
  const wearer = characters[actor.id]!;
  const traveler = actor.id === '10000005' || actor.id === '10000007';
  const energy = burstCost(actor);
  const element = elementKeys[actor.element]!;
  const controls: PassiveControl[] = [];
  const triggers: PassiveControl[] = [];
  const bonuses: Partial<Sheet> = {};
  const other: Record<string, number> = {};
  const damage: WeaponDamage = {};
  // Capture the actual input when the rule reads it. Later actor bonuses can
  // change the displayed panel, but cannot be fed back into this conversion.
  const conversionStats: Partial<Sheet> = {};
  const special: Record<string, number> = {};
  const needs = { elements: false, natlan: false, liyue: false, moon: false, energy: false };
  const notes: string[] = [];
  const result = {
    name: weapon?.passiveName ?? '', description: rank?.description ?? '', controls, triggers, needs, bonuses, other, special, damage, notes, conversionStats, convertedAtk: 0,
  };
  if (!rank) return { result };
  // a–e follow the weapon's refinement table in description order, including each tier.
  const [a = 0, b = 0, c = 0, d = 0, e = 0] = rank.values;
  const tier = (layers: number, offset = 0) => layers ? rank.values[offset + layers - 1]! : 0;
  const conditions = weaponConditionsFor(build);
  function field(key: string, label: string, max = 1, choices?: string[], unit?: string) {
    const account = key === weapon?.accountKey?.(actor.id);
    const optional = isLoadout && !account;
    const raw = (optional ? build.weaponTriggers?.values?.[key] : conditions[key]) ?? 0;
    const value = Number.isInteger(raw) && raw >= 0 && raw <= max ? raw : 0;
    (optional ? triggers : controls).push({ key, label, max, value, choices, unit });
    return optional && !triggered ? 0 : value;
  }
  const toggle = (key: string, label: string) => field(key, label);
  const select = (key: string, label: string, choices: string[]) => field(key, label, choices.length - 1, choices);
  const layers = (label: string, max: number, key = 'layers') => field(key, label, max, undefined, '层');
  function add(stat: Stat, amount: number) {
    if (amount === 0) return;
    const factor = statLabels[stat].includes('%') ? .01 : 1;
    bonuses[stat] = (bonuses[stat] ?? 0) + amount * factor;
  }
  function convertAtk(amount: number) {
    result.convertedAtk += amount;
    add('atk', amount);
  }
  function all(amount: number) {
    for (const stat of Object.values(elementKeys)) add(stat, amount);
  }
  function extra(key: WeaponEffect | '移动速度' | '护盾强效' | '攻击速度' | '普攻速度' | '受到的伤害', percent: number) {
    if (key in damageLabels) {
      if (triggered) persistent(key as WeaponEffect, percent);
    } else if (percent) other[key] = (other[key] ?? 0) + percent;
  }
  function persistent(key: WeaponEffect, percent: number) {
    if (!percent) return;
    const label = damageLabels[key];
    const target = isLoadout ? special : other;
    target[label] = (target[label] ?? 0) + percent;
    damage[key] = (damage[key] ?? 0) + percent / 100;
  }
  // Conversions read the complete source attribute, including this passive's own
  // HP/DEF/ER buffs. Never multiply converted flat ATK by ATK% a second time.
  const raw = (key: Stat) => panel[key] + (bonuses[key] ?? 0);
  const stat = (key: Stat) => conversionStats[key] = raw(key);
  const hp = () => conversionStats.hp = raw('hp') + base.hp * raw('hpPct');
  const def = () => conversionStats.def = raw('def') + base.def * raw('defPct');
  const atk = () => conversionStats.atk = raw('atk') + base.atk * raw('atkPct');
  const skill = () => toggle('skill', '已施放元素战技');
  const hit = () => toggle('skillHit', '元素战技已命中');
  const burst = () => toggle('burst', '已施放元素爆发');
  const cast = () => toggle('cast', '已施放战技或爆发');
  const reaction = () => toggle('reaction', '已触发元素反应');
  const star = () => toggle('star', '已触发星烁反应');
  const shield = () => toggle('shield', '处于护盾庇护下');
  const backstage = () => toggle('backstage', '装备者处于后台');
  const hex = () => toggle('hex', '魔导·秘仪已生效');
  const affected = (elements: string) => toggle('aura', '敌人受' + elements + '元素影响');
  const team = equipmentParty(input, actor.element);
  const party = trial ?? team;
  const useTeam = !!trial || !isLoadout || input.teamEnabled !== false;
  const moonSign = () => trial ? { level: trial.moon, max: 2 } : loadoutMoonSign(actor.id, team);
  function countElement(type: '水' | '冰' | '雷') {
    if (!useTeam) return 0;
    const allies = trial ? trial[type === '水' ? 'hydro' : type === '冰' ? 'cryo' : 'electro']
      : elementSlots(input.partyElements).filter(el => el === type).length;
    return Number(actor.element === type) + allies;
  }

  return {
    result,
    context: {
      actor, ascension: build.ascension, input, isLoadout, triggered, id, refinement, wearer, traveler, energy, element, needs, notes, a,
      b, c, d, e, tier, field, toggle, select, layers, add, convertAtk, all, extra,
      persistent, stat, hp, def, atk, skill, hit, burst, cast, reaction, star, shield, backstage,
      hex, affected, team, party, useTeam, moonSign, countElement, trial,
    },
  };
}

export type PassiveContext = NonNullable<ReturnType<typeof preparePassive>['context']>;

export function weaponPassive(actor: Actor, build: Build, input: PartyInput, base: Sheet, panel: Sheet,
  mode: 'static' | 'combat' = 'static', trial?: WeaponParty) {
  const { result, context } = preparePassive(actor, build, input, base, panel, mode, trial);
  if (context) weaponConfigs[build.weaponId]!.apply?.(context);
  return result;
}

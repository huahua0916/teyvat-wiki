import { specialConfigs } from './damage/config/special.ts';
import { artifactConfigs } from './damage/config/artifacts/index.ts';
import type { LoadoutProfile } from './loadout.ts';
import type { PanelCondition } from './panel-conditions.ts';
import type { Build, Stat } from './engine.ts';
import { elementSlots, equipmentParty, loadoutMoonSign, type PartyInput } from './equipment-party.ts';

type Sheet = Record<Stat, number>;
type Party = ReturnType<typeof equipmentParty>;
type Unit = '%' | '点';
export type SpecialBonus = {
  label: string;
  unit: Unit;
  value: number;
  sources: { name: string; value: number }[];
};
type Add = (source: string, labels: string | string[], value: number, unit?: Unit) => void;
const normal = '普通攻击伤害', charged = '重击伤害', plunge = '下落攻击伤害';
const skill = '元素战技伤害', burst = '元素爆发伤害';
const weaponLabels: Record<string, string | string[]> = {
  普攻与重击伤害: [normal, charged], 战技与爆发伤害: [skill, burst],
  '普攻、重击与下落攻击伤害': [normal, charged, plunge],
  普攻与重击暴击率: ['普通攻击暴击率', '重击暴击率'],
  星超导与星扩散伤害: ['星超导伤害', '星扩散伤害'],
  超绽放与烈绽放伤害: ['超绽放伤害', '烈绽放伤害'],
  普攻伤害: normal, 战技伤害: skill, 爆发伤害: burst, 伤害加成: '所有伤害',
  战技暴击率: '元素战技暴击率', 爆发暴击率: '元素爆发暴击率', 爆发暴击伤害: '元素爆发暴击伤害',
};

function weaponBonuses(add: Add, name: string, bonuses: Record<string, number>, panel: Sheet) {
  for (const [key, value] of Object.entries(bonuses)) {
    switch (key) {
      case '战技附加值（防御力倍率）':
        add(name, '战技伤害值（每 1.5 秒至多一次）', panel.def * value / 100, '点'); break;
      case '普攻与重击附加值（防御力倍率）':
        add(name, ['普通攻击伤害值', '重击伤害值'], panel.def * value / 100, '点'); break;
      case '普攻附加值（生命值倍率）':
        add(name, '普通攻击伤害值', panel.hp * value / 100, '点'); break;
      case '普攻附加值（攻击力倍率）':
        add(name, '普通攻击伤害值', panel.atk * value / 100, '点'); break;
      case '普攻与战技附加值（精通倍率）':
        add(name, ['普通攻击伤害值', '元素战技伤害值'], panel.em * value / 100, '点'); break;
      case '重击附加值（精通倍率）':
        add(name, '重击伤害值', panel.em * value / 100, '点'); break;
      default: add(name, weaponLabels[key] ?? key, value);
    }
  }
}

const artifactLabels = {
  normal, charged, plunge, skill, burst, chargedCr: '重击暴击率',
  swirl: '扩散伤害', starSwirl: '星扩散伤害', overload: '超载伤害', electroCharged: '感电伤害',
  superconduct: '超导伤害', hyperbloom: '超绽放伤害', aggravate: '超激化伤害', lunarCharged: '月感电伤害',
  starSuperconduct: '星超导伤害', burning: '燃烧伤害', burgeon: '烈绽放伤害', vaporize: '蒸发伤害',
  melt: '融化伤害', bloom: '绽放伤害', lunarBloom: '月绽放伤害',
};
export type ArtifactEffect = keyof typeof artifactLabels;
export function artifactBonuses(counts: Record<string, number>, type: string, panel: Sheet) {
  const effects: { source: string; key: ArtifactEffect; value: number }[] = [];
  for (const [id, count] of Object.entries(counts)) {
    const set = artifactConfigs[id];
    if (!set || count < 2) continue;
    for (const n of [2, 4]) {
      if (count < n) continue;
      const bonuses = n === 2 ? set.twoBonus : set.fourBonus;
      for (const bonus of bonuses ?? []) {
        if (bonus.weapons && !bonus.weapons.includes(type)) continue;
        const value = typeof bonus.value === 'number' ? bonus.value : bonus.value(panel);
        for (const key of bonus.keys) effects.push({ source: set.name + ' ' + n + '件', key, value });
      }
    }
  }
  return effects;
}

export function specialBonuses(profile: LoadoutProfile, build: Build, input: PartyInput, counts: Record<string, number>,
  { panel, party, passive, conditions }: { panel: Sheet; party: Party; passive: { special: Record<string, number> }; conditions: PanelCondition[] }) {
  const actor = profile.character;
  const weapon = profile.weaponById.get(build.weaponId);
  const rows = new Map<string, SpecialBonus>();
  const add: Add = (source, labels, value, unit = '%') => {
    if (!value) return;
    for (const label of typeof labels === 'string' ? [labels] : labels) {
      // Labels identify the exact attack and modifier. Never combine crit,
      // damage bonus, defense ignore, base damage or flat additions.
      const key = label + unit;
      const row: SpecialBonus = rows.get(key) ?? { label, unit, value: 0, sources: [] };
      row.sources.push({ name: source, value });
      row.value += value;
      rows.set(key, row);
    }
  };
  const moon = loadoutMoonSign(actor.id, party);
  const fullMoon = moon.level === 2;
  const config = specialConfigs[actor.id];
  const needsMoon = moon.max === 2 && !!config?.moon?.(build);
  if (weapon) weaponBonuses(add, weapon.name, passive.special, panel);
  for (const { source, key, value } of artifactBonuses(counts, actor.weaponType ?? '', panel)) {
    add(source, artifactLabels[key], value);
  }
  for (const effect of conditions) {
    if (!effect.value) continue;
    for (const [label, value] of Object.entries(effect.special ?? {})) add(effect.name, label, value);
  }
  const allies = elementSlots(input.partyElements);
  const count = (el: string) => allies.filter(x => x === el).length;
  const state = { element: actor.element, build, panel, party, input, fullMoon, count };
  for (const row of config?.rows ?? []) {
    if (build.ascension < (row.ascension ?? 0) || build.constellation < (row.constellation ?? 0)) continue;
    const value = typeof row.amount === 'function' ? row.amount(state) : row.amount;
    const name = row.name ?? actor.name + ' ' + row.constellation + ' 命';
    add(name, row.labels, value, row.unit);
  }
  const specialNeeds = {
    moon: needsMoon,
    witch: !!config?.witch,
    witchAlly: config?.witch === 'ally' && party.count > 0 && input.partyTraits?.witch === 1,
  };
  return { special: [...rows.values()], specialNeeds };
}

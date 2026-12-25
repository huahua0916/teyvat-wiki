import type { Build, Stat } from './engine.ts';
import { panelConditions } from './panel-conditions.ts';
import { elementKeys, weaponPassive } from './weapon-passive.ts';
import { elementSlots, equipmentParty, travelerElements, type PartyInput } from './equipment-party.ts';

type Sheet = Record<Stat, number>;
type Actor = { id: string; element: string };
type Effect = {
  name: string;
  bonuses: Partial<Sheet>;
  other: Record<string, number>;
  team: boolean;
};

const travelerBonus: Record<string, Partial<Sheet>> = {
  风: { cr: .10 }, 岩: { defPct: .20 }, 雷: { er: .20 }, 草: { em: 60 },
  水: { hpPct: .20 }, 火: { atkPct: .20 }, 冰: { cd: .20 },
};

const setStats: Record<string, [string, string, number]> = {
  '10004': ['奇迹', '所有元素抗性', 20], '10013': ['游医', '受治疗加成', 20],
  '14002': ['平息鸣雷的尊者', '雷元素抗性', 40], '14003': ['渡过烈火的贤人', '火元素抗性', 40],
  '15015': ['逆飞的流星', '护盾强效', 35],
};
const nonPanelStats = new Set(['移动速度', '普攻速度', '攻击速度', '体力消耗', '受到的伤害']);

// Passive effects that change the wearer's own attributes. Keep each
// source with its numeric contribution so the UI never needs a second formula.
export function applyStaticEffects(actor: Actor, build: Build, input: PartyInput, base: Sheet, panel: Sheet,
  sets: Record<string, number>) {
  const { id, element } = actor;
  const { ascension, constellation: c } = build;
  const party = equipmentParty(input, element);
  const allies = elementSlots(input.partyElements);
  const count = (el: string) => allies.filter(e => e === el).length;
  const effects: Effect[] = [];
  const additional: Effect[] = [];
  const other: Record<string, number> = {};
  function apply(name: string, bonuses: Partial<Sheet>, team = false, extras: Record<string, number> = {}) {
    for (const [key, n] of Object.entries(bonuses)) panel[key as Stat] += n;
    const stats: Record<string, number> = {}, misc: Record<string, number> = {};
    for (const [key, n] of Object.entries(extras)) {
      if (!n) continue;
      if (nonPanelStats.has(key)) misc[key] = n;
      else {
        stats[key] = n;
        other[key] = (other[key] ?? 0) + n;
      }
    }
    if (Object.keys(misc).length) additional.push({ name, bonuses: {}, other: misc, team });
    if (Object.values(bonuses).some(Boolean) || Object.keys(stats).length) {
      effects.push({ name, bonuses, other: stats, team });
    }
  }

  for (const { name, bonuses, other } of party.resonance.effects) {
    apply(name, bonuses ?? {}, true, other);
  }

  for (const [set, [name, key, value]] of Object.entries(setStats)) {
    if ((sets[set] ?? 0) >= 2) apply(name, {}, false, { [key]: value });
  }
  if (input.teamEnabled !== false && (sets['10003'] ?? 0) >= 4) {
    apply('守护之心', {}, true, Object.fromEntries(party.elements.map(el => [el + '元素抗性', 30])));
  }

  const traveler = id === '10000005' || id === '10000007';
  const visited = traveler ? travelerElements(input, element) : [];
  if (traveler && input.partyTraits?.travelerUnlocked === 1) {
    apply('旅行者 · 历次共鸣', Object.assign({}, ...visited.map(el => travelerBonus[el])));
  }
  if (traveler && element === '风' && c >= 2) apply('风主 2 命', { er: .16 });
  if (id === '10000079' && c >= 1) apply('迪希雅 1 命', { hpPct: .20 });
  if (id === '10000107' && c >= 2) apply('茜特菈莉 2 命', { em: 125 });
  if (id === '10000039' && c >= 6) apply('迪奥娜 6 命', { hpPct: .25 });
  if (id === '10000120' && c >= 4) apply('菲林斯 4 命', { atkPct: .20 });
  if (id === '10000054') apply('庙算无遗', { cr: -1, healing: .25 });
  if (input.teamEnabled !== false && id === '10000060' && ascension >= 1) {
    apply('猜先有方', { hpPct: [.06, .12, .18, .30][party.elements.length - 1]! }, true);
  }
  const needsFontaine = id === '10000088' && ascension >= 4;
  if (needsFontaine) {
    apply('多样性调查', { healing: .05 * party.fontaine, cryo: .05 * (party.count - party.fontaine) }, true);
  }
  if (ascension >= 4) {
    if (id === '10000025') apply('虚实工笔', { hydro: .20 });
    if (id === '10000091') {
      const n = allies.filter(el => ['火', '水', '冰', '雷'].includes(el)).length;
      apply('互助关系网', { atkPct: .20 * Math.min(2, n) }, true);
    }
    if (id === '10000126') apply('叠嶂峦岫出云', { defPct: .15 * count('岩'), em: 60 * count('水') }, true);
  }

  const conditions = panelConditions(id, build, sets);
  for (const effect of conditions) {
    if (effect.value) apply(effect.name, effect.bonuses ?? {}, false, effect.other);
  }
  // Conversions run after flat, percentage and team bonuses. A converted
  // weapon stat never feeds back into another proportional stat conversion.
  const passive = weaponPassive(actor, build, input, base, panel);
  apply(passive.name, passive.bonuses, passive.needs.elements, passive.other);
  panel.hp += base.hp * panel.hpPct;
  panel.atk += base.atk * panel.atkPct;
  panel.def += base.def * panel.defPct;
  const attack = panel.atk - passive.convertedAtk;
  if (id === '10000128' && ascension >= 1) {
    const el = ['火', '水', '雷', '冰'].find(e => count(e));
    if (el) {
      const amount = Math.min(.25, attack * .0001);
      apply('晓风的行军', { anemo: amount, [elementKeys[el]!]: amount }, true);
    }
  }
  if (ascension >= 4) {
    if (id === '10000041') apply('托付于命运吧！', { hydro: .20 * panel.er });
    if (id === '10000052') apply('殊胜之御体', { electro: .40 * Math.max(0, panel.er - 1) });
    if (id === '10000133') apply('淑女的行事准则', { em: Math.min(160, .08 * attack) });
    if (traveler && element === '冰') apply('通明的冽冰', { em: Math.min(160, .08 * attack) });
    if (id === '10000120') apply('幽焰的呢喃', { em: c >= 4 ? Math.min(220, .10 * attack) : Math.min(160, .08 * attack) });
    if (id === '10000130') apply('万类博物图鉴', { em: .05 * panel.def });
    if (id === '10000096') {
      const resist = Math.min(20, Math.max(0, (attack - 1000) / 100));
      apply('唯力量可守护', {}, false, { '所有元素抗性': resist, '物理抗性': resist });
    }
  }
  if (id === '10000070' && c >= 6) {
    const hp = Math.min(50000, panel.hp);
    apply('妮露 6 命', { cr: hp * .000006, cd: hp * .000012 });
  }
  if (id === '10000109' && c >= 6) {
    const em = Math.min(500, Math.max(0, panel.em - 500));
    apply('梦见月瑞希 6 命', { cr: em * .0004, cd: em * .0016 });
  }
  return { base, panel, passive, effects, other, additional, party, visited, needsFontaine, conditions };
}

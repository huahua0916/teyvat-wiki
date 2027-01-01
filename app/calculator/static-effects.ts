import { attributeConfigs, type Attribute } from './damage/config/attributes.ts';
import { artifactConfigs } from './damage/config/artifacts/index.ts';
import type { Build, Stat } from './engine.ts';
import { panelConditions } from './panel-conditions.ts';
import { weaponPassive, type WeaponParty } from './weapon-passive.ts';
import { elementSlots, equipmentParty, travelerElements, type PartyInput } from './equipment-party.ts';

type Sheet = Record<Stat, number>;
type Actor = { id: string; element: string };
type Effect = {
  name: string;
  bonuses: Partial<Sheet>;
  other: Record<string, number>;
  team: boolean;
};

const nonPanelStats = new Set(['移动速度', '普攻速度', '攻击速度', '体力消耗', '受到的伤害']);

// Passive effects that change the wearer's own attributes. Keep each
// source with its numeric contribution so the UI never needs a second formula.
export function applyStaticEffects(actor: Actor, build: Build, input: PartyInput, base: Sheet, panel: Sheet,
  sets: Record<string, number>, combat?: { weaponParty: WeaponParty }) {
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

  for (const [set, count] of Object.entries(sets)) {
    const config = artifactConfigs[set];
    if (!config || count < 2) continue;
    const { name, other, partyResistance } = config;
    if (other) apply(name, {}, false, { [other[0]]: other[1] });
    if (input.teamEnabled !== false && count >= 4 && partyResistance) {
      apply(name, {}, true, Object.fromEntries(party.elements.map(el => [el + '元素抗性', partyResistance])));
    }
  }

  const config = attributeConfigs[id];
  const visited = config?.traveler ? travelerElements(input, element) : [];
  const needsFontaine = config?.fontaineAt !== undefined && ascension >= config.fontaineAt;
  const state = { element, build, input, party, panel, visited, count, attack: 0 };
  function attributes(rules?: Attribute[]) {
    for (const rule of rules ?? []) {
      if (ascension < (rule.ascension ?? 0) || c < (rule.constellation ?? 0)) continue;
      if (rule.when && !rule.when(state)) continue;
      const bonuses = typeof rule.bonuses === 'function' ? rule.bonuses(state) : { ...rule.bonuses };
      apply(rule.name, bonuses, rule.team, rule.other?.(state));
    }
  }
  attributes(config?.before);

  const conditions = panelConditions(id, build, sets).filter(c => !combat || c.set);
  for (const effect of conditions) {
    if (effect.value) apply(effect.name, effect.bonuses ?? {}, false, effect.other);
  }
  // Conversions run after flat, percentage and team bonuses. A converted
  // weapon stat never feeds back into another proportional stat conversion.
  // The weapon view needs the same unconverted inputs for its no-trigger
  // calculation. Final HP, ATK and DEF already contain this passive.
  const weaponInput = combat ? { ...panel } : undefined;
  const passive = weaponPassive(actor, build, input, base, panel, 'static', combat?.weaponParty);
  apply(passive.name, passive.bonuses, !combat && passive.needs.elements, passive.other);
  panel.hp += base.hp * panel.hpPct;
  panel.atk += base.atk * panel.atkPct;
  panel.def += base.def * panel.defPct;
  state.attack = panel.atk - passive.convertedAtk;
  attributes(config?.after);
  return { base, panel, passive, weaponInput, effects, other, additional, party, visited, needsFontaine, conditions };
}

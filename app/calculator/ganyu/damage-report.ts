import { bowViews, ganyu } from '../damage/config/pilots/ganyu.ts';
import type { LoadoutProfile } from '../loadout.ts';
import { isStoredBuild, type Build, type calculate } from '../engine.ts';
import type { LoadoutSnapshot } from './calculator.js';
import { migrateBowConditions, restoreEnemy } from './combat.js';
import { prepareBuild } from './precision.js';
import { elementSlots } from '../equipment-party.ts';

export const damageNames = {
  cryo:'冰伤', physical:'物伤', pyro:'火伤', hydro:'水伤', electro:'雷伤', anemo:'风伤', dendro:'草伤', geo:'岩伤',
};
export const attackTabs = { charged:'二段蓄力', skill:'元素战技', burst:'元素爆发', normal:'其他攻击' };
export const damageMetrics = { expected:'期望伤害', crit:'暴击伤害' };
export const damageMetricOptions = (Object.keys(damageMetrics) as DamageMetric[]).map(value => ({ value, label:damageMetrics[value] }));
export const formatDamage = (n: number) => Math.round(n).toLocaleString('zh-CN');

type Result = ReturnType<typeof calculate>;
export type AttackTab = keyof typeof attackTabs;
export type ComparisonItem = {
  key: string; name: string; build?: Build; artifacts: string;
  weapon?: { name: string; image?: string };
  to?: string;
};
export type DamageMetric = keyof typeof damageMetrics;
export type DamageSetup = {
  enemy: LoadoutSnapshot['enemy'];
  partyElements: string[];
  partyTraits: Record<string, number>;
  shared: Record<string, number>;
  equipment: Record<string, number>;
};

export function damageSetup(snapshot: LoadoutSnapshot): DamageSetup {
  return {
    enemy: restoreEnemy(snapshot.enemy),
    partyElements: elementSlots(snapshot.partyElements),
    partyTraits: { energy:0, moon:0, natlan:0, ...snapshot.partyTraits },
    shared: { ...snapshot.a.sharedBuffs },
    equipment: { ...snapshot.a.equipmentBuffs },
  };
}

// Never let a rejected snapshot fall back to the editor's default equipment.
export function damageBuild(source: Build, profile?: LoadoutProfile) {
  if (!source.weaponId || !isStoredBuild(source, profile)) return;
  const build = prepareBuild(structuredClone(source)) as Build;
  if (!profile || profile.avatarKey === 'ganyu') migrateBowConditions(build);
  return build;
}

const groups: [string, string, [string, string][]][] = Object.entries(bowViews).map(([key, title]) => [
  key, title, ganyu.hits.filter(hit => hit.view === key).map(hit => [hit.id, hit.short]),
]);
export function damageGroups(result: Result, arrowHits: boolean) {
  const hits = new Map(result.rows.map(row => [row.id, row]));
  const extra = result.rows.filter(row => row.group === '装备附加伤害');
  const list = groups.slice();
  if (extra.length) list.splice(3, 0, ['extra','装备附伤',extra.map(r => [r.id, r.id === 'weapon-harp' ? '天空之翼' : r.name])]);
  return list.map(([key, title, labels]) => {
    const rows = labels.flatMap(([id, label]) => {
      const hit = hits.get(id);
      if (!hit) return [];
      const missed = hit.id === 'arrow' && !arrowHits;
      const reaction = hit.reactionDamage;
      const short = hit.id === 'arrow' ? '霜华矢' : hit.id === 'aimed' ? '瞄准射击' :
        key === 'normal' ? '普攻' + label : label;
      return [{
        id:hit.id, element:hit.element, kind:damageNames[hit.element], label, short, missed,
        title:key === 'normal' || key === 'burst' ? title + ' · ' + label : hit.id === 'aimed' ? short : label,
        expected:hit.expected - reaction, crit:hit.crit - reaction, nonCrit:hit.nonCrit - reaction,
        reaction, superconduct:!missed && hit.reaction.startsWith('superconduct'),
        tag:missed ? '未命中' : hit.reaction === 'melt' ? '融化' : '',
        reactionTag:missed ? '' : hit.reaction === 'melt' ? '融化'
          : hit.reaction === 'freeze' || hit.reaction === 'superconduct_freeze' ? '冻结' : '',
        reactionLabel:hit.reaction === 'superconduct_freeze' ? '超导' : hit.reactionLabel,
      }];
    });
    return {key,title,rows,secondary:['normal','aimed','plunge'].includes(key)};
  });
}

export function relativeDamage(value: number, base: number) {
  if (!base) return '—';
  const change = (value-base)/base*100;
  return (change > 0 ? '+' : '') + change.toFixed(1) + '%';
}

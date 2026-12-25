import { isStoredBuild, type Build, type calculate } from '../engine.ts';
import type { LoadoutSnapshot } from './calculator.js';
import { migrateBowConditions, restoreEnemy } from './combat.js';
import { prepareBuild } from './precision.js';
import { elementSlots } from '../equipment-party.ts';

export const damageNames = {
  cryo:'冰伤', physical:'物伤', pyro:'火伤', hydro:'水伤', electro:'雷伤', anemo:'风伤', dendro:'草伤', geo:'岩伤',
};
export const attackTabs = { charged:'二段蓄力', skill:'元素战技', burst:'元素爆发', normal:'其他攻击' };
export const damageMetrics = { expected:'期望伤害', crit:'暴击伤害', nonCrit:'非暴击伤害' };
export const formatDamage = (n: number) => Math.round(n).toLocaleString('zh-CN');

type Result = ReturnType<typeof calculate>;
export type AttackTab = keyof typeof attackTabs;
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
export function damageBuild(source: Build) {
  if (!source.weaponId || !isStoredBuild(source)) return;
  const build = prepareBuild(structuredClone(source)) as Build;
  migrateBowConditions(build);
  return build;
}

const groups: [string, string, [string, string][]][] = [
  ['charged','二段蓄力',[['arrow','霜华矢命中'],['bloom','霜华绽发']]],
  ['skill','元素战技',[['skillCast','战技施放'],['skillBloom','冰莲绽放']]],
  ['burst','元素爆发',[['burst','单枚冰棱']]],
  ['normal','普通攻击',Array.from({length:6}, (_,i) => ['normal'+(i+1), '第 '+(i+1)+' 段'])],
  ['aimed','瞄准射击',[['aimed','未蓄力'],['charge1','一段蓄力']]],
  ['plunge','下落攻击',[['plunge','下落期间'],['lowPlunge','低空坠地'],['highPlunge','高空坠地']]],
];
export function damageGroups(result: Result, arrowHits: boolean) {
  const hits = new Map(result.rows.map(row => [row.id, row]));
  const extra = result.rows.filter(row => row.group === '装备附加伤害');
  const list = groups.slice();
  if (extra.length) list.splice(3, 0, ['extra','装备效果',extra.map(r => [r.id, r.id === 'weapon-harp' ? '天空之翼' : r.name])]);
  return list.map(([key, title, labels]) => {
    const rows = labels.flatMap(([id, label]) => {
      const hit = hits.get(id);
      if (!hit) return [];
      const missed = hit.id === 'arrow' && !arrowHits;
      const reaction = hit.reactionDamage;
      const short = hit.id === 'arrow' ? '霜华矢' : hit.id === 'aimed' ? '瞄准射击' :
        key === 'normal' ? '普攻' + label : label;
      return [{
        id:hit.id, kind:damageNames[hit.element], label, short, missed, total:false,
        title:key === 'normal' || key === 'burst' ? title + ' · ' + label : hit.id === 'aimed' ? short : label,
        expected:hit.expected - reaction, crit:hit.crit - reaction, nonCrit:hit.nonCrit - reaction,
        reaction, tag:missed ? '未命中' : hit.reaction === 'melt' ? '融化' : '',
        reactionLabel: hit.reactionLabel,
      }];
    });
    // The engine sums unrounded hits, excludes a missed arrow and counts the reaction once.
    const total = key === 'charged' && result.totals.find(row => row.id === 'charged');
    if (total) rows.unshift({
      id:'chargedTotal', label:'合计', short:'蓄力合计', title:'二段蓄力合计', total:true,
      kind:damageNames.cryo, missed:false, expected:total.expected, crit:total.crit, nonCrit:total.nonCrit,
      reaction:0, reactionLabel:'', tag:!arrowHits ? '仅绽发' : total.reactionDamage ? '含超导' : '',
    });
    return {key,title,rows,secondary:['normal','aimed','plunge'].includes(key)};
  });
}

export function relativeDamage(value: number, base: number) {
  if (!base) return '—';
  const change = (value-base)/base*100;
  return (change > 0 ? '+' : '') + change.toFixed(1) + '%';
}

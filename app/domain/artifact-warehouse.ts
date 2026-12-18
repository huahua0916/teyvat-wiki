import { artifactCatalog, mainStats, subStats, validateArtifact } from './my-artifacts.ts';
import type { ArtifactInput, ArtifactSubstat, OwnedArtifact, Stat } from './my-artifacts.ts';
import type { CharacterShowcaseResult } from './character-showcase.ts';
import { flatStat, renderedNumber, planRolls, resolveRoll } from './artifact-rolls.ts';

export const artifactSets = new Map(artifactCatalog.map(s => [s.id, s]));
export const sortStats: Stat[] = ['cr','cd','em','atkPct','hpPct','defPct','er','atk','hp','def',
  'healing','physical','cryo','pyro','anemo','hydro','geo','electro','dendro'];
export const primaryStats = sortStats.filter(stat => mainStats.some(list => list.includes(stat)));
export const secondaryStats = sortStats.filter(stat => subStats.includes(stat));
export const names: Record<Stat,string> = {
  hp:'生命值', hpPct:'生命值', atk:'攻击力', atkPct:'攻击力', def:'防御力', defPct:'防御力',
  em:'元素精通', er:'元素充能效率', cr:'暴击率', cd:'暴击伤害', healing:'治疗加成', physical:'物理伤害加成',
  pyro:'火元素伤害加成', cryo:'冰元素伤害加成', hydro:'水元素伤害加成', electro:'雷元素伤害加成',
  geo:'岩元素伤害加成', anemo:'风元素伤害加成', dendro:'草元素伤害加成',
};
export const compactName = (stat: Stat) => names[stat].replace('元素伤害加成','伤加成').replace('物理伤害加成','物伤加成').replace('元素充能效率','充能效率');
export const statOption = (stat: Stat, compact = false) => (compact ? compactName(stat) : names[stat]) + (stat.endsWith('Pct') ? '%' : '');
const integers = new Intl.NumberFormat('zh-CN', {maximumFractionDigits:0});
export const shownValue = (row: ArtifactSubstat) => row.shown ?? renderedNumber(row.stat, row.value);
export function formatAffix(row: ArtifactSubstat) {
  const n = shownValue(row);
  return flatStat(row.stat) ? integers.format(n) : n.toFixed(1) + '%';
}

export function upgradeMarkers(item: ArtifactInput) {
  const {rarity, level, subs} = item;
  const known = subs.map(sub => sub.upgrades);
  if (known.every(n => n !== undefined) || rarity < 4) return known;
  const counts = subs.map(sub => sub.upgrades !== undefined ? [sub.upgrades] :
    resolveRoll(rarity, level, sub.stat, sub.value)?.counts ?? []);
  const plan = planRolls(rarity, level, counts);
  return plan.valid ? plan.upgrades : known;
}

export interface WarehouseFilters {
  sets: string[];
  mains: Stat[];
  subs: Stat[];
  mode: 'all' | 'any';
}
export const emptyFilters = (): WarehouseFilters => ({sets:[], mains:[], subs:[], mode:'all'});
export const filterCount = (f:WarehouseFilters) => f.sets.length + f.mains.length + f.subs.length;
export function matches(item:ArtifactInput, f:WarehouseFilters, ignoreSet = false) {
  if (!ignoreSet && f.sets.length && !f.sets.includes(item.set)) return false;
  if (f.mains.length && !f.mains.includes(item.main.stat)) return false;
  if (!f.subs.length) return true;
  const has = (key:Stat) => item.subs.some(s => s.stat === key);
  return f.mode === 'all' ? f.subs.every(has) : f.subs.some(has);
}

export function orderArtifacts(items: OwnedArtifact[], keys: Stat[]) {
  const ranked = items.map(item => {
    const values = keys.map(k => {
      const row = item.main.stat === k ? item.main : item.subs.find(sub => sub.stat === k);
      return row ? shownValue(row) : 0;
    });
    return {item, values, count:values.filter(Boolean).length};
  });
  ranked.sort((a,b) => {
    if (a.count !== b.count) return b.count - a.count;
    // Compare the entire match pattern before comparing any of the values.
    for (const i of keys.keys()) {
      const d = Number(!!b.values[i]) - Number(!!a.values[i]);
      if (d) return d;
    }
    for (const i of keys.keys()) {
      const d = b.values[i]! - a.values[i]!;
      if (d) return d;
    }
    return (keys.length && b.item.level - a.item.level)
      || a.item.createdAt.localeCompare(b.item.createdAt)
      || (a.item.importIndex ?? 0) - (b.item.importIndex ?? 0)
      || a.item.id.localeCompare(b.item.id);
  });
  return ranked.map(r => r.item);
}

// Public showcase data has no item ID. A stable ID per UID, piece and occurrence
// keeps retries idempotent even when two characters swap their equipment.
async function showcaseId(key:string, occurrence:number) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key + '/' + occurrence));
  const bytes = new Uint8Array(digest,0,16);
  bytes[6] = (bytes[6]! & 15) | 0x80;
  bytes[8] = (bytes[8]! & 63) | 0x80;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2,'0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}

export async function showcaseArtifacts(result:CharacterShowcaseResult) {
  const occurrences = new Map<string,number>();
  const pieces = result.members.flatMap(({gear}) => {
    if (!gear || gear.offShowcase || gear.uid !== result.uid) return [];
    return gear.artifacts.flatMap((piece,slot) => piece ? [{...piece,slot}] : []);
  });
  if (!pieces.length) throw new Error(result.members.some(m => m.gear)
    ? '公开展柜中没有已装备的圣遗物。' : '请在游戏展柜中放入角色并开启「显示角色详情」。');
  return Promise.all(pieces.map(async (piece,importIndex) => {
    const {slot,set,rarity,level,main,subs} = piece;
    const key = JSON.stringify([result.uid,set,slot,rarity,level,main.stat,main.value,
      subs.map(s => [s.stat,s.value]).sort()]);
    const occurrence = occurrences.get(key) ?? 0;
    occurrences.set(key, occurrence + 1);
    const id = await showcaseId(key, occurrence);
    return validateArtifact({...piece,importIndex,id,note:'',locked:false});
  }));
}

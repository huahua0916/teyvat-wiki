// Enka uses whole numbers for the attributes printed on equipment cards and
// individual roll IDs for their underlying values. Keep both representations.
import catalog from '../data/catalog.json' with {type:'json'};
import skillData from '../data/showcase-skills.json' with {type:'json'};
import { artifactCatalog } from './my-artifacts.ts';
import values from './artifact-values.json' with {type:'json'};
import type { Stat } from './artifact-stats.ts';

import { panelPropertyIds, showcaseNickname, validateShowcase, type ShowcaseMember, type ShowcasePiece } from './character-showcase.ts';

const ganyuId = 10000037;
const slotNames = ['EQUIP_BRACER','EQUIP_NECKLACE','EQUIP_SHOES','EQUIP_RING','EQUIP_DRESS'];
const names = new Map(catalog.entries.filter(e => e.kind === 'characters').map(e => [Number(e.id), e.name]));
const sets = new Map(artifactCatalog.map(s => [s.catalogId,s.id]));
const properties: Record<string,Stat> = {
  HP:'hp', HP_PERCENT:'hpPct', ATTACK:'atk', ATTACK_PERCENT:'atkPct', DEFENSE:'def', DEFENSE_PERCENT:'defPct',
  CRITICAL:'cr', CRITICAL_HURT:'cd', CHARGE_EFFICIENCY:'er', ELEMENT_MASTERY:'em', HEAL_ADD:'healing',
  FIRE_ADD_HURT:'pyro', ICE_ADD_HURT:'cryo', WIND_ADD_HURT:'anemo', GRASS_ADD_HURT:'dendro',
  ROCK_ADD_HURT:'geo', WATER_ADD_HURT:'hydro', ELEC_ADD_HURT:'electro', PHYSICAL_ADD_HURT:'physical',
};
const rollTypes: Record<number,Stat> = {2:'hp',3:'hpPct',5:'atk',6:'atkPct',8:'def',9:'defPct',20:'cr',22:'cd',23:'er',24:'em'};
const panelIds = {hp:2000, atk:2001, def:2002, em:28, cr:20, cd:22, er:23, cryo:46};
// Skill order and constellation groups from AvatarSkillDepot/AvatarSkill and Enka store/characters.json.
const skillOrders: Record<string,number[][]> = skillData;
type Weapon = {level:number; promoteLevel?:number; affixMap?:Record<string,number>};
type Relic = {
  level:number; appendPropIdList?:number[];
};
type Equip = {
  itemId:number; weapon?:Weapon; reliquary?:Relic;
  flat:{setId?:number; icon?:string; equipType:string; rankLevel:number; reliquaryMainstat:{mainPropId:string;statValue:number};
    weaponStats?:{appendPropId:string;statValue:number}[];
    reliquarySubstats?:{appendPropId:string;statValue:number}[]};
};
type Avatar = {
  avatarId:number; skillDepotId?:number; equipList:Equip[]; propMap:Record<string,{ival?:string;val?:string}>; talentIdList?:number[];
  skillLevelMap:Record<string,number>; proudSkillExtraLevelMap?:Record<string,number>; fightPropMap:Record<string,number>;
};
export type ShowcaseResponse = {
  uid:string|number; ttl?:number; playerInfo?:{nickname?:string; showAvatarInfoList?:{avatarId:number}[]}; avatarInfoList?:Avatar[];
};
function property(id:string) {
  const stat = properties[id.replace(/^FIGHT_PROP_/,'')];
  if (!stat) throw new Error('这件装备的属性尚未收录。');
  return stat;
}
function relic(item:Equip):ShowcasePiece {
  const {flat, reliquary} = item;
  const iconSet = /^UI_RelicIcon_(\d+)_/.exec(flat.icon ?? '')?.[1];
  const set = sets.get(flat.setId ?? Number(iconSet));
  if (!set || !reliquary) throw new Error('该圣遗物套装尚未收录。');
  const tiers = values.sub[String(flat.rankLevel) as keyof typeof values.sub] as Record<string,number[]> | undefined;
  const totals: Partial<Record<Stat,number>> = {};
  const counts: Partial<Record<Stat,number>> = {};
  const complete = (reliquary.appendPropIdList ?? []).every(id => {
    const stat = rollTypes[Math.floor(id%1000/10)];
    const tier = stat && tiers?.[stat]?.[id%10-1];
    if (!stat || tier === undefined) return false;
    counts[stat] = (counts[stat] ?? 0) + 1;
    totals[stat] = (totals[stat] ?? 0) + tier;
    return true;
  });
  const subs: ShowcasePiece['subs'] = (flat.reliquarySubstats ?? []).map(row => {
    const stat = property(row.appendPropId), shown = row.statValue;
    const exact = totals[stat];
    const tolerance = ['hp','atk','def','em'].includes(stat) ? .501 : .051;
    if (complete && exact !== undefined && Math.abs(exact/100-shown) <= tolerance)
      return {stat,shown,value:exact/100,precision:'uid',upgrades:counts[stat]!-1};
    return {stat,shown,value:shown,precision:'flat'};
  });
  return {set, level:reliquary.level-1, rarity:flat.rankLevel,
    main:{stat:property(flat.reliquaryMainstat.mainPropId),value:flat.reliquaryMainstat.statValue}, subs};
}
function characterGear(avatar:Avatar, uid:string, at:string, nickname?:string) {
  const weapon = avatar.equipList?.find(item => item.weapon);
  if (!weapon?.weapon) throw new Error('缺少武器详情');
  const artifacts = Array<ShowcasePiece|null>(5).fill(null);
  for (const item of avatar.equipList) {
    if (!item.reliquary) continue;
    const slot = slotNames.indexOf(item.flat.equipType);
    if (slot < 0 || artifacts[slot]) throw new Error('圣遗物部位无效');
    artifacts[slot] = relic(item);
  }
  const prop = (id:number) => avatar.propMap?.[id]?.ival ?? avatar.propMap?.[id]?.val;
  const order = skillOrders[avatar.avatarId+'-'+avatar.skillDepotId] ?? skillOrders[avatar.avatarId];
  const talents = order?.every(([id=0]) => Number.isInteger(avatar.skillLevelMap?.[id]))
    ? order.map(([id=0, proud=0]) => avatar.skillLevelMap[id]! + (avatar.proudSkillExtraLevelMap?.[proud] ?? 0)) : undefined;
  const panel = Object.fromEntries(Object.entries(panelPropertyIds)
    .filter(([,id]) => Number.isFinite(avatar.fightPropMap?.[id]))
    .map(([key,id]) => [key,avatar.fightPropMap[id]]));
  const weaponStats = weapon.flat.weaponStats?.flatMap(row => {
    const stat = row.appendPropId === 'FIGHT_PROP_BASE_ATTACK' ? 'atk' : properties[row.appendPropId.replace(/^FIGHT_PROP_/, '')];
    return stat && row.statValue > 0 ? [{stat,value:row.statValue}] : [];
  });
  const travelerElements: Record<number,string> = {1:'无',2:'火',3:'水',4:'风',5:'冰',6:'岩',7:'雷',8:'草'};
  const travelerElement = [10000005,10000007].includes(avatar.avatarId) && avatar.skillDepotId
    ? travelerElements[avatar.skillDepotId % 100] : undefined;
  return validateShowcase({uid, nickname, at, panel, weaponStats, travelerElement, level:Number(prop(4001)), ascension:Number(prop(1002) ?? 0),
    con:avatar.talentIdList?.length ?? 0, talents, weaponId:weapon.itemId, weaponLevel:weapon.weapon.level,
    weaponAscension:weapon.weapon.promoteLevel ?? 0, refine:(Object.values(weapon.weapon.affixMap ?? {})[0] ?? 0)+1, artifacts});
}
export function normalizeShowcase(raw:ShowcaseResponse,uid:string,date=new Date()) {
  if (String(raw.uid)!==uid || !raw.playerInfo) throw new Error('展柜返回的数据不完整。');
  const nickname = showcaseNickname(raw.playerInfo.nickname);
  const at = date.toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
  const avatars = new Map((raw.avatarInfoList ?? []).map(a => [a.avatarId,a]));
  const ids = new Set([...(raw.playerInfo.showAvatarInfoList ?? []).map(a => a.avatarId), ...avatars.keys()]);
  const members: ShowcaseMember[] = Array.from(ids, id => {
    const avatar = avatars.get(id), name = names.get(id);
    const entry = {id:String(id), name:name ?? '角色 '+id};
    if (!name) return {...entry, gear:null, issue:'图鉴尚未收录'};
    if (!avatar) return {...entry, gear:null, issue:'未公开角色详情'};
    try { return {...entry, gear:characterGear(avatar, uid, at, nickname)}; }
    catch { return {...entry, gear:null, issue:'装备详情不完整或尚未收录'}; }
  });
  // The single-character editor consumes its existing compact Ganyu payload.
  const gear = members.find(m => m.id === String(ganyuId))?.gear;
  const fightProps = avatars.get(ganyuId)?.fightPropMap;
  const panel = Object.fromEntries(Object.entries(panelIds).map(([key,id]) => [key,fightProps?.[id] ?? 0]));
  const people = gear?.talents ? [{...gear, key:'ganyu', bow:gear.weaponId, talents:gear.talents!, panel}] : [];
  return {uid, at, ...(nickname ? {nickname} : {}), public:avatars.size > 0, members, people,
    others:members.filter(m => !gear || m.id !== String(ganyuId)).map(m => m.name)};
}

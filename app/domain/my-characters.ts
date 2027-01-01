import { panelPropertyIds, showcaseNickname, showcaseBuildKey, validateShowcase, type CharacterShowcase, type PanelStat } from './character-showcase.ts';
import artifactValues from './artifact-values.json' with {type:'json'};
import { fullLevelMainValue } from './artifact-entry.ts';
import catalog from '../data/catalog.json' with { type: 'json' };
import { artifactCatalog, type Affix, validateArtifact, toCalculatorArtifact, ArtifactValidationError, type ArtifactInput } from './my-artifacts.ts';
export const characterCatalog = catalog.entries.filter(e => e.kind === 'characters');
export const CHARACTER_LIMIT = characterCatalog.length;
export const PLAN_LIMIT = 20;
export const GANYU_ID = '10000037';
export interface CharacterPlan { id: string; name: string; artifacts: ArtifactInput[] }
export interface CharacterInput {
  id: string;
  plans: CharacterPlan[];
  showcase?: CharacterShowcase;
  otherShowcases?: CharacterShowcase[];
  // Equipment for the loadout library only. Never feed it to the public panel.
  loadoutHistory?: CharacterShowcase[];
}
export interface OwnedCharacter extends CharacterInput { version: number; createdAt: string; updatedAt: string }
export class CharacterValidationError extends Error {}
export function validatePlan(value: unknown): CharacterPlan {
  const p = value as CharacterPlan | null;
  if (!p || typeof p.id !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(p.id)) throw new CharacterValidationError('配装方案编号无效。');
  if (typeof p.name !== 'string' || !p.name.trim() || p.name.trim().length > 30) throw new CharacterValidationError('请填写 1–30 字的方案名称。');
  if (!Array.isArray(p.artifacts) || p.artifacts.length !== 5 || p.artifacts.some(a => !a)) throw new CharacterValidationError('请先配齐五个部位的圣遗物。');
  let artifacts: ArtifactInput[];
  try { artifacts = p.artifacts.map(validateArtifact); }
  catch (e) { if (e instanceof ArtifactValidationError) throw new CharacterValidationError(e.message); throw e; }
  if (artifacts.some((a,i) => a.slot !== i)) throw new CharacterValidationError('圣遗物部位不匹配，请按花、羽、沙、杯、冠配置。');
  if (new Set(artifacts.map(a => a.id)).size !== 5) throw new CharacterValidationError('同一方案不能重复选用同一件圣遗物。');
  return { id: p.id, name: p.name.trim(), artifacts };
}
function loadoutEquipment(gear: CharacterShowcase): CharacterShowcase {
  const {uid, at, level, ascension, con, talents, weaponId, weaponLevel, weaponAscension, refine, artifacts, travelerElement} = gear;
  return {uid, at, level, ascension, con, talents, weaponId, weaponLevel, weaponAscension, refine, artifacts, travelerElement};
}

export function validateCharacter(value: unknown): CharacterInput {
  const c = value as CharacterInput | null;
  if (!c || !characterCatalog.some(e => e.id === c.id)) throw new CharacterValidationError('请选择图鉴中已有的角色。');
  if (!Array.isArray(c.plans) || c.plans.length > PLAN_LIMIT) throw new CharacterValidationError(`每个角色最多保存 ${PLAN_LIMIT} 套配装。`);
  const plans = c.plans.map(validatePlan);
  if (new Set(plans.map(p => p.id)).size !== plans.length) throw new CharacterValidationError('存在重复的方案编号。');
  if (new Set(plans.map(p => p.name)).size !== plans.length) throw new CharacterValidationError('同一角色下的方案名称不能重复。');
  if (c.showcase === undefined) return {id:c.id, plans};
  try {
    const showcase = validateShowcase(c.showcase);
    if (c.otherShowcases !== undefined && !Array.isArray(c.otherShowcases)) throw new Error();
    const others = (c.otherShowcases ?? []).map(validateShowcase);
    const uids = new Set([showcase.uid, ...others.map(s => s.uid)]);
    if (uids.size !== others.length + 1) throw new Error();
    const history = (c.loadoutHistory ?? []).map(validateShowcase).map(loadoutEquipment);
    if (history.some(g => !uids.has(g.uid))) throw new Error();
    return {id:c.id, plans, showcase, ...(others.length ? {otherShowcases:others} : {}),
      ...(history.length ? {loadoutHistory: history} : {})};
  }
  catch { throw new CharacterValidationError('展柜角色或装备数据不完整。'); }
}
export function planToCalculator(characterId: string, plan: CharacterPlan, preserveGrade = false) {
  // Legacy five-piece plans are keyed by catalog ID, including both travelers.
  if (!characterCatalog.some(c => c.id === characterId && !c.hidden)) throw new CharacterValidationError('无法识别方案对应的角色。');
  return planArtifacts(plan, preserveGrade);
}
export function planArtifacts(plan: CharacterPlan, preserveGrade = false) {
  return validatePlan(plan).artifacts.map(a => preserveGrade
    ? {...toCalculatorArtifact(a), rarity:a.rarity, level:a.level}
    : toCalculatorArtifact(a));
}
export function parseCharacterBackup(text: string): CharacterInput[] {
  if (text.length > 16000000) throw new CharacterValidationError('备份文件不能超过 16 MB。');
  let data;
  try { data = JSON.parse(text); } catch { throw new CharacterValidationError('备份不是有效的 JSON 文件。'); }
  if (data?.format !== 'teyvat-my-characters' || data?.version !== 1 || !Array.isArray(data.items) || data.items.length > CHARACTER_LIMIT) throw new CharacterValidationError('不支持的角色备份格式。');
  const items = data.items.map(validateCharacter) as CharacterInput[];
  if (new Set(items.map(c => c.id)).size !== items.length) throw new CharacterValidationError('备份中存在重复角色。');
  return items;
}

export function calculatorToPlan(name: string, pieces: {set:string;main:Affix;subs:Affix[];rarity?:number;level?:number}[], id: string): CharacterPlan {
  return validatePlan({id,name,artifacts:pieces.map((a,slot)=>{
    const set=artifactCatalog.find(s=>s.id===a.set);
    if(!set)throw new CharacterValidationError(`请先为第 ${slot+1} 个部位选择具体套装。`);
    const rarity=a.rarity ?? [5,4].find(r=>set.rarities.includes(r) && Math.abs(fullLevelMainValue(r,slot,a.main.stat)-a.main.value)<0.051);
    if(!rarity)throw new CharacterValidationError(`第 ${slot+1} 个部位的主词条不符合四星或五星满级数值，请先检查。`);
    const level=a.level ?? (rarity===5?20:16);
    const table=artifactValues.main[String(rarity) as keyof typeof artifactValues.main] as Partial<Record<Affix['stat'],number[]>> | undefined;
    const expected=table?.[a.main.stat]?.[level];
    const flat=['hp','atk','def','em'].includes(a.main.stat);
    if(expected===undefined || Math.abs(expected-a.main.value)>(flat?0.501:0.051))throw new CharacterValidationError(`第 ${slot+1} 个部位的主词条与星级和强化等级不匹配。`);
    return {id:crypto.randomUUID(),set:a.set,slot,rarity,level,main:{...a.main},subs:a.subs.filter(s=>s.value>0).map(s=>({...s})),note:'',locked:false};
  })});
}

export function characterShowcases(c: CharacterInput) {
  return c.showcase ? [c.showcase, ...(c.otherShowcases ?? [])] : [];
}

// Apply only the missing metadata to the latest saved records, never the gear from a background lookup.
export function fillShowcaseNicknames(record: CharacterInput, names: ReadonlyMap<string, string>): CharacterInput | null {
  let changed = false;
  const gear = characterShowcases(record).map(item => {
    const nickname = names.get(item.uid);
    if (!nickname || showcaseNickname(item.nickname)) return item;
    changed = true;
    return {...item, nickname};
  });
  if (!changed) return null;
  const [showcase, ...otherShowcases] = gear;
  return {id:record.id, plans:record.plans, showcase, ...(otherShowcases.length ? {otherShowcases} : {}),
    ...(record.loadoutHistory && {loadoutHistory:record.loadoutHistory})};
}

// A complete UID lookup records the display order and retains the last gear of absent members.
export function prepareShowcaseRoster(existing: CharacterInput[], incoming: CharacterInput[], uid: string) {
  if (!/^\d{9,10}$/.test(uid) || !incoming.length ||
      incoming.some(item => item.showcase?.uid !== uid || item.otherShowcases?.length || item.plans.length))
    throw new CharacterValidationError('未取得该 UID 的公开角色详情。');
  const previous = existing.flatMap(item => {
    const gear = characterShowcases(item).find(gear => gear.uid === uid);
    return gear ? [{id:item.id, gear}] : [];
  });
  const uidAddedAt = previous.length ? Math.min(...previous.map(row => row.gear.uidAddedAt ?? 0)) : Date.now();
  const nickname = incoming.find(item => item.showcase?.nickname)?.showcase?.nickname
    ?? previous.find(row => row.gear.nickname)?.gear.nickname;
  const seen = new Set(incoming.map(item => item.id));
  const items: CharacterInput[] = incoming.map((item, rosterPosition) => ({
    id:item.id, plans:[], showcase:{...item.showcase!, nickname, uidAddedAt, rosterPosition, offShowcase:undefined},
  }));
  for (const {id, gear} of previous) {
    if (!seen.has(id) && (!gear.offShowcase || gear.nickname !== nickname))
      items.push({id, plans:[], showcase:{...gear, nickname, uidAddedAt, offShowcase:true}});
  }
  return items;
}

export function withoutShowcaseUids(record: CharacterInput, uids: ReadonlySet<string>): CharacterInput | null {
  const existing = characterShowcases(record);
  const keep = existing.filter(gear => !uids.has(gear.uid));
  if (keep.length === existing.length) return null;
  const [showcase, ...otherShowcases] = keep;
  const history = record.loadoutHistory?.filter(g => !uids.has(g.uid));
  return {id: record.id, plans: record.plans, ...(showcase && {showcase}), ...(otherShowcases.length && {otherShowcases}),
    ...(history?.length && {loadoutHistory:history})};
}

// A fresh lookup may contain a new read time even when the equipment is identical.
export function mergeCharacterShowcase(existing: CharacterInput, incoming: CharacterInput) {
  const incomingGear = incoming.showcase;
  if (!incomingGear) return null;
  const records = characterShowcases(existing);
  const previous = records.find(s => s.uid === incomingGear.uid);
  const gear = !incomingGear.nickname && previous?.nickname ? {...incomingGear, nickname:previous.nickname} : incomingGear;
  if (previous && JSON.stringify({...previous, at:gear.at}) === JSON.stringify(gear)) return null;
  if (gear.offShowcase && previous && existing.showcase?.uid !== gear.uid) {
    return {...existing, otherShowcases:records.slice(1).map(row => row.uid === gear.uid ? gear : row)};
  }
  const others = records.filter(s => s.uid !== gear.uid);
  const merged = {...existing, showcase:gear, ...(others.length ? {otherShowcases:others} : {})};
  if (previous?.talents) {
    const before = showcaseBuildKey(previous);
    const history = existing.loadoutHistory ?? [];
    if (before !== showcaseBuildKey(gear) && !history.some(g => g.uid === gear.uid && showcaseBuildKey(g) === before)) {
      merged.loadoutHistory = [...history, loadoutEquipment(previous)];
    }
  }
  return merged;
}

const charactersById = new Map(characterCatalog.map(entry => [entry.id, entry]));
export type ShowcaseRosterMember = {character: typeof characterCatalog[number]; gear: CharacterShowcase};

// Compare what is displayed for this UID, independently of loadout history.
// Moving a character out of the showcase only marks the last record as retained.
export function showcaseChanges(before: ShowcaseRosterMember[], after: ShowcaseRosterMember[]) {
  const previous = new Map(before.map(({character, gear}) => [character.id, gear]));
  const roles: string[] = [], updated: string[] = [];
  for (const {character, gear} of after) {
    if (gear.offShowcase) continue;
    const old = previous.get(character.id);
    if (!old) roles.push(character.name);
    else if (showcaseBuildKey(old) !== showcaseBuildKey(gear) ||
      Object.keys(panelPropertyIds).some(key => old.panel?.[key as PanelStat] !== gear.panel?.[key as PanelStat]) ||
      JSON.stringify(old.weaponStats) !== JSON.stringify(gear.weaponStats)) {
      updated.push(character.name);
    }
  }
  return {roles, updated};
}

export function showcaseRosters(items: readonly CharacterInput[]) {
  const result = new Map<string, ShowcaseRosterMember[]>();
  for (const record of items) {
    const character = charactersById.get(record.id);
    if (!character) continue;
    for (const gear of characterShowcases(record)) {
      let list = result.get(gear.uid);
      if (!list) result.set(gear.uid, list = []);
      list.push({character, gear});
    }
  }
  for (const list of result.values()) list.sort((a,b) => Number(!!a.gear.offShowcase) - Number(!!b.gear.offShowcase)
    || (a.gear.rosterPosition ?? Infinity) - (b.gear.rosterPosition ?? Infinity) || a.character.id.localeCompare(b.character.id));
  return result;
}
export function playerName(roster: ShowcaseRosterMember[]) {
  for (const {gear} of roster) {
    const nickname = showcaseNickname(gear.nickname);
    if (nickname) return nickname;
  }
}
export function showcaseAccounts(groups: Map<string, ShowcaseRosterMember[]>) {
  return [...groups]
    .map(([uid, members]) => ({
      uid,
      nickname: playerName(members),
      addedAt: Math.min(...members.map(m => m.gear.uidAddedAt ?? 0)),
    }))
    .sort((a,b) => a.addedAt - b.addedAt || a.uid.localeCompare(b.uid));
}

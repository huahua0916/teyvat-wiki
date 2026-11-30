import { fullLevelMainValue } from './artifact-entry.ts';
import catalog from '../data/catalog.json' with { type: 'json' };
import { artifactCatalog, type Affix, validateArtifact, toCalculatorArtifact, ArtifactValidationError, type ArtifactInput } from './my-artifacts.ts';
export const characterCatalog = catalog.entries.filter(e => e.kind === 'characters');
export const CHARACTER_LIMIT = characterCatalog.length;
export const PLAN_LIMIT = 20;
export const GANYU_ID = '10000037';
export interface CharacterPlan { id: string; name: string; artifacts: ArtifactInput[] }
export interface CharacterInput { id: string; plans: CharacterPlan[] }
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
export function validateCharacter(value: unknown): CharacterInput {
  const c = value as CharacterInput | null;
  if (!c || !characterCatalog.some(e => e.id === c.id)) throw new CharacterValidationError('请选择图鉴中已有的角色。');
  if (!Array.isArray(c.plans) || c.plans.length > PLAN_LIMIT) throw new CharacterValidationError(`每个角色最多保存 ${PLAN_LIMIT} 套配装。`);
  const plans = c.plans.map(validatePlan);
  if (new Set(plans.map(p => p.id)).size !== plans.length) throw new CharacterValidationError('存在重复的方案编号。');
  if (new Set(plans.map(p => p.name)).size !== plans.length) throw new CharacterValidationError('同一角色下的方案名称不能重复。');
  return { id: c.id, plans };
}
export function planToCalculator(characterId: string, plan: CharacterPlan) {
  if (characterId !== GANYU_ID) throw new CharacterValidationError('该角色暂未接入伤害计算，可先保存配装方案。');
  return validatePlan(plan).artifacts.map(toCalculatorArtifact);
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

export function calculatorToPlan(name: string, pieces: {set:string;main:Affix;subs:Affix[]}[], id: string): CharacterPlan {
  return validatePlan({id,name,artifacts:pieces.map((a,slot)=>{
    const set=artifactCatalog.find(s=>s.id===a.set);
    if(!set)throw new CharacterValidationError(`请先为第 ${slot+1} 个部位选择具体套装。`);
    const rarity=[5,4].find(r=>set.rarities.includes(r) && Math.abs(fullLevelMainValue(r,slot,a.main.stat)-a.main.value)<0.051);
    if(!rarity)throw new CharacterValidationError(`第 ${slot+1} 个部位的主词条不符合四星或五星满级数值，请先检查。`);
    return {id:crypto.randomUUID(),set:a.set,slot,rarity,level:rarity===5?20:16,main:{...a.main},subs:a.subs.filter(s=>s.value>0).map(s=>({...s})),note:'',locked:false};
  })});
}

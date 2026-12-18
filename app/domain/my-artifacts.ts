import catalog from './artifact-catalog.json' with { type: 'json' };
import { mainStats, subStats, type Affix } from './artifact-stats.ts';
export { statLabels, slots, mainStats, subStats } from './artifact-stats.ts';
export type { Stat, Affix } from './artifact-stats.ts';
export const artifactCatalog = catalog;
export const ARTIFACT_LIMIT = 2000;
export const artifactLevelCap = (rarity: number) => [0, 4, 4, 12, 16, 20][rarity] ?? 0;
export interface ArtifactSubstat extends Affix {
    shown?: number;
    precision?: 'resolved' | 'display' | 'uid' | 'flat';
    upgrades?: number;
}
export interface ArtifactInput {
    id: string;
    set: string;
    slot: number;
    rarity: number;
    level: number;
    main: Affix;
    subs: ArtifactSubstat[];
    importIndex?: number;
    note: string;
    locked: boolean;
}
export interface OwnedArtifact extends ArtifactInput {
    version: number;
    createdAt: string;
    updatedAt: string;
}
export class ArtifactValidationError extends Error {
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validateArtifact(value: unknown): ArtifactInput {
    if (!value || typeof value !== 'object')
        throw new ArtifactValidationError('圣遗物数据格式不正确。');
    const a = value as ArtifactInput;
    const set = catalog.find(s => s.id === a.set);
    if (!uuid.test(a.id || ''))
        throw new ArtifactValidationError('圣遗物编号无效。');
    if (!set || !Number.isInteger(a.slot) || !set.slots.includes(a.slot))
        throw new ArtifactValidationError('请选择与套装匹配的部位。');
    if (!set.rarities.includes(a.rarity) && !set.rarityExceptions?.some(item => item.slot === a.slot && item.rarity === a.rarity))
        throw new ArtifactValidationError('该套装部位不支持所选星级。');
    if (!Number.isInteger(a.level) || a.level < 0 || a.level > artifactLevelCap(a.rarity))
        throw new ArtifactValidationError('强化等级超出该星级的范围。');
    const number = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= 100000;
    if (!a.main || !mainStats[a.slot]?.includes(a.main.stat) || !number(a.main.value))
        throw new ArtifactValidationError('请选择有效主词条，并填写大于 0 的数值。');
    if (!Array.isArray(a.subs) || a.subs.length > 4 || a.subs.some(s => !s || !subStats.includes(s.stat) || !number(s.value)))
        throw new ArtifactValidationError('副词条最多四条，数值需大于 0；没有的词条请移除。');
    if (new Set([a.main.stat, ...a.subs.map(s => s.stat)]).size !== a.subs.length + 1)
        throw new ArtifactValidationError('主副词条不能相同，副词条也不能重复。');
    if (typeof a.note !== 'string' || a.note.length > 120 || typeof a.locked !== 'boolean')
        throw new ArtifactValidationError('备注最多 120 个字，锁定状态须有效。');
    const subs = a.subs.map(({ stat, value, shown, precision, upgrades }) => {
        const sub: ArtifactSubstat = { stat, value };
        if (number(shown) && Math.abs(shown - value) <= (['hp','atk','def','em'].includes(stat) ? .501 : .051))
            sub.shown = shown;
        if (precision && ['resolved','display','uid','flat'].includes(precision)) sub.precision = precision;
        if (upgrades !== undefined && Number.isInteger(upgrades) && upgrades >= 0 && upgrades <= Math.floor(a.level / 4))
            sub.upgrades = upgrades;
        return sub;
    });
    const result: ArtifactInput = { id: a.id, set: a.set, slot: a.slot, rarity: a.rarity, level: a.level,
        main: { stat: a.main.stat, value: a.main.value }, subs, note: a.note.trim(), locked: a.locked };
    if (a.importIndex !== undefined && Number.isSafeInteger(a.importIndex) && a.importIndex >= 0 && a.importIndex < ARTIFACT_LIMIT)
        result.importIndex = a.importIndex;
    return result;
}
export function toCalculatorArtifact(a: ArtifactInput) {
    const subs = a.subs.map(s => ({ ...s }));
    for (const stat of subStats) {
        if (subs.length === 4)
            break;
        if (stat !== a.main.stat && !subs.some(s => s.stat === stat))
            subs.push({ stat, value: 0 });
    }
    return { set: a.set, main: { ...a.main }, subs };
}
export function parseArtifactBackup(text: string): ArtifactInput[] {
    if (text.length > 4000000)
        throw new ArtifactValidationError('备份过大，最多导入 2000 件圣遗物。');
    let data;
    try {
        data = JSON.parse(text);
    }
    catch {
        throw new ArtifactValidationError('备份不是有效的 JSON 文件。');
    }
    if (data?.format !== 'teyvat-my-artifacts' || data?.version !== 1 || !Array.isArray(data.items) || data.items.length > ARTIFACT_LIMIT)
        throw new ArtifactValidationError('不支持此备份格式，或圣遗物超过 2000 件。');
    const items = data.items.map(validateArtifact) as ArtifactInput[];
    if (new Set(items.map(x => x.id)).size !== items.length)
        throw new ArtifactValidationError('备份含重复编号，请检查文件。');
    return items;
}

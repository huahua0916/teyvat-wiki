import data from "./data.json" with { type: "json" };

import {
  auraOptions,
  isMeltAura,
  isFreezeAura,
  isSuperconductAura,
  hasReaction,
  reactionForAura,
  reactionNames,
  superconductDamage,
} from "./reactions.ts";
import type { Aura, Reaction } from "./reactions.ts";
import type { Resonance } from "./equipment-party.ts";

import {
  sets,
  equipmentEffects,
  gearValue,
  gearValidation,
  canSelfHeal,
} from "./gear.ts";
import type { GearState } from "./gear.ts";
export { sets } from "./gear.ts";
export const weapons = data.weapons;
export const ascensionRanges = [
  [1, 20],
  [20, 40],
  [40, 50],
  [50, 60],
  [60, 70],
  [70, 80],
  [80, 90],
] as const;
import { statLabels, slots, mainStats, subStats } from "../domain/artifact-stats.ts";
import type { Stat, Affix, SetId } from "../domain/artifact-stats.ts";
export { statLabels, slots, mainStats, subStats };
export type { Stat, Affix, SetId };
export interface Artifact {
  rarity?: number;
  level?: number;
  source?: { id:string; version:number; owner:string; snapshot:string };
  set: SetId;
  main: Affix;
  subs: Affix[];
}
export interface CastState {
  gear?: GearState;
  a4: boolean;
  noblesse: boolean;
}
export interface Build {
  /** Older calculator snapshots without a key belong to Ganyu. */
  avatarKey?: string;
  /** Directly selected in-game levels include any constellation increases. */
  talentMode?: "effective";
  equipmentParty?: { same: number; other: number; chain: number; energy: number; moon: number; resonance?: Resonance };
  partyProcs?: Record<string, number>;
  heartGrace?: boolean;
  name: string;
  level: number;
  ascension: number;
  constellation: number;
  talents: { normal: number; skill: number; burst: number };
  weaponConditions?: Record<string, number>;
  sharedBuffs?: Record<string, number>;
  equipmentBuffs?: Record<string, number>;
  weaponTriggers?: { enabled: boolean; primary?: string; values: Record<string, number> };
  panelConditions?: Record<string, number>;
  weaponId: number;
  weaponLevel: number;
  weaponAscension: number;
  refinement: number;
  artifacts: Artifact[];
  conditions: {
    gear?: GearState;
    a1: boolean;
    c1: boolean;
    arrowHits: boolean;
    weakspot: boolean;
    bloomWeakspot?: boolean;
    c4: number;
    amosStacks: number;
    aqua: boolean;
    shimenawa: boolean;
    current: CastState;
    skill: CastState;
    burst: CastState;
  };
}
export const meltHitOptions = [
  { id: "charge1", name: "一段蓄力" },
  { id: "arrow", name: "霜华矢 · 箭矢" },
  { id: "bloom", name: "霜华绽发" },
  { id: "skillCast", name: "山泽麟迹 · 施放" },
  { id: "skillBloom", name: "冰莲 · 绽放" },
  { id: "burst", name: "降众天华 · 单枚冰棱" },
] as const;
export type MeltHitId = (typeof meltHitOptions)[number]["id"];
export const defaultMeltHits = (): MeltHitId[] => ["charge1", "arrow", "bloom"];
export interface Enemy {
  level: number;
  cryoRes: number;
  physicalRes: number;
  aura: Aura;
  reactionHits?: MeltHitId[];
  burstReactionHits?: number;
  freezeImmune?: boolean;
  superconductActive?: boolean;
  bloomAuraSpent?: boolean;
  // Optional fields preserve saved libraries created before reactions were supported.
  meltHits?: MeltHitId[];
  burstMeltHits?: number;
  cryoImmune: boolean;
  burstHits: number;
}
export interface DamageRow {
  id: string;
  name: string;
  group: string;
  element: "cryo" | "physical";
  ratio: number;
  flatDamage: number;
  scaling: "攻击力" | "生命值" | "治疗量";
  atk: number;
  bonus: number;
  cr: number;
  cd: number;
  defense: number;
  resistance: number;
  nonCrit: number;
  crit: number;
  expected: number;
  directExpected: number;
  reaction: Reaction;
  reactionLabel: string;
  reactionDamage: number;
  reactionResistance: number;
  reactionMultiplier: number;
  em: number;
  note: string;
  // Only the interactive report requests these per-hit inputs. Saved builds,
  // rankings and the other calculators keep their original result shape.
  trace?: {
    build: Build;
    enemy: Enemy;
    actor: ReturnType<typeof characterBase>;
    bow: (typeof weapons)[number]["states"][number];
    weaponStat?: Stat;
    stats: Record<Stat, number>;
    atHit: CastState;
    atkRate: number;
    iceBonus: number;
    flat: number;
    uncapped: number;
    forced: boolean;
    cryoShred: number;
    armorBreak: number;
    reactShred: number;
    reactExtra: number;
    substats?: DamageTrial["substats"];
    weaponParty?: DamageTrial["weaponParty"];
  };
}
export const defaultEnemy = (): Enemy => ({
  level: 90,
  cryoRes: 10,
  physicalRes: 10,
  aura: "none",
  meltHits: defaultMeltHits(),
  burstMeltHits: 1,
  reactionHits: defaultMeltHits(),
  burstReactionHits: 1,
  freezeImmune: false,
  superconductActive: false,
  cryoImmune: false,
  burstHits: 1,
});
export function emptyArtifacts(): Artifact[] {
  return mainStats.map((stats, i) => ({
    set: "none",
    main: { stat: stats[0]!, value: 0 },
    subs: Array.from({ length: 4 }, (_, j) => ({
      stat: subStats.filter((s) => s !== stats[0])[j]!,
      value: 0,
    })),
  }));
}
export function defaultBuild(name = ""): Build {
  return {
    name,
    level: 90,
    ascension: 6,
    constellation: 0,
    talents: { normal: 10, skill: 10, burst: 10 },
    weaponId: 15502,
    weaponLevel: 90,
    weaponAscension: 6,
    refinement: 1,
    artifacts: emptyArtifacts(),
    conditions: {
      a1: false,
      c1: false,
      arrowHits: true,
      weakspot: false,
      c4: 0,
      amosStacks: 0,
      aqua: true,
      shimenawa: false,
      current: { a4: false, noblesse: false },
      skill: { a4: false, noblesse: false },
      burst: { a4: false, noblesse: false },
    },
  };
}
export function demoArtifacts(): Artifact[] {
  const mains: Affix[] = [
    { stat: "hp", value: 4780 },
    { stat: "atk", value: 311 },
    { stat: "atkPct", value: 46.6 },
    { stat: "cryo", value: 46.6 },
    { stat: "cr", value: 31.1 },
  ];
  return mains.map((main, i) => ({
    set: i === 3 ? "none" : "wanderer",
    main,
    subs:
      i === 4
        ? [
            { stat: "cd", value: 21 },
            { stat: "atkPct", value: 9.9 },
            { stat: "er", value: 5.2 },
            { stat: "em", value: 40 },
          ]
        : [
            { stat: "cr", value: 7 },
            { stat: "cd", value: 14 },
            { stat: i === 2 ? "atk" : "atkPct", value: i === 2 ? 33 : 9.9 },
            { stat: "er", value: 5.2 },
          ],
  }));
}
export const talentTableMax = {
  normal: data.talents.combat1.param1.length,
  skill: data.talents.combat2.param1.length,
  burst: data.talents.combat3.param1.length,
};
export const characterBase = (b: Pick<Build, "level" | "ascension">) =>
  data.character.states.find(s => s.level === b.level && s.ascension === b.ascension)!;
export const talentCap = (ascension: number) =>
  [1, 1, 2, 4, 6, 8, 10][ascension] ?? 1;
const finite = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n);
const inRange = (n: unknown, min: number, max: number, integer = false) =>
  finite(n) && n >= min && n <= max && (!integer || Number.isInteger(n));
interface LoadoutRules {
  avatarKey: string;
  damage: boolean;
  weaponById: ReadonlyMap<number, { maxAscension: number; maxRefinement: number }>;
}
export function validateBuild(b: Build, rules?: LoadoutRules): string[] {
  const errors: string[] = [];
  if ((b.avatarKey ?? "ganyu") !== (rules?.avatarKey ?? "ganyu"))
    errors.push("这套配装不属于当前角色。");
  const selectedWeapon = rules ? rules.weaponById.get(b.weaponId) : weapons.find((w) => w.id === b.weaponId);
  const weaponRange = ascensionRanges[b.weaponAscension] ?? [1, 90];
  if (
    !inRange(b.ascension, 0, 6, true) ||
    !characterBase(b)
  )
    errors.push("角色等级与突破阶段不匹配。");
  if (
    !inRange(b.weaponAscension, 0, selectedWeapon?.maxAscension ?? 6, true) ||
    !inRange(b.weaponLevel, weaponRange[0]!, weaponRange[1]!, true)
  )
    errors.push("武器等级与突破阶段不匹配。");
  if (!selectedWeapon && !(rules?.damage === false && b.weaponId === 0))
    errors.push(rules ? "该角色无法装备这把武器。" : "该武器尚未接入计算规则。");
  if (
    !inRange(b.refinement, 1, selectedWeapon?.maxRefinement ?? 5, true) ||
    !inRange(b.constellation, 0, 6, true)
  )
    errors.push("精炼或命座超出范围。");
  if (
    (Object.keys(talentTableMax) as (keyof Build["talents"])[]).some(
      key => !inRange(b.talents[key], 1, b.talentMode === "effective" ? talentTableMax[key] : talentCap(b.ascension), true)
    )
  )
    errors.push(b.talentMode === "effective" ? "请选择有效的天赋等级。" : "基础天赋等级超出当前突破阶段上限。");
  if (b.artifacts.length !== 5) errors.push("需要五个圣遗物部位。");
  b.artifacts.forEach((a, i) => {
    if (
      !sets.some((s) => s.id === a.set && s.slots.includes(i)) ||
      !mainStats[i]?.includes(a.main.stat)
    )
      errors.push(`${slots[i]}的套装或主词条不受支持。`);
    if (a.subs.length !== 4 || a.subs.some((s) => !subStats.includes(s.stat)))
      errors.push(`${slots[i]}需要四个有效副词条栏位。`);
    const filled = a.subs.filter((s) => s.value > 0).map((s) => s.stat);
    if (new Set(filled).size !== filled.length || filled.includes(a.main.stat))
      errors.push(`${slots[i]}的有效词条不能重复。`);
    if ([a.main, ...a.subs].some((s) => !inRange(s.value, 0, 100000)))
      errors.push(`${slots[i]}词条数值须为 0–100000 内的数字。`);
  });
  if (
    !inRange(b.conditions.amosStacks, 0, 5, true) ||
    !inRange(b.conditions.c4, 0, 5, true)
  )
    errors.push("效果层数超出范围。");
  if (
    !gearValidation(b.conditions.gear) ||
    [b.conditions.current, b.conditions.skill, b.conditions.burst].some(
      (c) => !gearValidation(c?.gear),
    )
  )
    errors.push("装备效果条件无效或层数超出范围。");
  return [...new Set(errors)];
}
export function validateEnemy(e: Enemy): string[] {
  const errors = [];
  if (!inRange(e.level, 1, 200, true))
    errors.push("敌人等级须为 1–200 的整数。");
  if (!inRange(e.cryoRes, -100, 1000) || !inRange(e.physicalRes, -100, 1000))
    errors.push("敌人抗性须为 -100%–1000%。");
  if (!inRange(e.burstHits, 1, 50, true))
    errors.push("冰棱命中数须为 1–50 的整数。");
  if (!auraOptions.some((option) => option.id === e.aura))
    errors.push("敌人状态无效。");
  if (
    e.meltHits !== undefined &&
    (!Array.isArray(e.meltHits) ||
      e.meltHits.some(
        (id) => !meltHitOptions.some((option) => option.id === id),
      ) ||
      new Set(e.meltHits).size !== e.meltHits.length)
  )
    errors.push("融化伤害段选择无效。");
  if (
    e.burstMeltHits !== undefined &&
    (!inRange(e.burstMeltHits, 0, 50, true) ||
      (isMeltAura(e.aura) &&
        Array.isArray(e.meltHits) &&
        e.meltHits.includes("burst") &&
        e.burstMeltHits > e.burstHits))
  )
    errors.push("融化冰棱数须为 0 至实际命中数之间的整数。");
  if (
    e.reactionHits !== undefined &&
    (!Array.isArray(e.reactionHits) ||
      e.reactionHits.some(
        (id) => !meltHitOptions.some((option) => option.id === id),
      ) ||
      new Set(e.reactionHits).size !== e.reactionHits.length)
  )
    errors.push("反应伤害段选择无效。");
  if (
    e.burstReactionHits !== undefined &&
    (!inRange(e.burstReactionHits, 0, 50, true) ||
      (hasReaction(e.aura) &&
        !isMeltAura(e.aura) &&
        Array.isArray(e.reactionHits) &&
        e.reactionHits.includes("burst") &&
        e.burstReactionHits > e.burstHits))
  )
    errors.push("反应冰棱数须为 0 至实际命中数之间的整数。");
  for (const key of ["freezeImmune", "superconductActive"] as const)
    if (e[key] !== undefined && typeof e[key] !== "boolean")
      errors.push("目标反应条件无效。");
  if (e.aura === "frozen" && e.freezeImmune)
    errors.push(
      "冻结免疫目标不能设置为已冻结，请选择水附着来计算冻结失败的情况。",
    );
  return errors;
}
export function selectedReactionHits(e: Enemy) {
  return (
    (isMeltAura(e.aura) ? e.meltHits : e.reactionHits) ?? defaultMeltHits()
  );
}
export function selectedBurstReactionHits(e: Enemy) {
  return (isMeltAura(e.aura) ? e.burstMeltHits : e.burstReactionHits) ?? 1;
}
// KQM amplifying formula: equipment reaction bonuses add to the EM term.
export function meltMultiplier(em: number, bonus = 0) {
  return 1.5 * (1 + (2.78 * em) / (1400 + em) + bonus);
}
export function resistanceMultiplier(res: number) {
  return res < 0 ? 1 - res / 2 : res < 0.75 ? 1 - res : 1 / (4 * res + 1);
}
export function defenseMultiplier(level: number, enemyLevel: number) {
  return (level + 100) / (level + enemyLevel + 200);
}
export function setCounts(b: Build) {
  const counts: Record<string, number> = {};
  for (const a of b.artifacts) counts[a.set] = (counts[a.set] ?? 0) + 1;
  return counts;
}

// Trial values never belong to a saved build or a UID artifact.
export interface DamageTrial {
  trace?: boolean;
  substats?: Partial<Record<Stat, number>>;
  weaponParty?: Pick<NonNullable<Build["equipmentParty"]>, "same" | "other" | "chain" | "energy" | "moon">;
}

export function calculate(b: Build, e: Enemy, equipmentCrit?: { cr: number; cd: number }, trial?: DamageTrial) {
  const errors = [...validateBuild(b), ...validateEnemy(e)];
  if (errors.length)
    return {
      errors,
      rows: [] as DamageRow[],
      totals: [] as {
        id: string;
        name: string;
        nonCrit: number;
        crit: number;
        expected: number;
        directExpected: number;
        reactionDamage: number;
        reactionLabel: string;
      }[],
      panel: null,
      sets: [] as typeof sets,
    };
  const character = characterBase(b);
  const weapon = weapons.find((w) => w.id === b.weaponId)!;
  const weaponStats = weapon.states.find(
    (s) => s.level === b.weaponLevel && s.ascension === b.weaponAscension,
  )!;
  const stats = Object.fromEntries(
    Object.keys(statLabels).map((s) => [s, 0]),
  ) as Record<Stat, number>;
  for (const a of b.artifacts)
    for (const s of [a.main, ...a.subs]) stats[s.stat] += s.value;
  if (trial?.substats) {
    for (const key of subStats) stats[key] += trial.substats[key] ?? 0;
  }
  // Inputs use displayed percentages; the engine uses decimal multipliers.
  for (const s of [
    "hpPct",
    "atkPct",
    "defPct",
    "er",
    "cr",
    "cd",
    "cryo",
    "physical",
    "healing",
    "pyro",
    "hydro",
    "electro",
    "anemo",
    "geo",
    "dendro",
  ] as Stat[])
    stats[s] /= 100;
  const weaponStatMap: Record<string, Stat> = {
    FIGHT_PROP_ATTACK_PERCENT: "atkPct",
    FIGHT_PROP_CRITICAL_HURT: "cd",
    FIGHT_PROP_CRITICAL: "cr",
    FIGHT_PROP_ELEMENT_MASTERY: "em",
    FIGHT_PROP_CHARGE_EFFICIENCY: "er",
    FIGHT_PROP_HP_PERCENT: "hpPct",
    FIGHT_PROP_DEFENSE_PERCENT: "defPct",
    FIGHT_PROP_PHYSICAL_ADD_HURT: "physical",
  };
  const weaponStat = weaponStatMap[weapon.stat];
  if (weaponStat) stats[weaponStat] += weaponStats.specialized;
  // The ranking simulation exchanges only equipment crit, before passives and character bonuses.
  if (equipmentCrit) {
    stats.cr = equipmentCrit.cr / 100;
    stats.cd = equipmentCrit.cd / 100;
  }
  const counts = setCounts(b),
    has = (id: string, n: number) => (counts[id] ?? 0) >= n;
  const r = b.refinement;
  if (b.weaponId === 15508) stats.hpPct += 0.12 + 0.04 * r;
  if (has("wanderer", 2)) stats.em += 80;
  if (has("blizzard", 2)) stats.cryo += 0.15;
  for (const id of ["shimenawa", "gladiator"])
    if (has(id, 2)) stats.atkPct += 0.18;
  if (has("emblem", 2)) stats.er += 0.2;
  const baseAtk = character.attack + weaponStats.attack;
  const effectCache = new Map<CastState, ReturnType<typeof equipmentEffects>>();
  const effectsAt = (context: CastState) => {
    if (!effectCache.has(context))
      effectCache.set(context, equipmentEffects(b, e, context, trial?.weaponParty));
    return effectCache.get(context)!;
  };
  const statCache = new Map<CastState, Record<Stat, number>>();
  const statsAt = (context: CastState) => {
    if (statCache.has(context)) return statCache.get(context)!;
    const total = { ...stats };
    for (const [key, value] of Object.entries(effectsAt(context).stats))
      total[key as Stat] += value;
    statCache.set(context, total);
    return total;
  };
  const attackAt = (context: CastState) => {
    const s = statsAt(context);
    return (
      baseAtk *
        (1 + s.atkPct + (has("noblesse", 4) && context.noblesse ? 0.2 : 0)) +
      s.atk
    );
  };
  const hpAt = (context: CastState) => {
    const s = statsAt(context);
    return character.hp * (1 + s.hpPct) + s.hp;
  };
  const cryoAt = (context: CastState) =>
    statsAt(context).cryo + (b.ascension >= 4 && context.a4 ? 0.2 : 0);
  const panelStats = statsAt(b.conditions.current);
  const cr = 0.05 + panelStats.cr,
    cd = character.specialized + panelStats.cd,
    er = 1 + panelStats.er;
  const c = b.conditions;
  const defense = defenseMultiplier(b.level, e.level);
  const normal = data.talents.combat1 as Record<string, number[]>;
  const skill = data.talents.combat2 as Record<string, number[]>;
  const burst = data.talents.combat3 as Record<string, number[]>;
  const skillLevel = b.talents.skill + (b.talentMode !== "effective" && b.constellation >= 5 ? 3 : 0);
  const burstLevel = b.talents.burst + (b.talentMode !== "effective" && b.constellation >= 3 ? 3 : 0);
  const rows: DamageRow[] = [];
  const add = (
    id: string,
    name: string,
    group: string,
    element: "cryo" | "physical",
    ratio: number,
    context: CastState,
    note = "",
    extra?: {
      scaling?: "生命值" | "治疗量";
      forceCrit?: boolean;
      clam?: boolean;
    },
  ) => {
    const rowStats = statsAt(context),
      effects = effectsAt(c.current);
    const cr = 0.05 + rowStats.cr,
      cd = character.specialized + rowStats.cd,
      er = 1 + rowStats.er;
    const em = statsAt(c.current).em;
    const isEquipment = group === "装备附加伤害";
    const isCharged = group === "重击",
      isNormal = group === "普通攻击",
      isPlunge = group === "下落攻击";
    const frost = id === "arrow" || id === "bloom";
    let bonus = element === "cryo" ? cryoAt(context) : rowStats.physical;
    bonus += effects.all + (element === "cryo" ? effects.elemental : 0);
    if (isNormal) bonus += effects.normal;
    if (isCharged) bonus += effects.charged;
    if (isPlunge) bonus += effects.plunge;
    if (group === "元素战技") bonus += effects.skill;
    if (group === "元素爆发") bonus += effects.burst;
    if (b.weaponId === 15304 && (isNormal || isCharged)) {
      const distance = gearValue(
        b,
        id === "bloom" ? "slingshotBloom" : "slingshot",
        context,
      );
      bonus +=
        distance === 0 ? -0.1 : distance === 2 ? 0.36 + 0.06 * (r - 1) : 0;
    }
    if (b.weaponId === 15302 && isCharged && (id === "bloom" ? c.bloomWeakspot : c.weakspot))
      bonus += 0.24 + 0.06 * (r - 1);
    bonus += b.constellation >= 4 ? c.c4 * 0.05 : 0;
    if (b.weaponId === 15508 && c.aqua) bonus += 0.15 + 0.05 * r;
    if (b.weaponId === 15512 && isCharged) bonus += 0.12 + 0.04 * r;
    if (b.weaponId === 15502 && (isCharged || isNormal))
      bonus +=
        0.09 +
        0.03 * r +
        Math.min(5, c.amosStacks + (id === "bloom" ? 3 : 0)) *
          (0.06 + 0.02 * r);
    if (has("wanderer", 4) && isCharged) bonus += 0.35;
    if (
      has("shimenawa", 4) &&
      c.shimenawa &&
      (isNormal || isCharged || isPlunge)
    )
      bonus += 0.5;
    if (group === "元素爆发") {
      if (has("noblesse", 2)) bonus += 0.2;
      if (has("emblem", 4)) bonus += Math.min(0.75, er * 0.25);
    }
    const eligible =
      element === "cryo" &&
      selectedReactionHits(e).includes(id as MeltHitId) &&
      (id !== "burst" || selectedBurstReactionHits(e) > 0);
    // Only the explicitly modeled arrow -> bloom sequence advances a target state.
    const arrowFrozeTarget =
      e.aura === "hydro" &&
      !e.freezeImmune &&
      c.arrowHits &&
      selectedReactionHits(e).includes("arrow");
    const frozenBeforeHit =
      e.aura === "frozen" || (id === "bloom" && arrowFrozeTarget);
    const cryoOnTarget =
      e.aura === "cryo" ||
      (id === "bloom" &&
        c.arrowHits &&
        ["none", "dendro", "quicken", "dendro_core"].includes(e.aura));
    const hitAura = id === "bloom" && e.bloomAuraSpent ? "none" : e.aura;
    const reaction =
      eligible && !(id === "bloom" && arrowFrozeTarget)
        ? reactionForAura(hitAura, e.freezeImmune)
        : "none";
    const melts = reaction === "melt";
    const superconducts =
      reaction === "superconduct" || reaction === "superconduct_freeze";
    const reactionMultiplier = melts ? meltMultiplier(em, effects.melt) : 1;
    const blizzardCR = has("blizzard", 4)
      ? frozenBeforeHit
        ? 0.4
        : cryoOnTarget
          ? 0.2
          : 0
      : 0;
    const pyroOnTarget = ["pyro", "burning"].includes(hitAura);
    const electroOnTarget = [
      "electro",
      "electro_charged",
      "quicken_electro",
    ].includes(hitAura);
    const hydroOnTarget =
      ["hydro", "electro_charged"].includes(e.aura) && !frozenBeforeHit;
    if (b.weaponId === 15301 && (pyroOnTarget || hydroOnTarget))
      bonus += 0.12 + 0.03 * (r - 1);
    if (has("14003", 4) && pyroOnTarget) bonus += 0.35;
    if (has("14002", 4) && electroOnTarget) bonus += 0.35;
    const guaranteed =
      extra?.forceCrit || (isCharged && (id === "bloom" ? c.bloomWeakspot : c.weakspot));
    const uncapped = cr +
      blizzardCR +
      (b.equipmentParty?.resonance?.cryo && (frozenBeforeHit || cryoOnTarget) ? 0.15 : 0) +
      effects.targetCR +
      (element === "cryo" ? effects.cryoCR : 0) +
      (id === "bloom" && has("15046", 4) && !e.superconductActive && c.arrowHits &&
       selectedReactionHits(e).includes("arrow") &&
       ["superconduct","superconduct_freeze"].includes(reactionForAura(e.aura,e.freezeImmune)) ? 0.16 : 0) +
      (frost && b.ascension >= 1 && c.a1 ? 0.2 : 0) +
      (isCharged ? effects.chargedCR : 0) +
      (group === "元素爆发" ? (b.weaponId === 15513 && b.heartGrace && canSelfHeal(b) ? 0.28 * (1 + 0.25 * (r - 1)) : effects.burstCR) : 0);
    const rate = Math.min(1, Math.max(0, uncapped));
    const effectiveCR = guaranteed ? 1 : rate;
    const shred =
      element === "cryo" &&
      b.constellation >= 1 &&
      (c.c1 || (id === "bloom" && c.arrowHits))
        ? 0.15
        : 0;
    const resistance =
      element === "cryo" && e.cryoImmune
        ? 0
        : resistanceMultiplier(
            (element === "cryo" ? e.cryoRes : e.physicalRes) / 100 -
              shred -
              (element === "physical" && e.superconductActive ? 0.4 : 0),
          );
    const atk =
      extra?.scaling === "生命值"
        ? hpAt(context)
        : extra?.clam
          ? gearValue(b, "clamHeal", context)
          : attackAt(context);
    let flatDamage = isEquipment
      ? 0
      : effects.flat + (isNormal ? effects.normalAtkFlat * atk : 0);
    if (b.weaponId === 15511 && isCharged) {
      const hunt = gearValue(b, "hunter", context);
      if (hunt === 2 || (hunt === 1 && id === "bloom" && c.arrowHits))
        flatDamage += em * (1.6 + 0.4 * (r - 1));
    }
    const rowDefense = extra?.clam ? 1 : defense;
    if (extra?.clam) bonus = 0;
    const directNonCrit =
      (atk * ratio + flatDamage) * (1 + bonus) * rowDefense * resistance;
    // Superconduct's separate hit resolves after the triggering hit and its C1 debuff.
    const reactionShred = b.constellation >= 1 && (c.c1 || frost) ? 0.15 : 0;
    const reactionResistance = e.cryoImmune
      ? 0
      : resistanceMultiplier(e.cryoRes / 100 - reactionShred);
    const reactionDamage = superconducts
      ? superconductDamage(
          b.level,
          em,
          reactionResistance,
          effects.superconduct,
        )
      : 0;
    const amplifiedNonCrit = directNonCrit * reactionMultiplier;
    const nonCrit = amplifiedNonCrit + reactionDamage;
    rows.push({
      ...(trial?.trace && {
        trace: {
          build: b, enemy: e, actor: character, bow: weaponStats, weaponStat, stats: rowStats,
          atHit: context, atkRate: rowStats.atkPct + (has("noblesse", 4) && context.noblesse ? 0.2 : 0),
          iceBonus: effects.melt, flat: isEquipment ? 0 : effects.flat, uncapped, forced: !!guaranteed,
          cryoShred: shred, armorBreak: element === "physical" && e.superconductActive ? 0.4 : 0,
          reactShred: reactionShred, reactExtra: effects.superconduct,
          substats: trial.substats, weaponParty: trial.weaponParty,
        },
      }),
      id,
      name,
      group,
      element,
      ratio,
      flatDamage,
      scaling: extra?.scaling ?? "攻击力",
      atk,
      bonus,
      cr: extra?.clam ? 0 : effectiveCR,
      cd: extra?.clam ? 0 : cd,
      defense: rowDefense,
      resistance,
      reaction,
      reactionLabel:
        frozenBeforeHit && reaction === "none"
          ? "冻结目标"
          : reactionNames[reaction],
      reactionDamage,
      reactionResistance,
      reactionMultiplier,
      em,
      directExpected:
        directNonCrit * (1 + (extra?.clam ? 0 : effectiveCR * cd)),
      nonCrit,
      crit: amplifiedNonCrit * (1 + (extra?.clam ? 0 : cd)) + reactionDamage,
      expected:
        amplifiedNonCrit * (1 + (extra?.clam ? 0 : effectiveCR * cd)) +
        reactionDamage,
      note:
        note +
        (melts ? "；预设本段命中火附着并触发融化，无队友增益" : "") +
        (superconducts
          ? "；合计含一次超导冰伤；超导不暴击、不经过防御乘区，不自动计入多目标重叠伤害"
          : "") +
        (isFreezeAura(e.aura) && eligible
          ? e.freezeImmune
            ? "；目标免疫冻结，不计冻结状态暴击率"
            : "；冻结本身无额外伤害，冰套按本段命中前状态判定"
          : "") +
        (guaranteed ? "；本段按必定暴击计算" : ""),
    });
  };
  for (let i = 1; i <= 6; i++)
    add(
      `normal${i}`,
      `第 ${i} 段`,
      "普通攻击",
      "physical",
      normal[`param${i}`]![b.talents.normal - 1]!,
      c.current,
    );
  add(
    "aimed",
    "瞄准射击 · 未蓄力",
    "重击",
    "physical",
    normal.param7![b.talents.normal - 1]!,
    c.current,
  );
  add(
    "charge1",
    "一段蓄力",
    "重击",
    "cryo",
    normal.param8![b.talents.normal - 1]!,
    c.current,
  );
  add(
    "arrow",
    "霜华矢 · 箭矢",
    "重击",
    "cryo",
    normal.param9![b.talents.normal - 1]!,
    c.current,
    c.arrowHits
      ? "箭矢命中目标"
      : "箭矢未命中；此行仅展示命中时数值，不计入二段蓄力合计",
  );
  add(
    "bloom",
    "霜华绽发",
    "重击",
    "cryo",
    normal.param10![b.talents.normal - 1]!,
    c.current,
    b.constellation >= 1 && c.arrowHits && !c.c1
      ? "本次箭矢先触发一命减抗"
      : "",
  );
  for (const [id, name, p] of [
    ["plunge", "下落期间", 11],
    ["lowPlunge", "低空坠地", 12],
    ["highPlunge", "高空坠地", 13],
  ] as const)
    add(
      id,
      name,
      "下落攻击",
      "physical",
      normal[`param${p}`]![b.talents.normal - 1]!,
      c.current,
      "各类伤害独立展示，不默认叠加",
    );
  add(
    "skillCast",
    "山泽麟迹 · 施放",
    "元素战技",
    "cryo",
    skill.param2![skillLevel - 1]!,
    c.skill,
    "使用战技施放时的自身属性",
  );
  add(
    "skillBloom",
    "冰莲 · 绽放",
    "元素战技",
    "cryo",
    skill.param2![skillLevel - 1]!,
    c.skill,
    "记录施放时属性；敌人条件按当前选项",
  );
  add(
    "burst",
    "降众天华 · 单枚冰棱",
    "元素爆发",
    "cryo",
    burst.param1![burstLevel - 1]!,
    c.burst,
    "记录爆发施放时属性；当前四命层数与敌人条件固定",
  );
  const proc = (
    id: string,
    name: string,
    ratio: number,
    note: string,
    extra?: {
      scaling?: "生命值" | "治疗量";
      forceCrit?: boolean;
      clam?: boolean;
    },
  ) => add(id, name, "装备附加伤害", "physical", ratio, c.current, note, extra);
  const scale = 1 + (r - 1) * 0.25;
  if (b.weaponId === 15501)
    proc(
      "weapon-harp",
      "天空之翼 · 回响",
      1.25,
      "一次成功触发的物理追击；不乘触发概率，不自动加入普攻或重击合计",
    );
  if (b.weaponId === 15409)
    proc(
      "weapon-hunt",
      "苍翠猎弓 · 风之眼单跳",
      0.4 * scale,
      "一次风之眼物理伤害，不自动乘持续跳数",
    );
  if (b.weaponId === 15305 && (c.bloomWeakspot === undefined || c.weakspot || c.bloomWeakspot))
    proc(
      "weapon-messenger",
      "信使 · 要害追击",
      1 * scale,
      "假设有效要害命中且被动不在冷却；此追击必定暴击",
      { forceCrit: true },
    );
  if (b.weaponId === 15417)
    proc(
      "weapon-squire",
      "王下近侍 · 教诲结束追击",
      1 + 0.2 * (r - 1),
      "森林教诲结束时的一次独立物理伤害",
    );
  if (b.weaponId === 15418)
    proc(
      "weapon-line",
      "竭泽 · 沿洄追击",
      0.8 * scale,
      "沿洄的一次独立物理伤害，不自动乘三次",
    );
  if (b.weaponId === 15424)
    proc(
      "weapon-sun",
      "烈阳之嗣 · 阳炎矢",
      0.6 * scale,
      "一次独立物理伤害，不受重击增伤影响",
    );
  if (b.weaponId === 15432)
    proc(
      "weapon-sequence",
      "冷寂迸音 · 范围追击",
      0.4 * scale,
      "按当前生命上限计算的一次独立物理伤害",
      { scaling: "生命值" },
    );
  if (has("15022", 4) && canSelfHeal(b))
    proc(
      "set-clam",
      "海染砗磲 · 泡沫爆炸",
      0.9,
      "输入记录治疗量 × 90%，只经过物理抗性，不暴击、不经过防御或普通伤害加成",
      { scaling: "治疗量", clam: true },
    );
  const sum = (id: string, name: string, ids: string[], multiplier = 1) => {
    const selected = rows.filter((row) => ids.includes(row.id));
    return {
      id,
      name,
      reactionLabel:
        [
          ...new Set(
            selected
              .filter((row) => row.reaction !== "none")
              .map((row) => reactionNames[row.reaction]),
          ),
        ].join("＋") || "直伤",
      ...Object.fromEntries(
        ["nonCrit", "crit", "expected", "directExpected", "reactionDamage"].map(
          (key) => [
            key,
            selected.reduce((total, row) => total + row[key as "expected"], 0) *
              multiplier,
          ],
        ),
      ),
    } as {
      id: string;
      name: string;
      nonCrit: number;
      crit: number;
      expected: number;
      directExpected: number;
      reactionDamage: number;
      reactionLabel: string;
    };
  };
  const burstRow = rows.find((row) => row.id === "burst")!;
  const reactedShards =
    burstRow.reaction !== "none" ? selectedBurstReactionHits(e) : 0;
  const burstTotal = sum(
    "burst",
    `冰棱 × ${e.burstHits} · 固定条件`,
    ["burst"],
    e.burstHits,
  );
  if (reactedShards > 0) {
    burstTotal.name = `冰棱 × ${e.burstHits} · ${reactedShards} 枚${reactionNames[burstRow.reaction]}`;
    for (const key of ["nonCrit", "crit", "expected"] as const) {
      const direct =
        (burstRow[key] - burstRow.reactionDamage) / burstRow.reactionMultiplier;
      burstTotal[key] =
        burstRow[key] * reactedShards + direct * (e.burstHits - reactedShards);
    }
    burstTotal.reactionDamage = burstRow.reactionDamage * reactedShards;
  }

  return {
    errors,
    rows,
    totals: [
      sum(
        "charged",
        "二段蓄力 · 命中合计",
        c.arrowHits ? ["arrow", "bloom"] : ["bloom"],
      ),
      sum(
        "normal",
        "普攻六段 · 全部命中",
        rows.filter((row) => row.group === "普通攻击").map((row) => row.id),
      ),
      sum("skill", "单次战技 · 两次命中", ["skillCast", "skillBloom"]),
      burstTotal,
    ],
    panel: {
      baseAtk,
      atk: attackAt(c.current),
      hp: hpAt(c.current),
      def: character.defense * (1 + panelStats.defPct) + panelStats.def,
      cr,
      cd,
      em: panelStats.em,
      er,
      cryo: cryoAt(c.current),
      physical: panelStats.physical,
      skillLevel,
      burstLevel,
      lotusHp: hpAt(c.current) * skill.param1![skillLevel - 1]!,
    },
    sets: sets.filter((s) => s.id !== "none" && has(s.id, s.one ? 1 : 2)),
  };
}

export function isStoredBuild(value: unknown, rules?: LoadoutRules): value is Build {
  try {
    const b = value as Build;
    if (
      typeof b.name !== "string" ||
      b.name.length > 40 ||
      validateBuild(b, rules).length
    )
      return false;
    for (const key of [
      "a1",
      "c1",
      "arrowHits",
      "weakspot",
      "aqua",
      "shimenawa",
    ] as const)
      if (typeof b.conditions[key] !== "boolean") return false;
    for (const key of ["current", "skill", "burst"] as const)
      for (const flag of ["a4", "noblesse"] as const)
        if (typeof b.conditions[key][flag] !== "boolean") return false;
    return true;
  } catch {
    return false;
  }
}

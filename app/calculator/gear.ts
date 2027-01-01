import { bowPartyEffects, bowTeamRules } from "./damage/config/weapons/bow-party.ts";
import data from "./data.json" with { type: "json" };
import type { Build, Enemy, Stat, CastState, DamageTrial } from "./engine.ts";

import { ganyuBows, weaponRules, bowEffects, bowPartyPassives } from './damage/config/weapons/ganyu.ts';
import { setRules, ganyuSets } from './damage/config/artifacts/ganyu.ts';
export { weaponRules, setRules };
export type { GearControl } from './damage/config/gear.ts';
export type GearState = Record<string, number>;
export const sets = [
  {
    id: "none",
    catalogId: 0,
    name: "散件 / 不计套装",
    rarity: 0,
    one: "",
    two: "仅计算输入词条",
    four: "",
    slots: [0, 1, 2, 3, 4],
  },
  ...data.sets,
];
export const gearControls = [
  ...Object.values(weaponRules),
  ...Object.values(setRules),
].flatMap((r) => r.controls);
export const gearDefaults = Object.fromEntries(
  gearControls.map((c) => [c.key, c.default ?? 0]),
);
export function gearValue(b: Build, key: string, context?: CastState) {
  return (
    context?.gear?.[key] ?? b.conditions.gear?.[key] ?? gearDefaults[key] ?? 0
  );
}
export function gearValidation(state: unknown): boolean {
  if (state === undefined) return true;
  if (!state || typeof state !== "object" || Array.isArray(state)) return false;
  return Object.entries(state).every(([key, value]) => {
    const control = gearControls.find((c) => c.key === key);
    return (
      control &&
      typeof value === "number" &&
      Number.isFinite(value) &&
      value >= 0 &&
      value <= control.max &&
      (control.max > 100 || Number.isInteger(value))
    );
  });
}
export function activeGearControls(b: Build) {
  const counts = countSets(b);
  return [
    ...(weaponRules[b.weaponId]?.controls ?? []),
    ...Object.entries(counts)
      .filter(([, n]) => n >= 4)
      .flatMap(([id]) => setRules[id]?.controls ?? []),
  ];
}
function countSets(b: Build) {
  const counts: Record<string, number> = {};
  b.artifacts.forEach((a) => (counts[a.set] = (counts[a.set] ?? 0) + 1));
  return counts;
}
export function canSelfHeal(b: Build) {
  const counts = countSets(b);
  return (
    !!ganyuBows[b.weaponId]?.selfHeal ||
    Object.entries(counts).some(([id, count]) => count >= 4 && ganyuSets[id]?.selfHeal)
  );
}
export function equipmentEffects(b: Build, e: Enemy, context: CastState, weaponParty?: DamageTrial["weaponParty"]) {
  const counts = countSets(b);
  const v = (key: string) => gearValue(b, key, context);
  const r = b.refinement,
    scale = 1 + (r - 1) * 0.25;
  const stats: Partial<Record<Stat, number>> = {};
  const add = (stat: Stat, value: number) =>
    (stats[stat] = (stats[stat] ?? 0) + value);
  const result = {
    stats,
    all: 0,
    elemental: 0,
    normal: 0,
    charged: 0,
    plunge: 0,
    skill: 0,
    burst: 0,
    targetCR: 0,
    cryoCR: 0,
    chargedCR: 0,
    burstCR: 0,
    melt: 0,
    superconduct: 0,
    flat: 0,
    normalAtkFlat: 0,
  };
  const w = b.weaponId;
  const gear = { add, result, v, canSelfHeal, b, e, r, scale };
  bowEffects[w]?.(gear);
  for (const [id, count] of Object.entries(counts)) {
    const set = ganyuSets[id];
    if (count >= 2) set?.two?.(gear);
    if (count >= 4) set?.four?.(gear);
  }
  const p = b.equipmentParty;
  // Bow and artifact trials own separate settings. Only resonance needs the actual team.
  const bow = weaponParty ?? p;
  if (bowTeamRules[w]) {
    const team = bowPartyEffects(w, r, bow ?? { same: 0, other: 0, chain: 0 });
    if (team.atkPct) add("atkPct", team.atkPct);
    if (team.em) add("em", team.em);
    result.charged += team.charged;
    result.burst += team.burst;
  }
  if (p) {
    for (const { bonuses } of p.resonance?.effects ?? []) {
      if (bonuses?.atkPct) add("atkPct", bonuses.atkPct);
      if (bonuses?.hpPct) add("hpPct", bonuses.hpPct);
      if (bonuses?.em) add("em", bonuses.em);
    }
    const triggers = b.partyProcs ?? {};
    const team = { ...gear, p, triggers, bow };
    bowPartyPassives[w]?.(team);
    for (const [id, count] of Object.entries(counts)) {
      if (count >= 4) ganyuSets[id]?.team?.(team);
    }
  }
  return result;
}

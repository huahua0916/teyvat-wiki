import { weaponConfigs } from '../config/weapons/index.ts'
import { visibleWeaponFields } from '../config/weapons/groups.ts'
import { weaponConditionsFor, type WeaponDamage, type weaponPassive } from '../../weapon-passive.ts'
import { affected, canStudy, hasNightsoul, input, reaction, type Gear } from './shared.ts'
import { weaponProc, weaponRank } from './procs.ts'
import { hasWeaponPreset, lunarPassive, stellarPassive, weaponDefaults, weaponExclusion } from './weapon-defaults.ts'
import { stellarByActor } from '../config/stellar.ts'
import type { Control, Hit } from '../contract.ts'

// Apply the preset to missing fields only. Keep equipment choices per build,
// so two loadouts can have different layers until a shared value is set.
export function weaponConditions(gear: Gear) {
  const { profile, build, scene } = gear
  const id = build.weaponId
  const config = weaponConfigs[id]
  const prefix = 'weapon.' + id + '.'
  const saved = build.weaponTriggers
  const full = hasWeaponPreset(gear)
  const values: Record<string, number> = full ? weaponDefaults(gear) : {}
  if (saved?.enabled) Object.assign(values, saved.values)
  else if (full && saved) for (const key of Object.keys(saved.values ?? {})) values[key] = 0
  const account = weaponConditionsFor(build)
  const accountKey = config?.accountKey?.(profile.character.id)
  if (accountKey) values[accountKey] = account[accountKey] ?? 0
  const automatic: Record<string, number> = {
    backstage: +!!scene.values.backstage, unshielded: +!scene.values.shield,
    aura: +!!config?.aura?.some(el => affected(scene.aura, el)),
  }
  // Legacy numeric HP still distinguishes Hu Tao's <=50% from Homa's
  // strict <50%. The two current switches are independent at exactly half.
  const hp = scene.values['actor.hp']
  if (config?.hpCheck && (!full || hp != null)) {
    Object.assign(full ? values : automatic, config.hpCheck(hp ?? 100, weaponRank(build)!))
  }
  for (const [key, value] of Object.entries(scene.values)) {
    if (key.startsWith(prefix)) values[key.slice(prefix.length)] = value
  }
  if (!config?.independentShield) automatic.shield = +!!scene.values.shield
  if (config?.weakspot?.actorControl === profile.character.id) {
    automatic.weak = scene.values['actor.weakspot'] ?? Number(!!(saved?.enabled && saved.values.weak))
  }
  if (!hasNightsoul(gear)) automatic.night = 0
  if (scene.values.backstage && (full || config?.clearInNeutral)) {
    for (const key of config?.clearOnExit ?? []) automatic[key] = 0
  }
  if (accountKey === 'platform' && config?.proc && !['10000005', '10000007'].includes(profile.character.id)) {
    values.platform = input(gear, 'weapon', prefix + 'platform', config.name + ' · 在 PlayStation 平台使用', 1, values.platform)
  }
  Object.assign(values, automatic)
  build.weaponConditions = values
  build.weaponTriggers = { enabled: true, values }
  return { prefix, automatic, accountKey, weakspot: config?.weakspot }
}

// Only the original aimed arrows can hit the selected weak spot. Converted
// normal attacks, skill shots, split arrows and follow-ups can all be charged
// damage without being the arrow aimed by the player.
export function aimedHits(hits: Hit[], controls: Control[], id: string, config: ReturnType<typeof weaponConditions>) {
  const { weakspot, prefix } = config
  if (!weakspot || weakspot.actorControl === id) return hits
  const index = controls.findIndex(c => c.key === prefix + 'weak')
  if (index < 0) return hits
  const aimed = hits.filter(h => /^normal\.\d+$/.test(h.id) && (h.actionKind ?? h.kind) === 'charged')
    .slice(0, weakspot.secondCharge.includes(id) ? 3 : 2)
  if (!aimed.length) controls.splice(index, 1)
  else if (controls[index]!.value) return hits.map(h => aimed.includes(h) ? { ...h, forceCrit: true } : h)
  return hits
}

export function bindWeapon(gear: Gear, passive: ReturnType<typeof weaponPassive>, config: ReturnType<typeof weaponConditions>) {
  const { build, profile, scene, rules, effects } = gear
  const name = profile.weaponById.get(build.weaponId)?.name
  if (!name) return
  const exclusion = weaponExclusion(gear)
  const stellar = stellarPassive(gear)
  const values: Record<string, number> = {}
  const fields: Control[] = []
  for (const control of [...passive.controls, ...passive.triggers]) {
    values[control.key] = control.value
    if (control.key in config.automatic || exclusion?.fields.includes(control.key) || stellar?.hide?.includes(control.key)) continue
    const health = control.key === 'low' || control.key === 'healthy'
    fields.push({
      ...control, group: 'weapon', key: config.prefix + control.key,
      label: name + ' · ' + (health ? '命中时' : '') + control.label,
    })
  }
  rules.controls.push(...visibleWeaponFields(fields))
  if (config.accountKey === 'platform') values.platform = build.weaponConditions?.platform ?? 0
  rules.notes.push(...passive.notes)
  weaponProc(gear, values)

  const w = passive.damage
  reaction(gear, ['bloom'], w.bloom ?? 0)
  reaction(gear, ['electroCharged'], w.electroCharged ?? 0)
  reaction(gear, ['hyperbloom', 'burgeon'], w.cores ?? 0)
  const lunar = lunarPassive(gear)
  if (lunar && lunar.type !== 'all') reaction(gear, [lunar.type], w[lunar.type] ?? 0)
  if (stellar) {
    for (const type of stellarByActor[profile.character.key] ?? []) {
      const active = type === 'starSuperconduct' && !scene.values.backstage ? w.activeStarSuperconduct : 0
      reaction(gear, [type], (w.star ?? 0) + (w.starBoth ?? 0) + (w[type] ?? 0) + (active ?? 0))
    }
  }
  // Shared stacks can still grant normal stats when the wearer has no
  // matching Lunar or Stellar hit. Explain only explicitly hidden effects.
  if (exclusion) rules.notes.push(name + ' · ' + exclusion.note)
  const field = scene.values.backstage ? (canStudy(gear) ? w.backstageHex : 0) : w.active
  effects.push(weaponModifier(w, name, field))
}

// Both the formula and its weapon summary use the same hit scope and flat scalings.
export function weaponModifier(w: WeaponDamage, name: string, field = 0): Gear['effects'][number] {
  const all = (w.all ?? 0) + (w.target ?? 0) + (w.slime ?? 0) + field
  return ({ kind, forceCrit, lunar, stellar }, panel) => {
    if (lunar) return w.lunarCd ? { name, cd: w.lunarCd } : undefined
    if (stellar) {
      const cd = (w.starCd ?? 0) + (stellar === 'starSuperconduct' ? w.starSuperconductCd ?? 0 : 0)
      return cd ? { name, cd } : undefined
    }
    const basic = kind === 'normal' || kind === 'charged'
    const skill = kind === 'skill', burst = kind === 'burst', plunge = kind === 'plunge'
    let bonus = all + (kind === 'extra' ? 0 : w[kind] ?? 0)
    let cr = 0, cd = 0, flat = 0
    if (basic || plunge) bonus += w.attacks ?? 0
    if (skill || burst) bonus += w.skills ?? 0
    if (basic) {
      bonus += w.normalCharged ?? 0
      cr += w.normalChargedCr ?? 0
      flat += (w.normalChargedDef ?? 0) * panel.def
    }
    if (kind === 'normal') flat += (w.normalHp ?? 0) * panel.hp + (w.normalAtk ?? 0) * panel.atk
    if (kind === 'normal' || skill) flat += (w.normalSkillEm ?? 0) * panel.em
    if (kind === 'charged') {
      if (forceCrit) bonus += w.weak ?? 0
      flat += (w.chargedEm ?? 0) * panel.em
    }
    if (skill) {
      cr += w.skillCr ?? 0
      flat += (w.skillDef ?? 0) * panel.def
    }
    if (burst) { cr += w.burstCr ?? 0; cd += w.burstCd ?? 0 }
    if (plunge) { cr += w.plungeCr ?? 0; cd += w.plungeCd ?? 0 }
    if (bonus || cr || cd || flat) return {
      name, bonus: bonus || undefined, cr: cr || undefined, cd: cd || undefined, flat: flat || undefined,
    }
  }
}

import type { Stat } from '../../engine.ts'
import { panelConditions } from '../../panel-conditions.ts'
import { artifactBonuses } from '../../special-bonuses.ts'
import { artifactConfigs } from '../config/artifacts/index.ts'
import { attachArtifactBenefits } from '../config/artifacts/benefits.ts'
import { supportsLunar } from '../config/lunar.ts'
import { supportsStellar } from '../config/stellar.ts'
import { crystal } from '../config/artifacts/sets.ts'
import type { Control, Kind, Panel } from '../contract.ts'
import { elementNames } from '../scene.ts'
import { input, reaction, type Gear } from './shared.ts'

// Permanent contributions without a panel stat are shared with the editor.
// Never import actor/passive preview rows into hit resolution.
export function bindArtifacts(gear: Gear, counts: Record<string, number>, panel: Panel) {
  const type = gear.profile.character.weaponType ?? ''
  for (const { source: name, key, value } of artifactBonuses(counts, type, panel)) {
    const amount = value / 100
    switch (key) {
      case 'normal': case 'charged': case 'plunge': case 'skill': case 'burst':
        gear.effects.push(hit => hit.kind === key ? { name, bonus: amount } : undefined)
        break
      case 'chargedCr':
        gear.effects.push(hit => hit.kind === 'charged' ? { name, cr: amount } : undefined)
        break
      case 'lunarBloom': case 'lunarCharged':
        if (supportsLunar(gear.profile.character.id, key)) reaction(gear, [key], amount)
        break
      case 'starSwirl': case 'starSuperconduct':
        if (supportsStellar(gear.profile.character.key, key)) reaction(gear, [key], amount)
        break
      default: reaction(gear, [key], amount)
    }
  }
}

export function artifactConditions(gear: Gear, counts: Record<string, number>) {
  const { build, profile: { character }, rules, effects, scene } = gear
  const backstage = !!scene.values.backstage
  const additions: Partial<Panel> = {}

  // Preserve the existing panel inputs for set bonuses, never the character
  // toggles. Target-specific crit stays on the hit rather than the sheet.
  const stored = build.panelConditions
  const saved = panelConditions(character.id, build, counts).find(c => c.set)
  build.panelConditions = {}
  for (const [id, count] of Object.entries(counts)) {
    if (count < 2 || id === 'none') continue
    const config = artifactConfigs[id]
    if (!config) continue
    // A two-piece trigger (Obsidian Codex) also needs its own defaults in a
    // split set. Explicit scene values and saved inputs, including zero, win.
    const preset = scene.fullBuffs && gear.profile.avatarKey !== 'ganyu' && (count >= 4 || config.applyTwo)
      ? config.defaults : undefined
    const defaults = typeof preset === 'function' ? preset({ gear, character, scene, id }) : preset ?? {}
    const first = rules.controls.length
    if (saved?.set === id && !config.overridePanel) {
      const { key, label, max, value, unit } = saved
      const kind = max === 1 ? 'active' : 'layers'
      const fallback = stored?.[key] == null ? defaults[kind] ?? 0 : value
      build.panelConditions[key] = input(gear, 'artifact', 'artifact.' + id + '.' + kind,
        saved.name + ' · ' + label, max, fallback, { unit })
    }
    const title = config.name
    const name = title + ' 4件'
    const field = (key: string, label: string, max = 1, options: Partial<Control> = {}, fallback = defaults[key] ?? 0) =>
      input(gear, 'artifact', 'artifact.' + id + '.' + key, title + ' · ' + label, max, fallback, options)
    const layers = (label: string, max: number) => field('layers', label, max, { unit: '层' })
    const element = (label: string) => crystal[field('element', label, 4, { choices: ['无', '火', '水', '雷', '冰'] }) - 1]
    // Collect the actual four-piece contributions including valid zeroes.
    // The panel also contains weapon, two-piece and party stats.
    const gains: NonNullable<Control['gains']> = []
    function add(stat: Stat, amount: number) {
      gains.push({stat, value:amount})
      if (amount) additions[stat] = (additions[stat] ?? 0) + amount
    }
    function bonus(amount: number, kinds?: Kind[]) {
      const stat = !kinds ? 'bonus' : kinds.length === 1 ? kinds[0]! : kinds.length === 3 ? 'attacks'
        : kinds.includes('skill') ? 'skills' : 'normalCharged'
      gains.push({ stat, value:amount })
      if (amount) effects.push(hit => !kinds || kinds.includes(hit.kind) ? { name, bonus: amount } : undefined)
    }
    const ctx = {
      gear, build, character, scene, rules, effects, backstage, defaults,
      saved, name, title, field, layers, element, bonus, add, elementNames, gains,
    }
    config.applyTwo?.(ctx)
    if (count >= 4) {
      gains.length = 0
      config.apply?.(ctx)
      const fields = rules.controls.slice(first).filter(c => c.key !== 'artifact.15038.night')
      attachArtifactBenefits(id, fields, gains, character.id, backstage)
    }
  }
  return additions
}

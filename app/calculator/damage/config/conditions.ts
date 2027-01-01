import { damageConfigs } from './index.ts'
import type { Scene } from '../contract.ts'
import type { ControlSpec } from './schema.ts'

// A form, cast variant or conversion selects the attack being measured. Both
// sides of a loadout comparison must use it, even after capturing a reference.
// Buff windows, stacks, constellation triggers and build stats remain independent.
const actions: Record<string, string[]> = {
  20: ['wolf'], 22: ['absorb'], 26: ['mask'], 29: ['ending'], 33: ['stance'],
  35: ['radiance'], 42: ['stiletto'], 43: ['absorb'],
  47: ['hold', 'height', 'skillElement', 'burstElement'], 49: ['fireDance'],
  53: ['rollElement'], 54: ['garment'], 57: ['king'], 58: ['radiance'], 59: ['windEye'],
  61: ['parcel'], 63: ['quill'], 64: ['opening'],
  70: ['dance'], 71: ['pact', 'radiance'], 72: ['guard'], 75: ['fly'], 76: ['manifest'], 77: ['adept'],
  80: ['aim'], 83: ['absorb'], 85: ['pressure'], 86: ['radiance'], 88: ['frame'], 89: ['arkhe'],
  90: ['shot'], 93: ['ladder'], 94: ['tailor'], 95: ['charge'], 97: ['dusk'], 99: ['case'],
  100: ['turbo'], 103: ['skates'], 106: ['armament'], 108: ['shieldElement'],
  109: ['dream', 'radiance'], 111: ['passion', 'drive'], 112: ['refrigerate'], 113: ['sedative'],
  114: ['seven', 'bladeTrigger'], 115: ['contact'], 119: ['dew'], 120: ['flame'], 122: ['dance'], 123: ['aspect'],
  124: ['bottle', 'ball', 'coordinator'], 125: ['gravity', 'dew'], 126: ['moonShift'],
  127: ['aim'], 128: ['charge'], 129: ['scheme'], 130: ['lumi', 'quick'],
  132: ['hunter', 'bell'], 133: ['power', 'overheated', 'radiance'], 136: ['cast', 'core'],
  143: ['gale', 'tier', 'radiance'], 147: ['anchor', 'attendant', 'radiance'],
  148: ['aim'], 149: ['grace', 'radiance', 'release'], 150: ['duet', 'radiance'],
  风: ['windBlades', 'skillElement', 'burstElement'], 岩: ['blade'], 雷: ['blade'], 火: ['blade'],
  草: ['blade', 'lotus'], 水: ['blade', 'torrent'], 冰: ['blade', 'radiance'],
}

export function actionControls(key: string) {
  const config = damageConfigs[key]!
  const fields = config.engine === 'configured'
    ? config.spec.rules.flatMap(r => r.control ?? [])
    : config.spec.controls
  const [id, variant] = key.split('-')
  const keys = actions[variant ?? Number(id) - 10000000] ?? []
  const result = new Map<string, ControlSpec>()
  for (const name of keys) {
    const field = fields.find(c => c.key === 'actor.' + name)
    if (!field) throw new Error(key + ' 缺少攻击形态配置 ' + name)
    result.set(field.key, field)
  }
  return result
}

export function actionValue(scene: Scene, field: ControlSpec) {
  return scene.values[field.key] ?? (scene.fullBuffs ? field.full : undefined) ?? field.value
}

export function copyActions(target: Scene, source: Scene, fields: ReadonlyMap<string, ControlSpec>): Scene {
  if (!fields.size) return target
  const values = { ...target.values }
  for (const key of fields.keys()) {
    if (Object.hasOwn(source.values, key)) values[key] = source.values[key]!
    else delete values[key]
  }
  return { ...target, values }
}

import { characterConfigs } from './config/characters/index.ts'
import { artifactConfigs } from './config/artifacts/index.ts'
import { supportsLunar } from './config/lunar.ts'
import { stellarPassive } from './equipment/weapon-defaults.ts'
import { weaponConfigs } from './config/weapons/index.ts'
import { setCounts } from '../engine.ts'
import type { Context, Control, Hit } from './contract.ts'

// These conditions are shared by the builds. List only the effects this
// particular build can use, including effects which turn off in the back row.
export function environmentControls(ctx: Context, controls: Control[], hits: Hit[], geo: boolean) {
  const { build, profile, scene } = ctx
  const key = profile.character.key
  const weapon = profile.weaponById.get(build.weaponId)!
  const counts = setCounts(build)
  const set = artifactConfigs[Object.keys(counts).find(id => counts[id]! >= 4) ?? '']
  if (set?.controlElement && !hits.some(hit => hit.element === set.controlElement)) {
    for (let i = controls.length - 1; i >= 0; i--) {
      if (controls[i]!.key.startsWith('artifact.' + set.id + '.')) controls.splice(i, 1)
    }
  }
  const enabled = (id: string) => controls.some(c => c.key === id && c.value)
  const shield: string[] = [], field: string[] = []
  if (geo) shield.push('坚定之岩使伤害提高 15%')
  if (set?.shieldHint) shield.push(set.shieldHint)
  const passive = weaponConfigs[weapon.id]
  if (passive?.shieldHint) shield.push(weapon.name + ' · ' + passive.shieldHint)
  if (passive?.fieldHint) field.push(weapon.name + ' · ' + passive.fieldHint)
  const stellarHint = stellarPassive(ctx)?.fieldHint
  if (stellarHint) field.push(weapon.name + ' · ' + stellarHint)
  if (key === '10000060' && build.ascension >= 4 && (enabled('actor.dice') || scene.values.backstage)) field.push('夜兰在后台不享受妙转随心的增伤')
  if (key === '10000073' && build.ascension >= 1 && enabled('actor.palace')) field.push('纳西妲在后台不享受净善摄受明论的精通加成')
  if (key === '10000073' && build.constellation >= 6 && enabled('actor.marks')) field.push('后台无法以普攻或重击触发六命追击')
  if (key === '10000052' && build.constellation >= 2) field.push('雷电将军退场后，战技与武器附伤不再享受二命无视防御')
  const actor = characterConfigs[key]?.party?.field
  if (actor && (!actor.requiresFullMoon || controls.some(c=>c.key==='party.moon' && c.value===2)) && build.constellation >= (actor.constellation ?? 0) && build.ascension >= (actor.ascension ?? 0) &&
      (!actor.control || enabled('actor.'+actor.control) || scene.values.backstage)) {
    const hint = typeof actor.hint === 'string' ? actor.hint : actor.hint(build.constellation,build.ascension)
    if (hint) field.push(hint)
  }
  if (set?.fieldHint) field.push(set.fieldHint)
  for (const [id, count] of Object.entries(counts)) {
    const hint = count >= 2 && artifactConfigs[id]?.twoFieldHint?.(ctx)
    if (hint) field.push(hint)
  }
  if (set?.lunarFieldHint && supportsLunar(profile.character.id)) field.push(set.lunarFieldHint)

  function toggle(key: string, label: string, effects: string[], group: Control['group'] = 'party', fallback = 0) {
    if (!effects.length) return
    controls.push({ key, label, group, hint: effects.join('。'), max: 1, value: scene.values[key] ?? fallback })
  }
  toggle('shield', '受到护盾保护', shield)
  // A gear or talent change can remove the last effect while the switch is on.
  if (scene.values.backstage && !field.length) field.push('当前配置没有前后台差异，可切回场上')
  toggle('backstage', '角色在后台', field)
  const high: string[] = []
  if (key === '10000016' && build.constellation >= 1) high.push('一命 · 罪罚裁断使伤害提高 15%')
  if (set?.highHint) high.push(set.highHint)
  toggle('enemy.aboveHalf', '敌人生命值高于 50%', high, 'reaction', Number((scene.values['enemy.hp'] ?? 100) > 50))
  const superconduct: string[] = []
  if (hits.some(h => h.element === 'physical')) superconduct.push('敌人物理抗性降低 40%')
  if (set?.superconductHint) superconduct.push(set.superconductHint)
  if (!controls.some(c => c.key === 'actor.polestar')) {
    toggle('superconduct', '此前已触发超导', superconduct, 'reaction')
  }
  if (geo && hits.some(h => h.element === 'geo')) toggle('geoShred', '双岩 · 此前已触发岩抗降低', ['敌人岩元素抗性降低 20%'])
}

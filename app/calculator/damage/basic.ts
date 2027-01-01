import type { HitSpec } from './config/schema.ts'
import source from './talents.json' with { type: 'json' }
import type { Context, Hit, Rules, Talent } from './contract.ts'

type Row = Pick<Hit, 'label' | 'kind' | 'element' | 'talentRepeat' | 'sequence' | 'talentTotal' | 'noReaction'> & {
  terms: [number, 'atk' | 'def' | 'hp' | 'em'][]
}
type Slot = {
  id: number
  name: string
  image: string
  params: Record<number, number>
  hits: Row[]
  repeats?: Record<number, number>
  omitted?: string[]
}
type Actor = Record<Talent, Slot>
// Generated and checked by scripts/lib/combat-talents.mjs. The numeric references
// are one-based source params, not row numbers or indices into the curve table.
const actors = source.actors as unknown as Record<string, Actor>
const slots = ['normal', 'skill', 'burst'] as const
export const damageKeys = Object.freeze(Object.keys(actors))

function actorFor(key: string): Actor {
  if (!Object.hasOwn(actors, key)) throw new RangeError('未找到该角色的天赋数据：' + key)
  return actors[key]!
}

export function talentInfo(key: string) {
  const actor = actorFor(key)
  function info({ id, name, image }: Slot) { return { id, name, image } }
  return { normal: info(actor.normal), skill: info(actor.skill), burst: info(actor.burst) }
}

export function talentParam(key: string, slot: Talent, n: number, level: number): number {
  const index = actorFor(key)[slot]?.params?.[n]
  const value = index === undefined ? undefined : source.curves[index]?.[level - 1]
  if (value === undefined || !Number.isInteger(level)) {
    throw new RangeError('无效的天赋倍率：' + key + ' ' + slot + '.param' + n + ' Lv.' + level)
  }
  return value
}

export function talentDefinitions(key: string, handled:Partial<Record<Talent,number>> = {}) {
  const actor = actorFor(key)
  const hits: HitSpec[] = []
  const notes: string[] = []
  for (const slot of slots) {
    const { name, hits: rows, omitted } = actor[slot]
    if (omitted?.length && omitted.length !== handled[slot]) notes.push(name + '暂未计算' + omitted.join('、') + '。')
    else if (!omitted && !rows.length) notes.push(name + '没有单独列出的直伤。')
    for (const { terms, ...row } of rows) {
      hits.push({
        id: slot + '.' + terms[0]![0], group: slot, ...row,
        terms: terms.map(([param, stat]) => ({ stat, param, talent: slot })),
      })
    }
  }
  return { hits, notes }
}

export function talentRepeat(key:string, slot:Talent, param:number) {
  return actorFor(key)[slot].repeats?.[param]
}

export function resolveHits(hits:HitSpec[], key:string, levels:Context['build']['talents']):Hit[] {
  return hits.map(({ terms, ...row }) => ({
    ...row, talentRepeat: row.talentRepeat ?? (terms[0]?.param ? talentRepeat(key,terms[0].talent ?? row.group,terms[0].param) : undefined),
    terms: terms.map(({ stat, param, talent = row.group, ratio, factor = 1 }) => ({
      stat, ratio: factor * (ratio ?? talentParam(key, talent, param!, levels[talent])),
    })),
  }))
}

// Each row is an independent preview, not an assertion that every form,
// stance and alternate hit can coexist in a single rotation.
export function basicRules({ profile, build }: Context): Rules {
  const key = profile.character.key
  const {hits,notes} = talentDefinitions(key)
  notes.unshift('基础试算分形态展示直伤，未逐项模拟被动、命座和状态切换。天赋中的 ×N 仅标注段数，伤害按单次命中计算。')
  return { hits:resolveHits(hits,key,build.talents), notes, controls: [] }
}

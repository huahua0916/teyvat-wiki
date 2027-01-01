import { crystal } from '../config/artifacts/sets.ts'
import { fixedBuffs, stackEffects } from '../config/artifacts/scaling.ts'
import { moonBuffs } from '../config/artifacts/moon.ts'
import { elementNames } from '../scene.ts'
import type { GearRule } from './gear-source.ts'

type SetRule = { two?: GearRule, four?: GearRule }
const healing: GearRule = ({ buff }) => buff('healing', '治疗加成', 15, '两件套常驻，已计入治疗量。')

/** Distinguish the two-piece passive from actions available only at four pieces.
 * A party grant is per eligible recipient, never the sum over fictitious allies. */
export const artifactSupportRules: Record<string, SetRule> = {
  '10003': {
    four({ ctx, buff }) {
      const allies = ctx.scene.teamEnabled === false ? [] : ctx.scene.partyElements ?? []
      const elements = [...new Set([ctx.profile.character.element, ...allies.filter(Boolean)])]
      buff('res', elements.join('、') + '抗性', 30, '各获得队伍已有元素对应的抗性，同一种元素不重复计入。')
    },
  },
  '10004': {
    two({ buff }) { buff('res', '自身全元素抗性', 20, '两件套常驻，物理抗性不受影响。') },
    four({ buff }) { buff('hit', '受击元素额外抗性', 30, '受到元素伤害后，对应元素的抗性额外提高，持续 10 秒。') },
  },
  '10007': {
    four({ get, buff }) {
      buff('em', '全队元素精通', get('reaction', 'instructor') * fixedBuffs.instructor.value, '触发元素反应后 8 秒内生效。', '点')
    },
  },
  '10008': {
    four({ buff }) { buff('reset', '战技重置概率', 100, '击败敌人后重置元素战技冷却时间，每 15 秒至多一次。') },
  },
  '10009': {
    four({ energy }) { energy(6, '施放元素爆发后，每 2 秒恢复 2 点，6 秒共 3 次。不含装备者，重复效果不叠加。', '每名队友回能') },
  },
  '10010': {
    four({ ctx, heal }) { heal(ctx.panel.hp * .3, '开启宝箱后 5 秒内总计恢复自身生命上限的 30%', '5 秒自身回复') },
  },
  '10011': {
    four({ heal }) { heal(300, '拾取摩拉时，恢复 300 点生命值') },
  },
  '10012': {
    four({ energy }) { energy(3, '获得元素微粒或晶球时，队伍中弓、法器角色每人额外恢复能量，每 3 秒至多一次。', '弓、法器角色回能') },
  },
  '10013': {
    two({ buff }) { buff('incoming', '受治疗加成', 20, '两件套仅作用于装备者，已计入自身受治疗量。') },
    four({ ctx, heal }) { heal(ctx.panel.hp * .2, '施放爆发时，恢复自身生命上限的 20%') },
  },
  '14002': { two({ buff }) { buff('res', '自身雷元素抗性', 40, '两件套常驻提高雷元素抗性。') } },
  '14003': { two({ buff }) { buff('res', '自身火元素抗性', 40, '两件套常驻提高火元素抗性。') } },
  '14004': {
    two: healing,
    four({ ctx, field, buff }) {
      const active = field('cast', '10 秒内施放过战技或爆发', '队伍中所有角色受治疗加成提高 20%', 1, undefined, 'maiden')
      if (active) {
        ctx.incoming += .2
        const control = ctx.controls.find(c => c.key === 'artifact.14004.cast')
        if (control) control.gains = [{ label:'全队受治疗加成', stat:'incoming', value:.2 }]
      }
      buff('incoming', '全队受治疗加成', 20 * active, '施放战技或爆发后 10 秒内生效，已计入自身受治疗量。')
    },
  },
  '15002': {
    four({ ctx, get, buff }) {
      for (const el of crystal) {
        if (ctx.controls.some(c => c.key === 'artifact.15002.' + el)) {
          buff(el, '敌人' + elementNames[el] + '抗降低', get(el) * 40, '在场触发对应元素扩散后，降低敌人该元素抗性，持续 10 秒。')
        }
      }
    },
  },
  noblesse: {
    four({ get, buff }) {
      buff('atk', '全队攻击力', get('active', 'noblesse') * fixedBuffs.noblesse.value * 100, '施放爆发后持续 12 秒，同类效果不叠加。')
    },
  },
  '15014': {
    four({ get, buff, bow }) {
      const index = bow ? get('petra') * 4 : get('element')
      const element = crystal[index - 1]
      buff('element', '全队' + (element ? elementNames[element] : '元素') + '伤害加成', index ? fixedBuffs.petra.value * 100 : 0,
        '拾取结晶晶片或触发月结晶后，提升对应元素伤害，持续 10 秒，同一时间只计一种。')
    },
  },
  '15015': {
    two({ buff }) { buff('strength', '自身护盾强效', 35, '仅提高装备者持有护盾时的实际吸收量，已计入护盾计算。') },
  },
  '15017': {
    four({ get, buff }) {
      const active = get('active', 'tenacity')
      const note = '战技命中敌人后持续 3 秒，装备者在后台也能触发。'
      buff('atk', '全队攻击力', active * fixedBuffs.tenacity.value * 100, note)
      buff('strength', '全队护盾强效', active * 30, note)
    },
  },
  '15022': { two: healing },
  '15025': {
    four({ get, buff }) { buff('dendro', '敌人草抗降低', get('hit') * 30, '战技或爆发命中敌人后降低敌人草抗，持续 8 秒。') },
  },
  '15027': {
    four({ get, buff }) { buff('speed', '普攻速度', get('charged', 'desert') * 10, '重击命中后，普通攻击速度提高，持续 15 秒。') },
  },
  '15033': {
    two: healing,
    four({ get, buff, fmt }) {
      const heal = get('wave', 'songWave') ? get('heal', 'songHeal') : 0
      buff('flat', '场上角色伤害附加值', stackEffects[15033](heal).flat,
        '记录 6 秒内治疗量 ' + fmt(heal) + '，上限 15,000。按其 8% 计入场上角色每次命中，最多 5 次或 10 秒。', '点')
    },
  },
  '15037': {
    two({ energy }) { energy(6, '队伍触发夜魂迸发时，装备者恢复 6 点元素能量。', '夜魂迸发回能') },
    four({ get, buff, ctx, bow }) {
      const active = get('reaction', 'scroll')
      const night = !bow && ctx.controls.some(c => c.key === 'artifact.15037.night' && c.value)
      const other = ctx.controls.find(c => c.key === 'artifact.15037.other')
      const name = ctx.profile.character.element + (other?.value ? '、' + other.choices![other.value] : '')
      buff('element', '全队' + name + '元素增伤', active * 12 + (night ? 28 : 0),
        '触发涉及自身元素的反应后，相关元素增伤 12%，持续 15 秒。触发时处于夜魂加持，另加 28%，持续 20 秒。')
    },
  },
  '15041': {
    four({ get, buff }) {
      const active = get('moon', 'ptMoonCritLevel') && get('lunar', 'ptMoonCrit')
      buff('lunar', '全队月曜反应增伤', active * 10, '初辉或满辉时，在场获得月辉明光·蓄念，持续 4 秒。不重复计算同名效果。')
    },
  },
  '15042': {
    four({ get, buff }) {
      const level = get('moon', 'ptMoonEMLevel') * get('elemental', 'ptMoonEM')
      buff('em', '全队元素精通', level * moonBuffs[15042].step, '造成元素伤害后，初辉提高 60 点，满辉提高 120 点，持续 8 秒。', '点')
      buff('lunar', '全队月曜反应增伤', level ? 10 : 0, '月辉明光·崇信生效时提高全队月曜反应伤害，重复效果不叠加。')
    },
  },
  '15045': {
    four({ ctx, get, buff }) {
      if (!ctx.controls.some(c => c.key === 'artifact.15045.witch')) return
      const active = get('witch') && get('skill')
      const hex = active && get('hex')
      buff('element', '全队' + ctx.profile.character.element + '元素增伤', active ? (hex ? 40 : 20) : 0,
        '完成魔女的课业且施放战技后 20 秒内生效。魔导·秘仪生效时，场上角色对应元素也获得 40% 增伤，同元素不叠加。')
    },
  },
  '15048': {
    four({ get, buff, bow }) {
      if (!bow) buff('star', '全队星烁增伤', get('star') * 50, '触发星烁反应或造成星烁伤害后持续 12 秒。')
    },
  },
}

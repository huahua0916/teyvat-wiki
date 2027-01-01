import { burstCost, elementKeys } from '../../../weapon-passive.ts'
import type { Element, Kind } from '../../contract.ts'
import { affected, canStudy, hasNightsoul, nightsoulActive, reaction, type Gear } from '../../equipment/shared.ts'
import type { ArtifactContext, ArtifactPreset, ArtifactRule } from './schema.ts'
import { fullMoonLevel, moonBuffs, moonOptions } from './moon.ts'
import { gildedFields, gildedHints } from './gilded.ts'
import { echoRate, emblemBonus, finaleBonuses, fixedBuffs, flowerBase, glowBase, stackEffects } from './scaling.ts'
import { lunarByActor, supportsLunar } from '../lunar.ts'
import { stellarByActor, supportsStellar } from '../stellar.ts'

const normal: Kind[] = ['normal', 'charged']
const attacks: Kind[] = [...normal, 'plunge']
const skills: Kind[] = ['skill', 'burst']
export const crystal: Element[] = ['pyro', 'hydro', 'electro', 'cryo']

// Each field is scoped to this set, even when a weapon or talent checks
// the same condition. A trial does not require actual teammates.
function moonLevel(field: ArtifactContext['field']) {
  return field('moon', '月兆等级', fullMoonLevel, { choices: moonOptions })
}

function moonBuff(id: keyof typeof moonBuffs, trigger: string, hint: string): ArtifactRule {
  const buff = moonBuffs[id]
  return {
    defaults: { moon: fullMoonLevel, [trigger]: 1 },
    hints: { moon: buff.hint, [trigger]: hint },
    apply({ gear, character, field, add, gains }) {
      const moon = moonLevel(field)
      if (!moon) return
      const active = field(trigger, buff.label)
      add(buff.stat, active * buff.step * moon)
      const reactions = lunarByActor[character.id]
      if (reactions?.length) {
        const value = active * .1
        reaction(gear, reactions, value)
        gains.push({stat:'lunar',value})
      }
    },
  }
}

function studied(gear: Gear, field: ArtifactContext['field']) {
  return canStudy(gear) && field('witch', '已完成魔女的课业')
}

function reactionPartners(own: Element) {
  const elements = crystal.filter(el => el !== own && !(own === 'dendro' && el === 'cryo'))
  if (['pyro', 'hydro', 'electro'].includes(own)) elements.push('dendro')
  return elements
}

// Count casts in the Witch's 10 s window and separate skill hits in Pale
// Flame's 7 s window. No external cooldown reductions or Sacrificial resets.
function skillStacks({ profile, build, scene }: Gear, casts: boolean) {
  switch (profile.character.key) {
    case '10000016': return casts ? 3 : 2 // Diluc can chain all three casts.
    case '10000060': return build.constellation >= 1 ? 2 : 1
    case '10000047': // C1 resets Chihayaburu on burst.
      if (casts) return build.constellation >= 1 ? 3 : 2
      return scene.values['actor.hold'] !== 0 && build.constellation < 1 ? 1 : 2
    case '10000073': return 2
    case '10000046': case '10000052': return casts ? 1 : 2 // Blood Blossom / coordinated attacks.
    default: return 1
  }
}

function reactionDefaults({ gear, character, scene, id }: ArtifactPreset) {
  const own = elementKeys[character.element] as Element
  const swirled = crystal.filter((el, i) => own === 'anemo' && gear.build.ascension >= 4
    && scene.values['actor.swirl.' + el] && (scene.values['actor.burstElement'] === i + 1 ||
      scene.values['actor.skillElement'] === i + 1))
  if (id === '15002') return Object.fromEntries(swirled.map(el => [el, 1]))
  const possible = reactionPartners(own)
  const core = scene.aura === 'dendro_core' && (own === 'pyro' || own === 'electro')
  const partners = swirled.length ? swirled : possible.filter(el =>
    affected(scene.aura, el) || el === 'dendro' && (scene.aura === 'quicken' || core))
  const spread = own === 'dendro' && scene.aura === 'quicken'
  const other = partners.length === 1 ? possible.indexOf(partners[0]!) + 1 : 0
  const active = partners.length || spread ? 1 : 0
  return { reaction: active, other, night: active && nightsoulActive(gear) ? 1 : 0 }
}

export const artifactRules: Record<string, ArtifactRule> = {
  // 行者之心
  '10001': {
    stat: ['atkPct', .18],
    fourBonus: [{ keys: ['chargedCr'], value: 30 }],
  },
  // 勇士之心
  '10002': {
    stat: ['atkPct', .18],
    highHint: '勇士之心使伤害提高 30%',
    apply({ scene, bonus }) { if ((scene.values['enemy.hp'] ?? 100) > 50) bonus(.3); },
  },
  // 守护之心
  '10003': {
    stat: ['defPct', .30],
    partyResistance: 30,
  },
  // 奇迹
  '10004': {
    other: ['所有元素抗性', 20],
  },
  // 战狂
  '10005': {
    stat: ['cr', .12],
    defaults: { low: 1 },
    hints: { low: '暴击率提高 24%' },
    apply({ scene, defaults, field, add }) {
      const previous = scene.values['actor.hp']
      if (field('low', '生命值低于 70%', 1, {}, previous == null ? defaults.low : +(previous < 70))) add('cr', .24)
    },
  },
  // 武人
  '10006': {
    twoBonus: [{ keys: ['normal', 'charged'], value: 15 }],
    defaults: { skill: 1 },
    hints: { skill: '普攻和重击伤害提高 25%' },
    apply({ field, bonus }) { if (field('skill', '8 秒内已施放战技')) bonus(.25, normal); },
  },
  // 教官
  '10007': {
    stat: ['em', 80],
    defaults: reactionDefaults,
    hints: { reaction: '全队元素精通提高 120 点' },
    apply({ field, add }) { if (field('reaction', '8 秒内已触发元素反应')) add('em', 120); },
  },
  // 赌徒
  '10008': {
    twoBonus: [{ keys: ['skill'], value: 20 }],
  },
  // 流放者
  '10009': {
    stat: ['er', .20],
  },
  // 冒险家
  '10010': {
    stat: ['hp', 1000],
  },
  // 幸运儿
  '10011': {
    stat: ['def', 100],
  },
  // 学士
  '10012': {
    stat: ['er', .20],
  },
  // 游医
  '10013': {
    other: ['受治疗加成', 20],
  },
  // 冰风迷途的勇士
  'blizzard': {
    stat: ['cryo', .15],
    panel({ set, name, field }) {
      const status = field(set, '攻击目标状态', name, { set, choices: ['未触发', '冰附着', '冻结'] }, 2);
      status.special = { 对目标暴击率: status.value * 20 };
    },
    overridePanel: true,
    apply({ scene, effects, name }) {
      const cr = scene.aura.startsWith('frozen') ? .4 : scene.aura === 'cryo' ? .2 : 0
      if (cr) effects.push(() => ({ name, cr }))
    },
  },
  // 平息鸣雷的尊者
  '14002': {
    other: ['雷元素抗性', 40],
    apply({ scene, bonus }) { if (affected(scene.aura, 'electro')) bonus(.35); },
  },
  // 渡过烈火的贤人
  '14003': {
    other: ['火元素抗性', 40],
    apply({ scene, bonus }) { if (affected(scene.aura, 'pyro')) bonus(.35); },
  },
  // 被怜爱的少女
  '14004': {
    stat: ['healing', .15],
  },
  // 角斗士的终幕礼
  'gladiator': {
    stat: ['atkPct', .18],
    fourBonus: [{ keys: ['normal'], value: 35, weapons: ['单手剑', '双手剑', '长柄武器'] }],
  },
  // 翠绿之影
  '15002': {
    stat: ['anemo', .15],
    fourBonus: [
      { keys: ['swirl'], value: 60 },
      { keys: ['starSwirl'], value: 20 },
    ],
    defaults: reactionDefaults,
    hints: {
      cryo: '敌人冰元素抗性降低 40%',
      electro: '敌人雷元素抗性降低 40%',
      hydro: '敌人水元素抗性降低 40%',
      pyro: '敌人火元素抗性降低 40%',
    },
    apply({ character, rules, field, elementNames }) {
      const stellar = supportsStellar(character.key, 'starSwirl')
      if (character.element !== '风' && !stellar) return
      for (const el of crystal) {
        if (character.element !== '风' && el !== 'cryo') continue
        const label = el === 'cryo' && stellar ? '10 秒内在场已扩散冰或触发星扩散' : '10 秒内在场已扩散' + elementNames[el]
        if (field(el, label)) {
          rules.shred[el] = .4
          rules.controls.at(-1)!.gains = [{ stat:'shred', label:'敌人' + elementNames[el] + '抗', value:-rules.shred[el]! }]
        }
      }
    },
  },
  // 流浪大地的乐团
  'wanderer': {
    stat: ['em', 80],
    fourBonus: [{ keys: ['charged'], value: 35, weapons: ['弓', '法器'] }],
  },
  // 如雷的盛怒
  '15005': {
    stat: ['electro', .15],
    fourBonus: [
      { keys: ['overload', 'electroCharged', 'superconduct', 'hyperbloom'], value: 40 },
      { keys: ['aggravate', 'lunarCharged', 'starSuperconduct'], value: 20 },
    ],
  },
  // 炽烈的炎之魔女
  '15006': {
    stat: ['pyro', .15],
    fourBonus: [
      { keys: ['overload', 'burning', 'burgeon'], value: 40 },
      { keys: ['vaporize', 'melt'], value: 15 },
    ],
    panel({ set, name, field }) {
      const skill = field(set, '施放元素战技层数', name, { set, unit: '层' }, 3);
      skill.bonuses = stackEffects[15006](skill.value);
    },
    defaults({ gear }) { return { layers: skillStacks(gear, true) } },
    hints: { layers: '施放战技后 10 秒内，每层额外提高 7.5% 火伤，最多 3 层' },
  },
  // 昔日宗室之仪
  'noblesse': {
    twoBonus: [{ keys: ['burst'], value: 20 }],
    panel({ set, name, field }) { field(set, '已施放元素爆发', name, { set, bonuses: { atkPct: fixedBuffs.noblesse.value } }); },
    defaults: { active: 1 },
    hints: { active: '全队攻击力提高 20%，持续 12 秒' },
  },
  // 染血的骑士道
  '15008': {
    stat: ['physical', .25],
    hints: { kill: '重击伤害提高 50%' },
    apply({ field, bonus }) { if (field('kill', '10 秒内已击败敌人')) bonus(.5, ['charged']); },
  },
  // 祭火之人
  '15009': {},
  // 祭水之人
  '15010': {},
  // 祭雷之人
  '15011': {},
  // 祭冰之人
  '15013': {},
  // 悠古的磐岩
  '15014': {
    stat: ['geo', .15],
    hints: { element: '拾取晶片或触发月结晶后，全队对应元素伤害提高 35%，仅一种生效' },
    apply({ element, add }) {
      const el = element('10 秒内获得的结晶增益')
      if (el) add(el, .35)
    },
  },
  // 逆飞的流星
  '15015': {
    other: ['护盾强效', 35],
    shieldHint: '逆飞的流星使普攻与重击伤害提高 40%',
    apply({ scene, bonus }) { if (scene.values.shield) bonus(.4, normal); },
  },
  // 沉沦之心
  '15016': {
    stat: ['hydro', .15],
    defaults: { skill: 1 },
    hints: { skill: '普攻和重击伤害提高 30%' },
    apply({ field, bonus }) { if (field('skill', '15 秒内已施放战技')) bonus(.3, normal); },
  },
  // 千岩牢固
  '15017': {
    stat: ['hpPct', .20],
    panel({ set, name, field }) {
      field(set, '元素战技命中敌人', name, { set, bonuses: { atkPct: fixedBuffs.tenacity.value }, other: { 护盾强效: 30 } });
    },
    defaults: { active: 1 },
    hints: { active: '全队攻击力提高 20%，持续 3 秒' },
  },
  // 苍白之火
  '15018': {
    stat: ['physical', .25],
    defaults({ gear }) { return { layers: skillStacks(gear, false) } },
    hints: { layers: '每层攻击力提高 9%，持续 7 秒，满两层额外提高 25% 物伤' },
    apply({ layers, add }) {
      const { atkPct, physical } = stackEffects[15018](layers('战技命中层数', 2))
      add('atkPct', atkPct)
      if (physical) add('physical', physical)
    },
  },
  // 追忆之注连
  'shimenawa': {
    stat: ['atkPct', .18],
    panel({ set, name, field }) {
      field(set, '施放战技并消耗能量', name, { set, special: { 普通攻击伤害: 50, 重击伤害: 50, 下落攻击伤害: 50 } });
    },
    defaults: { active: 1 },
    hints: { active: '普攻、重击和下落攻击伤害提高 50%，持续 10 秒' },
    apply({ build, bonus }) { if (build.panelConditions?.shimenawa) bonus(.5, attacks) },
  },
  // 绝缘之旗印
  'emblem': {
    stat: ['er', .20],
    fourBonus: [{ keys: ['burst'], value: panel => emblemBonus(panel.er) * 100 }],
  },
  // 华馆梦醒形骸记
  '15021': {
    stat: ['defPct', .30],
    defaults({ character, scene }) { return { layers: character.element === '岩' || scene.values.backstage ? 4 : 0 } },
    hints: { layers: '岩伤命中或后台每 3 秒叠层，每层提高 6% 防御力和岩伤，最多 4 层' },
    apply({ layers, add }) {
      const { geo, defPct } = stackEffects[15021](layers('问答层数', 4))
      add('geo', geo)
      add('defPct', defPct)
    },
  },
  // 海染砗磲
  '15022': {
    stat: ['healing', .15],
    hints: { heal: '记录 3 秒内的治疗量，泡沫按其 90% 独立结算，只受物抗与免疫影响' },
    apply({ rules, field }) {
      const heal = field('heal', '海染泡沫记录治疗量（含溢出）', 30000)
      if (heal) rules.hits.push({
        id: 'artifact.15022', label: '海染泡沫', kind: 'extra', group: 'extra', element: 'physical',
        terms: [{ stat: 'flat', ratio: stackEffects[15022](heal).bubble }],
        noCrit: true, ignoreDefense: true, ignoreBonus: true, noReaction: true,
        note: '一次泡沫爆炸取累计治疗量的 90%，只受物理抗性与免疫影响。',
      })
    },
  },
  // 辰砂往生录
  '15023': {
    stat: ['atkPct', .18],
    fieldHint: '退场清除辰砂往生录的潜光',
    defaults({ character, scene }) {
      const mask = character.id === '10000026' && scene.values['actor.mask'] !== 0
      return { burst: 1, layers: mask ? 4 : 0 }
    },
    hints: { burst: '施放爆发后 16 秒内攻击力 +8%', layers: '每次攻击力再提高 10%，最多 4 次' },
    apply({ backstage, field, add }) {
      if (!backstage && field('burst', '施放爆发后潜光生效')) {
        const count = field('layers', '生命降低次数', 4, { unit: '次' })
        add('atkPct', stackEffects[15023](count).atkPct)
      }
    },
  },
  // 来歆余响
  '15024': {
    stat: ['atkPct', .18],
    defaults: { echo: 1 },
    hints: { echo: '本次普攻额外获得相当于攻击力 70% 的伤害值' },
    apply({ effects, name, field }) {
      if (field('echo', '本次普攻已触发幽谷祝祀')) {
        effects.push((hit, p) => hit.kind === 'normal' ? { name, flat: p.atk * echoRate } : undefined)
      }
    },
  },
  // 深林的记忆
  '15025': {
    stat: ['dendro', .15],
    defaults: { hit: 1 },
    hints: { hit: '敌人草元素抗性降低 30%' },
    apply({ rules, field, gains }) {
      if (field('hit', '8 秒内战技或爆发已命中')) {
        rules.shred.dendro = .3
        gains.push({ stat:'shred', label:'敌人草抗', value:-rules.shred.dendro })
      }
    },
  },
  // 饰金之梦
  '15026': {
    stat: ['em', 80],
    defaults: { reaction: 1, same: 0, other: 0 },
    hints: gildedHints,
    apply({ scene, field, add }) {
      const active = field('reaction', '8 秒内已触发元素反应')
      if (!active) return
      const { same, other, bonus } = gildedFields(active, scene.values['artifact.15026.same'], scene.values['artifact.15026.other'])
      field('same', '同元素队友', same.max, same)
      field('other', '异元素队友', other.max, other)
      add('atkPct', bonus.atkPct)
      add('em', bonus.em)
    },
  },
  // 沙上楼阁史话
  '15027': {
    stat: ['anemo', .15],
    defaults: { charged: 1 },
    hints: { charged: '普攻、重击和下落攻击伤害提高 40%' },
    apply({ field, bonus }) { if (field('charged', '15 秒内重击已命中')) bonus(.4, attacks); },
  },
  // 乐园遗落之花
  '15028': {
    stat: ['em', 80],
    fourBonus: [
      { keys: ['bloom', 'hyperbloom', 'burgeon'], value: flowerBase.bloom * 100 },
      { keys: ['lunarBloom'], value: flowerBase.lunarBloom * 100 },
    ],
    defaults({ character, scene }) {
      const bloom = (character.element === '水' && ['dendro', 'quicken'].includes(scene.aura))
        || (character.element === '草' && affected(scene.aura, 'hydro'))
        || (['火', '雷'].includes(character.element) && scene.aura === 'dendro_core')
      return { layers: bloom ? 4 : 0 }
    },
    hints: { layers: '每层使四件套基础加成提高 25%，持续 10 秒，最多 4 层' },
    apply({ gear, character, layers }) {
      const { bloom, lunarBloom } = stackEffects[15028](layers('绽放类反应层数', 4))
      reaction(gear, ['bloom', 'hyperbloom', 'burgeon'], bloom)
      if (supportsLunar(character.id, 'lunarBloom')) reaction(gear, ['lunarBloom'], lunarBloom)
    },
  },
  // 水仙之梦
  '15029': {
    stat: ['hydro', .15],
    defaults: { layers: 3 },
    hints: { layers: '不同攻击各叠 1 层，持续 8 秒，1/2/3 层分别提高 7/16/25% 攻击力和 4/9/15% 水伤' },
    apply({ layers, add }) {
      const { atkPct, hydro } = stackEffects[15029](layers('镜中水仙层数', 3))
      add('atkPct', atkPct)
      add('hydro', hydro)
    },
  },
  // 花海甘露之光
  '15030': {
    stat: ['hpPct', .20],
    fourBonus: [{ keys: ['skill', 'burst'], value: glowBase * 100 }],
    hints: { layers: '战技和爆发伤害基础提高 10%，每层额外提高 8%，最多 5 层' },
    apply({ layers, bonus }) { bonus(stackEffects[15030](layers('5 秒内受伤层数', 5)).skills, skills); },
  },
  // 逐影猎人
  '15031': {
    twoBonus: [{ keys: ['normal', 'charged'], value: 15 }],
    defaults({ character, scene }) {
      const v = scene.values
      // Count repeatable self HP changes only. A single Paramita Papilio
      // activation spends HP once; do not assume hits or healing from allies.
      switch (character.id) {
        case '10000026': return { layers: v['actor.mask'] !== 0 ? 3 : 0 }
        case '10000046': return { layers: v['actor.paramita'] !== 0 ? 1 : 0 }
        case '10000084': return { layers: v['actor.cost'] !== 0 ? 3 : 0 }
        case '10000086': return { layers: v['actor.sentence'] !== 0 && v['actor.healthy'] !== 0 ? 3 : 0 }
        case '10000087': return { layers: 3 }
        case '10000089': return { layers: !v['actor.arkhe'] && v['actor.members'] !== 0 ? 3 : 0 }
        default: return { layers: 0 }
      }
    },
    hints: { layers: '生命值提高或降低时，暴击率提高 12%，持续 5 秒，最多 3 层' },
    apply({ layers, add }) { add('cr', stackEffects[15031](layers('生命值变化层数', 3)).cr); },
  },
  // 黄金剧团
  '15032': {
    fieldHint: '黄金剧团在后台额外提高 25% 战技伤害',
    twoBonus: [{ keys: ['skill'], value: 20 }],
    fourBonus: [{ keys: ['skill'], value: 25 }],
    panel({ set, name, field }) { field(set, '装备者处于后台', name, { set, special: { 元素战技伤害: 25 } }); },
    overridePanel: true,
    hints: { recent: '保留后台的 25% 战技伤害加成' },
    apply({ scene, backstage, saved, field, bonus }) {
      if (backstage || field('recent', '登场未满 2 秒', 1, {}, scene.values.backstage == null ? saved?.value : 0)) {
        bonus(.25, ['skill'])
      }
    },
  },
  // 昔时之歌
  '15033': {
    stat: ['healing', .15],
    fieldHint: '昔时之歌的浪潮只强化场上角色',
    defaults: { wave: 1, heal: 15000 },
    hints: {
      wave: '按记录治疗量的 8% 强化场上角色，最多 5 次或 10 秒',
      heal: '记录 6 秒内的治疗量，含溢出部分',
    },
    apply({ effects, backstage, name, field, scene, defaults }) {
      // Older trials specified only a healing amount. Hide it when the
      // grant is off, but keep its stored value for the next activation.
      const active = defaults.wave ?? Number(!!scene.values['artifact.15033.heal'])
      const label = backstage ? '场上角色享受彼时的浪潮' : '本次命中享受彼时的浪潮'
      if (!field('wave', label, 1, {}, active)) return
      const heal = field('heal', '已记录治疗量', 15000)
      if (heal && !backstage) effects.push(hit => hit.kind !== 'extra' ? { name, flat: stackEffects[15033](heal).flat } : undefined)
    },
  },
  // 回声之林夜话
  '15034': {
    stat: ['atkPct', .18],
    defaults: { skill: 1 },
    hints: {
      crystal: '岩元素伤害加成从 20% 提高至 50%',
      skill: '岩元素伤害提高 20%，结晶盾或月笼可进一步强化',
    },
    apply({ field, add }) {
      if (field('skill', '10 秒内已施放战技')) add('geo', field('crystal', '结晶盾或月笼强化生效') ? .5 : .2)
    },
  },
  // 谐律异想断章
  '15035': {
    stat: ['atkPct', .18],
    defaults({ character, scene }) {
      const bond = character.id === '10000096' || character.id === '10000098'
      return { layers: bond && scene.values['actor.bond'] !== 0 ? 3 : 0 }
    },
    hints: { layers: '生命之契提高或降低时，每层增伤 18%，持续 6 秒，最多 3 层' },
    apply({ layers, bonus }) { bonus(stackEffects[15035](layers('生命之契变化层数', 3)).bonus); },
  },
  // 未竟的遐思
  '15036': {
    stat: ['atkPct', .18],
    defaults: { layers: 5 },
    hints: { layers: '每档增伤 10%，脱战 3 秒后满档，战斗中附近有燃烧敌人时每秒恢复一档' },
    apply({ field, bonus }) { bonus(stackEffects[15036](field('layers', '当前增伤档数', 5, { unit:'档' })).bonus); },
  },
  // 烬城勇者绘卷
  '15037': {
    defaults: reactionDefaults,
    hints: {
      reaction: '参与反应的元素伤害提高 12%，持续 15 秒',
      night: '触发时处于夜魂加持，参与反应的元素伤害额外提高 28%，持续 20 秒',
      other: '另一元素与自身元素获得相同增益，选无时只计自身元素',
    },
    apply({ gear, character, field, add, elementNames, defaults }) {
      const active = field('reaction', '此前已触发涉及自身元素的反应')
      // The independent 20 s buff can outlast the 15 s base effect.
      const night = hasNightsoul(gear) && field('night', '夜魂加持的额外增益生效', 1, {}, active && defaults.night)
      const amount = .12 * active + (night ? .28 : 0)
      if (amount) {
        const own = elementKeys[character.element] as Element
        add(own, amount)
        const possible = reactionPartners(own)
        const choices = ['无', ...possible.map(el => elementNames[el])]
        const extra = possible[field('other', '反应另一元素', possible.length, { choices }) - 1]
        if (extra) add(extra, amount)
      }
    },
  },
  // 黑曜秘典
  '15038': {
    twoFieldHint: gear => hasNightsoul(gear) ? '黑曜秘典的夜魂增伤仅在场上生效' : undefined,
    defaults({ gear, character, scene }) {
      const night = nightsoulActive(gear)
      const citlali = character.id === '10000107'
      const spending = !citlali || gear.build.constellation >= 6 || (scene.values['actor.soul'] ?? 50) >= 50 || scene.values['actor.white']
      return { night: +night, spent: night && !scene.values.backstage && spending ? 1 : 0 }
    },
    hints: {
      night: '在场时伤害提高 15%',
      spent: '暴击率提高 40%',
    },
    applyTwo({ gear, effects, backstage, title, field, rules }) {
      if (hasNightsoul(gear) && !backstage && field('night', '处于夜魂加持')) {
        const bonus = .15
        effects.push(() => ({ name: title + ' 2件', bonus }))
        rules.controls.at(-1)!.gains = [{ stat:'bonus', value:bonus }]
      }
    },
    apply({ gear, field, add }) { if (hasNightsoul(gear) && field('spent', '6 秒内在场消耗夜魂值')) add('cr', .4); },
  },
  // 长夜之誓
  '15039': {
    twoBonus: [{ keys: ['plunge'], value: 25 }],
    defaults: { layers: 5 },
    hints: { layers: '下落攻击命中叠 1 层，重击或战技命中叠 2 层，每层下落攻击增伤 15%，持续 6 秒' },
    apply({ layers, bonus }) { bonus(stackEffects[15039](layers('永照的流辉', 5)).plunge, ['plunge']); },
  },
  // 深廊终曲
  '15040': {
    stat: ['cryo', .15],
    defaults: ({ character }) => ({ empty: Number(burstCost(character) === 0) }),
    hints: {
      empty: '普攻和爆发各获得 60% 增伤，造成其中一种伤害会取消另一种增伤',
      burst: '暂时失去 60% 普攻增伤',
      normal: '暂时失去 60% 爆发增伤',
    },
    apply({ field, bonus }) {
      if (field('empty', '当前元素能量为零')) {
        const { normal, burst } = finaleBonuses(
          1 - field('burst', '6 秒内造成爆发伤害'), 1 - field('normal', '6 秒内造成普攻伤害'))
        bonus(normal, ['normal'])
        bonus(burst, ['burst'])
      }
    },
  },
  // 穹境示现之夜
  '15041': {
    stat: ['em', 80],
    ...moonBuff(15041, 'lunar', '在场时队伍触发月曜反应，获得暴击率和 10% 月曜反应增伤'),
  },
  // 纺月的夜歌
  '15042': {
    stat: ['er', .20],
    ...moonBuff(15042, 'elemental', '获得精通和 10% 月曜反应增伤，后台也能触发'),
  },
  // 晨星与月的晓歌
  '15043': {
    stat: ['em', 80],
    defaults: { moon: fullMoonLevel },
    lunarFieldHint: '晨星与月的晓歌在后台提高月曜反应伤害，登场 3 秒后移除',
    hints: {
      moon: '仅影响本套装，满辉时月曜反应增伤从 20% 提高至 60%',
      recent: '登场后短暂保留后台的月曜反应增伤',
    },
    apply({ gear, character, rules, name, backstage, field, gains }) {
      const reactions = lunarByActor[character.id]
      if (!reactions) {
        rules.notes.push(name + '仅提高月曜反应伤害，当前角色单人试算无此伤害。')
        return
      }
      const moon = moonLevel(field)
      if (backstage || field('recent', '登场未满 3 秒')) {
        const value = moon === fullMoonLevel ? .6 : .2
        reaction(gear, reactions, value)
        gains.push({ stat:'lunar', value })
      }
    },
  },
  // 风起之日
  '15044': {
    stat: ['atkPct', .18],
    defaults: { hit: 1, witch: 1 },
    hints: { hit: '攻击力提高 25%', witch: '命中后额外提高 20% 暴击率，仅影响本套装' },
    apply({ gear, field, add }) {
      if (field('hit', '6 秒内普攻、重击、战技或爆发已命中')) {
        add('atkPct', .25)
        const witch = studied(gear, field)
        if (witch !== false) add('cr', .20 * witch)
      }
    },
  },
  // 天之美赐
  '15045': {
    stat: ['er', .20],
    defaults: { witch: 1, skill: 1, hex: 1 },
    hints: {
      witch: '解锁四件套的元素增伤，仅影响本套装',
      skill: '自身元素伤害提高 20%',
      hex: '自身元素伤害加成从 20% 提高至 40%',
    },
    apply({ gear, character, field, add }) {
      if (studied(gear, field)) {
        const skill = field('skill', '20 秒内已施放战技')
        const hex = skill && field('hex', '魔导·秘仪生效')
        add(elementKeys[character.element]!, skill ? (hex ? .4 : .2) : 0)
      }
    },
  },
  // 影中沉凝的幻灭
  '15046': {
    stat: ['atkPct', .18],
    superconductHint: '影中沉凝的幻灭使暴击率提高 16%',
    fourBonus: [
      { keys: ['superconduct'], value: 80 },
      { keys: ['starSuperconduct'], value: 40 },
    ],
    apply({ scene, effects, name, rules }) {
      // Polestar is resolved after equipment, before the first hit.
      effects.push(() => scene.values.superconduct || rules.polestar != null ? { name, cr: .16 } : undefined)
    },
  },
  // 血红之证
  '15047': {
    stat: ['atkPct', .18],
    defaults: ({ character }) => ({ starSwirl: Number(supportsStellar(character.key, 'starSwirl')) }),
    hints: { starSwirl: '暴击率提高 16%' },
    apply({ gear, character, field, add, gains }) {
      const stellar = supportsStellar(character.key, 'starSwirl')
      const options = stellar ? { hint: '暴击率提高 16%，星扩散反应伤害提高 40%' } : {}
      if (field('starSwirl', '10 秒内已触发星扩散', 1, options)) {
        add('cr', .16)
        if (stellar) {
          const value = .4
          reaction(gear, ['starSwirl'], value)
          gains.push({ stat:'starSwirl', value })
        }
      }
    },
  },
  // 炉火融炼之心
  '15048': {
    stat: ['atkPct', .18],
    defaults: ({ character }) => ({ star: Number(supportsStellar(character.key)) }),
    hints: { star: '攻击力提高 12%' },
    apply({ gear, character, field, add, gains }) {
      const reactions = stellarByActor[character.key]
      const options = reactions ? { hint: '攻击力提高 12%，星烁反应伤害提高 50%' } : {}
      if (field('star', '12 秒内触发星烁或造成星烁伤害', 1, options)) {
        add('atkPct', .12)
        if (reactions) {
          const value = .5
          reaction(gear, reactions, value)
          gains.push({ stat:'stellar', value })
        }
      }
    },
  },
  // 肇史之遗
  '15049': {
    stat: ['atkPct', .18],
    controlElement: 'cryo',
    defaults: { spark: 1 },
    hints: { spark: '冰元素伤害的暴击率提高 20%' },
    apply({ build, character, scene, effects, name, field, gains }) {
      // Wind skills may convert to Cryo. The final list of hits determines
      // visibility after resolving actor choices, constellations and allies.
      if (scene.fullBuffs && character.element !== '冰' && character.element !== '风') return
      if (scene.fullBuffs && character.key === '10000047' && scene.values['actor.burstElement'] !== 4 &&
        !(build.ascension >= 1 && scene.values['actor.skillElement'] === 4)) return
      const stellar = supportsStellar(character.key)
      const options = stellar ? { hint: '冰伤暴击率提高 20%，冰元素星烁伤害的暴击率再提高 20%' } : {}
      if (field('spark', '持有星火', 1, options)) {
        const cryoCr = .2, starCryoCr = .4
        effects.push(hit => hit.element === 'cryo' ? { name, cr: hit.stellar ? starCryoCr : cryoCr } : undefined)
        gains.push({ stat:'cryoCr', value:cryoCr })
        if (stellar) gains.push({ stat:'starCryoCr', value:starCryoCr })
      }
    },
  },
  // 遥天奉翠华引
  '15050': {
    stat: ['er', .20],
    fourBonus: [{ keys: ['skill', 'burst'], value: 25 }],
  },
}

import { supportsStellar } from '../config/stellar.ts'
import type { GearRule } from './gear-source.ts'

// Every line is one triggered effect, not an assumed number of activations per rotation.
const pickup: GearRule = ({ ctx, a, heal }) => heal(ctx.panel.hp * a / 100, '获得元素晶球或元素微粒，按自身生命上限的 ' + a + '% 回复')
const defeat: GearRule = ({ ctx, a, heal }) => heal(ctx.panel.hp * a / 100, '击败敌人，按自身生命上限的 ' + a + '% 回复')
const attackHeal: GearRule = ({ ctx, b, heal }) => heal(ctx.panel.atk * b / 100, '祟灵释放时按攻击力的 ' + b + '% 回复，每 8 秒至多一次')
const favonius: GearRule = ({ ctx, a, b, energy, fmt }) => {
  energy(6 * ctx.panel.er, '暴击后有 ' + a + '% 概率产球，冷却 ' + b + ' 秒。按装备者在场收取全部白色微粒，6 × 充能效率 ' +
    fmt(ctx.panel.er * 100) + '%。不按触发概率折算。', '在场接球回能')
}
const sacrificial: GearRule = ({ a, b, buff }) => buff('reset', '战技重置概率', a, '战技造成伤害后，重置战技冷却时间，每 ' + b + ' 秒至多一次。')
const shield: GearRule = ({ a, buff }) => buff('strength', '自身护盾强效', a, '仅提高装备者持有护盾时的实际吸收量，已计入护盾计算。')
const endurance: GearRule = ({ b, get, energy }) => {
  const layers = get('layers')
  energy(layers * b, '施放战技或爆发消耗 ' + layers + ' 枚坚忍标记，每枚恢复 ' + b + ' 点，2 秒后结算。', '消耗标记回能')
}
const craft: GearRule = ({ b, energy }) => {
  energy(b * 3, '战技命中时先流失至多 3 点能量，随后每 2 秒恢复 ' + b + ' 点，持续 6 秒。此处显示 3 次回复总量，未扣除流失。', '6 秒回能')
}
const forest: GearRule = ({ a, buff, get }) => buff('em', '拾取者精通', a * get('leaf'), '拾取种识之叶后持续 12 秒，重复拾取不叠加。', '点')
const sharedAtk: GearRule = ({ ctx, a, buff, fmt }) => {
  const em = ctx.weaponSource?.conversionStats.em ?? ctx.panel.em
  buff('atk', '队友攻击力', em * a / 100 * .3, '按转化前精通 ' + fmt(em) + ' × ' + a + '% 的 30% 提供给其他队友。', '点')
}

// Refinement parameters are one-based in the in-game text (a, b, c …).
export const weaponSupportRules: Record<number, GearRule> = {
  11303: pickup, 14303: pickup, 12303: defeat, 15303: defeat,
  11401: favonius, 12401: favonius, 13407: favonius, 14401: favonius, 15401: favonius,
  11403: sacrificial, 12403: sacrificial, 14403: sacrificial, 15403: sacrificial,
  11504: shield, 12504: shield, 13504: shield, 14504: shield,
  11417: forest, 12417: forest,
  11419: attackHeal, 11421: attackHeal,
  11427: endurance, 12427: endurance,
  12414: craft, 13414: craft,
  12415: sharedAtk, 14416: sharedAtk,
  11409({ ctx, b, heal }) {
    heal(ctx.panel.atk * b / 100, '普攻或重击暴击时，按攻击力的 ' + b + '% 回复，每 5 秒至多一次')
  },
  11414({ a, field, energy }) {
    const n = field('seeds', '施放爆发消耗的胤种', '每次施放战技获得 1 枚，爆发后每枚恢复 ' + a + ' 点能量', 3, '枚')
    energy(n * a, '施放爆发 2 秒后，消耗 ' + n + ' 枚胤种，每枚恢复 ' + a + ' 点。', '胤种回能')
  },
  11418({ ctx, a, buff, fmt }) {
    const em = ctx.weaponSource?.conversionStats.em ?? ctx.panel.em
    buff('er', '队友充能效率', em * a * .3, '基于转化前精通 ' + fmt(em) + ' × ' + a + '%，其他队友获得该提升的 30%。')
  },
  11501({ ctx, b, heal }) {
    heal(ctx.panel.atk * b / 100, '受伤时按攻击力的 ' + b + '% 回复，每 15 秒至多一次')
  },
  11502({ c, buff, get }) {
    buff('speed', '攻击速度', c * get('burst'), '施放爆发后持续 12 秒。')
  },
  11503({ b, c, buff, get }) {
    const active = get('song')
    buff('attacks', '全队普攻、重击、下落增伤', b * active, '抗争之歌生效后持续 12 秒，同类乐章效果不叠加。')
    buff('atk', '全队攻击力', c * active, '抗争之歌生效后持续 12 秒，同类乐章效果不叠加。')
  },
  11511({ ctx, c, buff, get, fmt }) {
    const hp = ctx.weaponSource?.conversionStats.hp ?? ctx.panel.hp
    buff('em', '全队元素精通', get('layers') === 3 ? hp * c / 100 : 0,
      '宏大诗篇达到 3 层或刷新满层时，按生命上限 ' + fmt(hp) + ' 的 ' + c + '% 提高，持续 20 秒。', '点')
  },
  11516({ ctx, c, d, buff, get, fmt }) {
    const def = ctx.weaponSource?.conversionStats.def ?? ctx.panel.def
    buff('element', '全队元素增伤', get('layers') === 2 ? Math.min(d, def * c / 1000) : 0,
      '荣花之歌满 2 层，按防御力 ' + fmt(def) + ' 每千点提高 ' + c + '%，上限 ' + d + '%。')
  },
  11518({ c, buff, get }) {
    buff('atk', '场上队友攻击力', c * get('blade') * (1 + get('hex') * .75),
      '白昼之刃使除装备者外的场上角色攻击力提高 ' + c + '%，魔导·秘仪使该增益额外提高 75%，持续 3 秒。')
  },
  11520({ ctx, c, get, energy }) {
    if (supportsStellar(ctx.key)) energy(get('layers') === 3 ? c : 0, '湖色的哀告满 3 层时，触发星烁反应或造成星烁伤害，每 3.5 秒至多一次。')
  },
  11521({ ctx, b, c, get, energy }) {
    if (['10000005','10000007'].includes(ctx.profile.character.id)) {
      // R1 contains the duration as a parameter, R2–5 use a different source layout.
      energy(get('hit') * (ctx.build.refinement === 1 ? c : b), '旅行者命中敌人后恢复能量，每 5 秒至多一次。')
    }
  },
  11522({ ctx, c, field, energy }) {
    const active = !ctx.scene.values.backstage && field('harvest', '本次获得丰获之风', '施放战技或爆发轮换至丰获之风，恢复 ' + c + ' 点能量')
    energy(active ? c : 0, '轮换至丰获之风时触发，每 4 秒至多一次，退场后重置。')
  },
  12402({ ctx, a, b, row, fmt }) {
    const base = ctx.panel.hp * a / 100
    row('base', '基础吸收量', 'shield', base, '受到伤害时生成护盾，吸收量为生命上限的 ' + a + '%，持续 10 秒，每 ' + b + ' 秒至多一次。')
    row('shield', '实际吸收量', 'shield', base * (1 + ctx.shieldBonus), '装备者持有时，基础吸收量 ' + fmt(base) + ' ×（1 + 护盾强效 ' + fmt(ctx.shieldBonus * 100) + '%）。')
  },
  12409({ b, get, buff }) {
    buff('taken', '受到伤害提高', get('layers') * b, '每层受到的伤害提高 ' + b + '%，最多 5 层，受伤后减少 1 层。')
  },
  12432({ a, energy, get }) {
    energy(a * get('reaction'), '触发感电、绽放、结晶或对应月曜反应时恢复。')
  },
  12502({ b, buff, get }) {
    buff('atk', '全队攻击力', b * get('wolf'), '命中生命值低于 30% 的敌人后持续 12 秒。')
  },
  12503({ b, c, buff, get }) {
    const active = get('song')
    buff('speed', '全队普攻速度', active * b, '揭旗之歌生效后持续 12 秒，同类乐章效果不叠加。')
    buff('atk', '全队攻击力', active * c, '揭旗之歌生效后持续 12 秒，同类乐章效果不叠加。')
  },
  12515({ buff }) { buff('speed', '攻击速度', 10, '装备后常驻提高攻击速度。') },
  12517({ b, d, buff, get }) {
    const state = get('oath')
    buff('star', '场上星超导增伤', state ? b + (state === 2 ? d : 0) : 0, '触发侍者的律准后提高 ' + b + '%，强化后再提高 ' + d + '%。')
  },
  13417({ a, buff, get }) { buff('atk', '拾取者攻击力', a * get('leaf'), '拾取苏生之叶后持续 12 秒。') },
  13425({ a, energy }) { energy(a, '装备者受到治疗时恢复能量，每 10 秒至多一次。') },
  13426({ a, energy }) { energy(a, '装备者进行治疗时恢复能量，每 10 秒至多一次。') },
  13435({ b, energy, get }) { energy(b * get('reaction'), '触发冰或水相关反应时，恢复其他队员的能量，不含装备者。', '每名队友回能') },
  13436({ a, energy }) { energy(a, '触发任意元素反应时恢复能量，每 9 秒至多一次。星烁开关只影响攻击力。') },
  13502({ b, buff }) { buff('speed', '普攻速度', b, '装备后常驻提高普通攻击速度。') },
  13513({ c, energy, get }) { energy(get('layers') === 2 ? c : 0, '燃烧增益叠满 2 层或刷新满层时，每 12 秒至多一次。') },
  13515({ ctx, b, field, buff }) {
    // Its 20 s party buff can outlast the initial personal ATK buff.
    // Receiving another character's shield is insufficient to trigger it.
    if (!['10000030', '10000050', '10000064', '10000072', '10000116'].includes(ctx.key)) return
    const active = field('shield', '流电圣敕已生效', '施放战技或爆发后创造护盾，全队月感电伤害提高 ' + b + '%')
    buff('lunar', '全队月感电增伤', b * active, '施放战技或爆发后 20 秒内创造护盾，全队月感电增伤持续 20 秒。')
  },
  13516({ c, energy, get }) { energy(c * get('lunar'), '触发月感电时恢复能量，每 14 秒至多一次。') },
  14302({ a, buff }) { buff('atk', '接替角色攻击力', a, '主动切换角色后，仅接替角色获得加成，持续 10 秒，每 20 秒至多一次。') },
  14406({ ctx, a, b, energy, heal, row }) {
    energy(3 * a, '施放爆发后每 2 秒为装备者恢复 ' + a + ' 点，6 秒共 3 次。', '6 秒自身回能')
    heal(ctx.panel.hp * b * 3 / 100, '施放爆发后每 2 秒回复自身生命上限的 ' + b + '%，6 秒共 3 次', '6 秒自身回复')
    const shared = ctx.controls.some(c => c.key === 'artifact.14004.cast' && c.value) ? .2 : 0
    row('allyHeal', '队友 6 秒回复比例', 'heal', b * 3 * (1 + ctx.healBonus + shared),
      '每 2 秒回复各队友生命上限的 ' + b + '%，共 3 次。计入施法者治疗加成及全队受治疗加成，不含队友个人受治疗加成。', '%')
  },
  14414({ a, buff, get }) {
    buff('element', '反应元素增伤', a * get('reaction'), '触发雷相关反应时，提高参与反应的对应元素角色的元素伤害，持续 6 秒。')
  },
  14505({ a, energy, get }) { energy(a * get('jade'), '施放爆发或创造护盾后，定土玉圭每 2.5 秒恢复一次能量。') },
  14506({ a, buff, energy }) {
    buff('healing', '治疗加成', a, '装备后常驻，已计入治疗量。')
    energy(.6, '施放爆发后 12 秒内普攻命中，每 0.1 秒至多一次。', '普攻命中回能')
  },
  14511({ c, buff }) { buff('em', '队友元素精通', c, '附近其他角色获得，不含装备者，可与多件同名武器叠加。', '点') },
  14512({ a, buff }) { buff('speed', '普攻速度', a, '装备后常驻提高普通攻击速度。') },
  14513({ e, buff, get }) { buff('speed', '攻击速度', get('layers') === 3 ? e : 0, '生命值变化增益达到 3 层时生效。') },
  14514({ c, energy, get }) { energy(get('layers') === 3 ? c : 0, '生命值变化增益达到 3 层或刷新满层时，每 12 秒至多一次。') },
  14515({ a, b, energy, buff, get }) {
    buff('plunge', '全队下落攻击增伤', a * get('plunge'), '装备者下落攻击命中后持续 20 秒。')
    energy(b, '任意队员下落攻击命中时，装备者恢复能量，每 0.7 秒至多一次。')
  },
  14517({ b, buff, get }) { buff('active', '场上角色增伤', b * get('mirror'), '创造护盾后照夜之镜生效，持续 15 秒。') },
  14520({ c, d, e, buff, get }) {
    const active = get('north') && get('moon')
    const note = '终北圣言与朔月诗篇同时生效时提高全队对应反应伤害。'
    buff('bloom', '全队绽放增伤', c * active, note)
    buff('cores', '全队超绽放、烈绽放增伤', d * active, note)
    buff('lunarBloom', '全队月绽放增伤', e * active, note)
  },
  14522({ b, energy, get }) { energy(b * get('lunar'), '触发月曜反应或造成月曜伤害，每 18 秒至多一次。') },
  14523({ ctx, b, c, d, energy, buff, get, fmt }) {
    const atk = ctx.weaponSource?.conversionStats.atk ?? ctx.panel.atk
    const active = get('light')
    const bonus = active * Math.min(c, atk * b / 1000)
    buff('active', '场上角色增伤', bonus, '先导之光按攻击力 ' + fmt(atk) + ' 每千点提高 ' + b + '%，上限 ' + c + '%。')
    if (ctx.controls.some(v => v.key === 'weapon.14523.hex')) {
      buff('hex', '后台魔导角色增伤', bonus * .5 * get('hex'), '魔导·秘仪生效时，获得先导之光 50% 的伤害加成。')
    }
    energy(d * active, '创造护盾后恢复能量，每 14 秒至多一次。')
  },
  14524({ ctx, a, c, d, buff, get, fmt }) {
    const src = ctx.weaponSource
    // A backstage wielder does not receive its own grant. Rebuild only the
    // original weapon input in this case, never an actor's later HP changes.
    const hp = src?.conversionStats.hp ?? (src ? src.input.hp + (src.bonuses.hp ?? 0) +
      ctx.base.hp * (src.input.hpPct + (src.bonuses.hpPct ?? 0)) : ctx.panel.hp)
    const factor = get('layers') * (1 + get('freeze') * .75)
    buff('healing', '治疗加成', a, '装备后常驻，已计入治疗量。')
    buff('active', '场上角色攻击力', factor * Math.min(d, Math.max(0, hp - 40000) * c / 1000),
      '生命上限 ' + fmt(hp) + ' 超过 40,000 的部分，每千点每层提高 ' + c + '%，每层上限 ' + d + '%。冻结或星扩散后效果额外提高 75%。')
  },
  15407({ b, buff, get }) { buff('speed', '普攻速度', b * get('layers', 'compound'), '普攻或重击命中后每层提高 ' + b + '%，最多 4 层。') },
  15437({ b, buff, field }) {
    buff('star', '全队星烁增伤', b * field('venom', '蛇信的死毒已生效', '纯净者的圣咏满 3 层，全队星烁反应伤害提高 ' + b + '%'),
      '战技或爆发命中累计 3 层纯净者的圣咏，持续 12 秒。')
  },
  15503({ b, c, buff, get }) {
    const active = get('elegy')
    buff('em', '全队元素精通', b * active, '别离之歌生效后持续 12 秒，同类乐章效果不叠加。', '点')
    buff('atk', '全队攻击力', c * active, '别离之歌生效后持续 12 秒，同类乐章效果不叠加。')
  },
  15516({ ctx, d, e, buff, field, get }) {
    const eligible = ctx.profile.character.element !== '岩' || get('favor')
    const active = eligible && field('cage', '霜妖精的报恩期间附近存在月笼', '提高其他队友的岩伤与月结晶伤害')
    const note = '战技或月结晶命中后 6 秒内，附近存在月笼时提高其他队员伤害。'
    buff('geo', '队友岩元素增伤', active ? d : 0, note)
    buff('lunar', '队友月结晶增伤', active ? e : 0, note)
  },
  15517({ ctx, energy }) {
    if (supportsStellar(ctx.key)) energy(10, '触发星烁反应或造成星烁伤害，每 18 秒至多一次。')
  },
}

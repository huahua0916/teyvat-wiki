import type { SupportContext, SupportRow } from './types.ts'
import { A, E, Q, coefficients, number, pct, plus, scale, team, type Amount, type Output } from './sustain-math.ts'

type HealOptions = {
  action?: SupportRow['action']
  main?: boolean
  note?: string
  other?: boolean
  incoming?: number
  debt?: number
}

/** Amounts are per trigger and per recipient. Use the current character for
 * incoming bonuses, except for effects which explicitly exclude the caster.
 * No damage multipliers or enemy stats are part of this calculation. */
export function healing(ctx: SupportContext, emit: Output) {
  const { stat, formula, get, field, gain } = coefficients(ctx)
  const { ascension: a, constellation: c } = ctx.build
  const { hp, em } = ctx.panel
  const Ehp = (ratio: number, flat?: number) => formula(E, 'hp', ratio, flat)
  const Qhp = (ratio: number, flat?: number) => formula(Q, 'hp', ratio, flat)
  const Eatk = (ratio: number, flat: number) => formula(E, 'atk', ratio, flat)
  const Qatk = (ratio: number, flat: number) => formula(Q, 'atk', ratio, flat)
  function heal(group: SupportRow['group'], id: string, label: string, src: Amount, opts: HealOptions = {}) {
    const shared = opts.other && ctx.controls.some(c=>c.key === 'artifact.14004.cast' && c.value) ? .2 : 0
    const incoming = opts.incoming ?? (opts.other ? shared : ctx.incoming)
    const value = src.amount * (1 + ctx.healBonus + incoming)
    const target = opts.other ? '队友仅计全队受治疗加成 ' + pct(incoming) : '按本人受治疗加成 ' + pct(incoming)
    const note = (opts.note ?? '') + src.detail + '。治疗加成 ' + pct(ctx.healBonus) + '，' + target + '。'
    const base = { group, action: opts.action, kind: 'heal' as const }
    emit({ ...base, id:'sustain.' + id, label, value, main:opts.main, note:note + (opts.debt ? '此处为抵扣生命之契前的治疗量。' : '') })
    if (opts.debt != null) emit({ ...base, id:'sustain.' + id + '.net', label:'抵扣生命之契后回复', value:Math.max(0, value - opts.debt), main:true,
      note:note + '治疗量 ' + number(value) + ' 先抵扣生命之契 ' + number(opts.debt) + '，余量用于回复自身生命值。' })
  }
  function revive(group: SupportRow['group'], id: string, label: string, value: number) {
    emit({ group, id: 'sustain.' + id, label, kind:'heal', unit:'%', value, note:'按复苏目标自身生命上限的 ' + value + '% 恢复，不使用施放者的生命值。' })
  }

  switch (ctx.key) {
    case '10000005-风':
    case '10000007-风':
      if (a >= 4) heal(E, 'secondWind', '复苏之风 · 每秒回复', stat('hp', .02), { note:'风涡剑击败敌人后持续 5 秒。' })
      break
    case '10000005-水':
    case '10000007-水':
      if (a >= 1) {
        heal(E, 'droplet', '源水之滴 · 每枚回复', stat('hp', .07), { note:'长按水纹剑产生，每次战技至多 4 枚。' })
        if (c >= 6) heal(E, 'dropletParty', '六命 · 最低生命角色治疗', stat('hp', .06), { note:'按旅行者自身为队伍中生命比例最低的角色计算。' })
      }
      if ((ctx.scene.values['party.travelerUnlocked'] ?? ctx.scene.partyTraits?.travelerUnlocked) === 1)
        heal(A, 'prison', '水狱 · 重击回复', stat('hp', .25), { action:'charged', note:'生命值低于 50% 时命中敌人，每 15 秒一次。' })
      break
    case '10000003':
      if (a >= 1) heal(A, 'breeze', '顺风而行 · 普攻治疗', stat('atk', .15), { note:'普攻命中有 50% 几率触发，按全队每人一次计。' })
      heal(Q, 'dandelion', '领域发动 · 全队每人治疗', Qatk(3, 4), { main:true })
      heal(Q, 'dandelionTick', '领域内每秒治疗', Qatk(5, 6), { main:true })
      break
    case '10000014': {
      const song = Ehp(3, 4)
      heal(E, 'melody', '普攻命中 · 每人治疗', song, { main:true, note:'歌声之环持续期间，每次命中。' })
      heal(E, 'melodyCharge', '重击命中 · 每人治疗', scale(song, 4, '重击'))
      heal(E, 'melodyTick', '歌声之环 · 单次治疗', Ehp(1, 2), { main:true, note:'持续治疗场上角色。' })
      heal(Q, 'miracle', '闪耀奇迹♪ · 每人治疗', Qhp(1, 2), { main:true })
      if (c >= 6) revive(Q, 'miracleRevive', '六命 · 复苏生命比例', 100)
      break
    }
    case '10000015':
      if (a >= 1) heal(E, 'coldBlood', '冷血之剑 · 单次回复', stat('atk', .15), { note:'霜袭每命中一个目标，凯亚回复一次。' })
      break
    case '10000025':
      if (a >= 1) heal(E, 'rainSword', '雨帘剑 · 每柄治疗', stat('hp', .06), { note:'雨帘剑受击破碎或到期时，治疗当前场上角色。' })
      break
    case '10000030':
      if (c >= 6) {
        const hit = field('jadeDamage', '六命 · 玉璋护盾单次承伤', '伤害的 40% 转为治疗，最多回复持盾角色生命上限的 8%，按钟离自身持盾计算', 100000, 10000, '点')
        const amount = gain('jadeDamage', '基础治疗量', Math.min(hit * .4, hp * .08), hp * .08, '生命上限 ' + number(hp), true)
        heal(E, 'jadeHeal', '六命 · 玉璋护盾治疗', {
          amount, detail:'受击 ' + hit + ' × 40%，上限为生命上限的 8%（' + number(hp * .08) + '）',
        })
      }
      break
    case '10000031':
      if (c >= 4) heal(Q, 'night', '四命 · 爆发结束回复', stat('hp', .2))
      break
    case '10000032':
      heal(Q, 'voyage', '美妙旅程 · 每秒治疗', Qhp(2, 3), { main:true, note:'领域内生命值不高于 70% 的场上角色。' })
      break
    case '10000034': {
      const chance = c >= 1 && get('sweeping') ? 1 : ctx.param(E, 3)
      heal(E, 'breastplateHeal', '护心铠 · 单次治疗', formula(E,'def',2,8), { main:true, note:'普攻或重击命中触发概率 ' + pct(chance) + '，按全队每人一次计。' })
      break
    }
    case '10000035':
      heal(E, 'frostHit', '普攻或重击 · 每人治疗', Eatk(1,2), { note:'寒病鬼差持续期间，七七普攻或重击命中。' })
      heal(E, 'frostTick', '寒病鬼差 · 单次治疗', Eatk(3,4), { main:true, note:'持续治疗场上角色。' })
      heal(Q, 'talisman', '度厄真符 · 单次治疗', Qatk(1,2), { main:true, note:'命中带有度厄真符的敌人时为攻击者恢复生命。' })
      if (c >= 4) heal(Q, 'talismanExtra', '四命 · 额外治疗', stat('atk', 1.8), { note:'触发度厄真符时，额外治疗生命比例最低的角色。' })
      if (c >= 6) revive(Q, 'talismanRevive', '六命 · 复苏生命比例', 50)
      break
    case '10000039':
      heal(Q, 'mix', '最烈特调 · 单次治疗', Qhp(3, 4), { main:true, note:'持续治疗领域内角色。' + (c >= 6 && !get('mix') ? '生命值不高于 50%，已计入六命受治疗加成 30%。' : '') })
      break
    case '10000046':
      heal(Q, 'spirit', '安神秘法 · 每个目标回复', Qhp(get('low') ? 4 : 3), { main:true,
        note:'命中时生命值' + (get('low') ? '不高于' : '高于') + ' 50%，最多对 5 个目标生效。' })
      break
    case '10000053': {
      if (a >= 1) heal(E, 'swirl', '扩散 · 每人治疗', stat('em', 1.2, 300), { note:'早柚在场上触发扩散或星扩散。' })
      heal(Q, 'mujina', '施放时 · 每人治疗', Qatk(3, 2), { main:true })
      let tick = Qatk(6, 5)
      if (c >= 6) tick = plus(tick, Math.min(em * 3, 6000), '六命每点精通提高 3 点，最多 6,000 点')
      heal(Q, 'mujinaTick', '不倒貉貉 · 单次治疗', tick, { main:true, note:c ? '一命解除了生命比例限制。' : '附近有敌人时，生命值不高于 70% 才会触发。' })
      if (a >= 4) heal(Q, 'mujinaOther', '不倒貉貉 · 附近队友治疗', scale(tick, .2, '其他场上角色'), { other:true })
      break
    }
    case '10000054': {
      const jelly = Ehp(1, 2), robe = Qhp(2, 3)
      heal(E, 'jellyfish', '化海月 · 单次治疗', jelly, { main:true, note:'治疗周围的当前场上角色。' })
      heal(Q, 'garment', '羽衣命中 · 每人治疗', robe, { note:'仪来羽衣期间，普通攻击或重击命中时触发。' })
      if (c >= 2) {
        heal(E, 'jellyfishLow', '二命 · 化海月低血量治疗', plus(jelly, hp * .045, '生命上限的 4.5%'), { note:'目标生命值不高于 50%。' })
        heal(Q, 'garmentLow', '二命 · 羽衣低血量治疗', plus(robe, hp * .006, '生命上限的 0.6%'), { note:'目标生命值不高于 50%。' })
      }
      break
    }
    case '10000055':
      if (c >= 4 && team(ctx).elements.includes('岩')) heal(Q, 'banner', '四命 · 大将威仪治疗', stat('def', .5), { main:true, note:'队伍至少两名岩元素角色，难破或摧碎下每 1.5 秒治疗场上角色。' })
      break
    case '10000065': {
      let ring = Ehp(2, 3)
      if (a >= 4) ring = plus(ring, em * .75, '安心之所 · 精通的 75%')
      heal(E, 'ring', '越祓草轮 · 单次治疗', ring, { main:true, note:'每 1.5 秒治疗场上角色。' })
      break
    }
    case '10000068': {
      const jinni = Qhp(2, 3)
      heal(Q, 'jinni', '灯中幽精 · 单次治疗', jinni, { main:true, note:'持续为相连的角色回复生命。' })
      if (c >= 4) heal(Q, 'jinniLow', '四命 · 低血量治疗', jinni, { incoming:ctx.incoming + .5, note:'相连角色生命值低于 50%，受治疗加成提高 50%。' })
      if (c >= 6) heal(E, 'jinniHit', '六命 · 普攻每人治疗', stat('hp', .04), { note:'施放战技后的普攻命中，每 0.1 秒至多一次。' })
      break
    }
    case '10000077':
      heal(E, 'radish', '白玉萝卜 · 单次治疗', Ehp(2, 3), { main:true })
      heal(Q, 'radishParty', '桂子仙机 · 每人治疗', Qhp(2, 3), { main:true, note:'爆发期间每枚白玉萝卜炸裂。' })
      if (a >= 4) heal(E, 'radishTick', '推己及人 · 每秒治疗', stat('hp', .008), { note:'战技或爆发的白玉萝卜炸裂后持续 5 秒。' })
      if (c >= 6) heal(E, 'megaRadish', '六命 · 超厉害大萝卜治疗', stat('hp', .075))
      break
    case '10000079':
      if (a >= 4) {
        heal(E, 'sincerity', '崇诚之真 · 首次回复', stat('hp', .2), { note:'自身生命值低于 40% 时触发，每 20 秒一次。' })
        heal(E, 'sincerityTick', '崇诚之真 · 持续回复', stat('hp', .06), { note:'每 2 秒回复一次，持续 10 秒。' })
      }
      if (c >= 4) heal(Q, 'fist', '四命 · 命中回复', stat('hp', .025), { note:'炽鬃拳或焚落踢命中时，每 0.2 秒至多一次。' })
      break
    case '10000080':
      heal(Q, 'skyfeather', '施放时 · 每人治疗', Qhp(2, 1), { main:true })
      heal(Q, 'eagle', '鹰翎 · 单次治疗', Qhp(4, 3), { main:true, note:'当前场上角色普通攻击命中。' })
      break
    case '10000081':
      if (a >= 1) heal(E, 'core', '草原核命中回复', stat('em', 3), { main:true, note:'含超绽放和烈绽放命中自身，每 0.5 秒至多一次。' })
      break
    case '10000082': {
      const spirit = Ehp(2, 3)
      heal(E, 'spiritReturn', '游丝徵灵 · 每人治疗', spirit, { main:true, note:'游丝徵灵返回时，为全队恢复生命。' })
      heal(Q, 'pulseHeal', '无郤气护盾 · 单次治疗', Qhp(5, 6), { main:true, note:'护盾刷新、结束或破碎时治疗场上角色。' })
      if (c >= 2) heal(E, 'spiritCut', '二命 · 游丝徵灵·切治疗', scale(spirit, .2, '游丝徵灵·切'))
      break
    }
    case '10000083':
      heal(E, 'feint', '谜影突刺命中回复', Ehp(4))
      break
    case '10000084': {
      const n = get('props')
      const v = Ehp(3)
      heal(E, 'props', '隐具余数消耗回复', { amount:v.amount * n, detail:v.detail + ' × ' + n + ' 层' })
      break
    }
    case '10000086':
      if (a >= 1) heal(A, 'rebuke', '凌跃拳 · 命中回复', stat('hp', c >= 4 ? .5 : .3), { action:'charged', note:'获得恩典之诫后，强化重击命中。' })
      break
    case '10000087':
      heal(A, 'sourcewater', '源水之滴 · 每枚回复', formula(A, 'hp', 7), { action:'charged', note:'重击蓄力时，每吸收一枚源水之滴。' })
      break
    case '10000088':
      heal(Q, 'photo', '施放时 · 每人治疗', Qatk(1, 2), { main:true })
      heal(Q, 'camera', '相机 · 单次治疗', Qatk(4, 5), { main:true, note:'持续治疗临事场域内的场上角色。' })
      if (c >= 1) heal(Q, 'verify', '一命 · 核实治疗', stat('atk', .8), { note:'每 2 秒治疗一次，持续 6 秒。' })
      if (c >= 6) heal(Q, 'photoFollow', '六命 · 协同治疗', stat('atk', .42), { note:'场上角色的普攻或重击命中聚焦目标，每 6 秒一次。' })
      break
    case '10000089':
      heal(E, 'singer', '芒性 · 众水的歌者治疗', Ehp(9, 10), { main:true, note:'芒性沙龙每次治疗场上角色，受治疗加成随气氛值变化。' })
      if (a >= 1) heal(E, 'waltz', '停不了的圆舞 · 单次治疗', stat('hp', .02), { note:'他人治疗溢出后，每 2 秒一次，按芙宁娜自身为受治疗对象。' })
      if (c >= 6) heal(E, 'salon', '六命 · 荒性每秒治疗', stat('hp', .04), { note:'万众瞩目期间，荒性攻击命中后治疗全队，按每人计。' })
      break
    case '10000090':
      heal(E, 'interdiction', '近迫式急促拦射 · 治疗', Ehp(5, 6), { main:true, note:'射击后持续 12 秒，按场上角色每次治疗计。' })
      if (c >= 6) heal(E, 'interdictionEnd', '六命 · 结束时每人治疗', stat('hp', .1))
      break
    case '10000092':
      heal(Q, 'dance', '舞兽态势 · 回复', Qhp(2))
      if (a >= 1) heal(E, 'ascent', '舞起升平 · 单次回复', stat('hp', .015), { note:'踏云献瑞命中后每 0.2 秒回复一次，持续 0.8 秒。' })
      if (c >= 1) heal(Q, 'reunion', '一命 · 会合回复', stat('hp', .15))
      break
    case '10000093':
      heal(Q, 'crane', '施放时 · 每人治疗', Qatk(4, 3), { main:true })
      heal(Q, 'starwicker', '竹星 · 每人单次治疗', Qatk(6, 5), { main:true })
      if (c >= 4) for (const [i, ratio] of [.5, .8, 1.5].entries())
        heal(E, 'skyladder.' + i, '四命 · 步天梯 ' + (i + 1) + ' 次治疗', stat('atk', ratio), { note:'闲云冲击波命中时治疗全队，每 5 秒一次，按每人计。' })
      break
    case '10000095': {
      const water = Ehp(2, 3)
      for (const [i, name] of ['原尺寸', '蓄力一级', '蓄力二级'].entries())
        heal(E, 'bounce.' + i, name + ' · 弹跳治疗', i ? scale(water, 1 + i * .05, name) : water,
          { main:i === 2, other:true, note:'按该尺寸每名队友一次计算，不治疗希格雯。' })
      heal(E, 'bounceEnd', '弹跳结束 · 自身回复', Ehp(4), { main:true })
      break
    }
    case '10000096': {
      const debt = hp * get('bond') / 100
      const value = plus(formula(Q, 'atk', 4), debt * ctx.param(Q, 3), '生命之契 ' + number(debt) + ' × ' + pct(ctx.param(Q, 3)))
      heal(Q, 'moon', '厄月将升 · 治疗量', value, { debt })
      break
    }
    case '10000098': {
      const ratio = get('bond'), debt = hp * ratio / 100
      const factor = !ratio ? 0 : ctx.param(E, ratio < 100 ? 6 : 8)
      heal(E, 'impale', '贯夜 · 治疗量', { amount:debt * factor, detail:'战技 Lv.' + ctx.build.talents.skill + '，生命之契 ' + number(debt) + ' × ' + pct(factor) }, { debt })
      break
    }
    case '10000103':
      if (team(ctx).elements.filter(v => ['火','水','冰','雷'].includes(v)).length >= 2)
        heal(Q, 'revelry', '欢兴律动 · 单次治疗', formula(Q,'def',2,3), { main:true, note:'源音采样中至少两枚转化，改为治疗场上角色。' })
      if (c >= 6) heal(E, 'blessing', '六命 · 永夜的祝福治疗', stat('def', 1.2), { note:'每 1.5 秒治疗全队，按每人计。' })
      break
    case '10000109': {
      const snack = formula(Q, 'em', 3, 7)
      const note = c >= 4 ? '四命拾取时同时造成伤害与治疗。' : '拾取者生命不高于 70% 时。'
      heal(Q, 'snack', '点心 · 队友拾取治疗', snack, { main:true, note, other:true })
      heal(Q, 'snackSelf', '点心 · 自身拾取治疗', scale(snack, 2, '瑞希拾取'), { note })
      if (c >= 4) heal(Q, 'snackExtra', '四命 · 额外治疗', stat('em', 2.66), { note:'另一个生命值较低的角色。' })
      break
    }
    case '10000112': {
      heal(Q, 'cook', '花刀技法 · 每人治疗', Qatk(2, 3), { main:true })
      if (a >= 1) {
        const food = stat('atk', 1.3824)
        heal(Q, 'diet', '康复食疗 · 每秒治疗', food, { main:true })
        if (c >= 4) heal(Q, 'dietCrit', '四命 · 食疗强化治疗', scale(food, 2, '强化'), { note:'概率 ' + pct(Math.min(1, Math.max(0, ctx.panel.cr))) + '，每轮最多 7 次。' })
      }
      break
    }
    case '10000113':
      heal(E, 'tonic', '秘药弹命中 · 每人治疗', formula(E,'em',2,3), { main:true })
      break
    case '10000115':
      if (c >= 6) revive(Q, 'favorRevive', '六命 · 复苏生命比例', 100)
      break
    case '10000119':
      if (c >= 1) for (const slot of [E, Q] as const) heal(slot, 'thread.' + slot, '一命 · 月绽放治疗', stat('em',5), { main:slot === E, note:'施放战技或爆发获得生之纺线，触发月绽放后至多每 1.9 秒一次。' })
      break
    case '10000124': {
      const { elements, fullMoon } = team(ctx)
      const recorded = ['火','水','雷','冰'].map(el => ({ el, n:elements.filter(v=>v===el).length }))
        .filter(v=>v.n).sort((x,y)=>y.n-x.n).slice(0,c >= 2 && fullMoon ? 2 : 1)
      const enhance = (v:Amount) => a >= 1 && recorded.some(row=>row.el === '水') ? scale(v, 1.2, '索酬的巧计 · 水') : v
      heal(Q, 'coordinator', '协调器 · 单次治疗', enhance(Qatk(4, 5)), { main:true })
      heal(Q, 'coordinatorLow', '最低生命角色额外治疗', enhance(Qatk(6, 7)))
      break
    }
    case '10000130':
      heal(Q, 'lumi', '首次治疗 · 每人', formula(Q, 'def', 2, 1), { main:true })
      heal(Q, 'lumiTick', '场上角色 · 单次治疗', formula(Q, 'def', 4, 3), { main:true })
      break
    case '10000140': {
      const song = Ehp(6, 5)
      heal(E, 'song', '遥久之歌 · 单次治疗', song, { main:true, note:'每 1.5 秒治疗当前场上角色。' })
      if (c >= 4) heal(E, 'songLow', '四命 · 低血量治疗', scale(song, 1.5, '本次治疗量'), { note:'受治疗角色生命值低于 40% 时，不产生新的生命上限层数。' })
      break
    }
    case '10000148':
      if (a >= 1) heal(Q, 'tugarin', '图加林 · 单次治疗', stat('atk', 1.2), { main:true, note:'图加林攻击时治疗场上角色。' })
      if (c >= 4) heal(Q, 'tugarinLow', '四命 · 最低生命额外治疗', stat('atk', .6))
  }
}

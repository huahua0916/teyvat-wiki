import type { SupportContext, SupportRow } from './types.ts'
import { E, Q, coefficients, number, pct, plus, scale, team, type Amount, type Output } from './sustain-math.ts'

type Options = {
  main?: boolean
  strength?: number
  teamOnly?: boolean
  note?: string
  base?: boolean
  geo?: boolean
  element?: string
  secondary?: boolean
}

/** A shield is created once. Equipment strength is a property of the character
 * taking the hit and is not baked into that shield's base HP or its stack cap.
 * Unless the effect is explicitly party-only, use the wearer as the recipient. */
export function shields(ctx: SupportContext, emit: Output) {
  const { stat, formula, field, get, gain } = coefficients(ctx)
  const { ascension: a, constellation: c } = ctx.build
  function shield(group: SupportRow['group'], id: string, label: string, src: Amount, opts: Options = {}) {
    const { geo, main, teamOnly, element, secondary, strength = 0 } = opts
    const teamStrength = teamOnly
      ? ctx.effects.reduce((total, e) => total + (e.team ? (e.other['护盾强效'] ?? 0) / 100 : 0), 0)
        + (ctx.controls.some(c=>c.key === 'artifact.15017.active' && c.value) ? .30 : 0)
      : 0
    const bonus = (teamOnly ? teamStrength : ctx.shieldBonus) + strength
    const actor = teamOnly ? '队友持盾，未计队友装备' : '按本人持盾'
    const value = src.amount * (1 + bonus) * (geo ? 1.5 : 1)
    const origin = src.detail + '。' + (opts.note ?? '')
    const effect = actor + '，护盾强效 ' + pct(bonus)
    const add = (suffix: string, name: string, v: number, note: string, primary = false) =>
      emit({ group, id: 'sustain.' + id + suffix, label: name, value: v, note: origin + note, kind: 'shield', main: primary })
    if (opts.base) add('.base', label + ' · 基础吸收量', src.amount, '未计护盾强效与吸收效率。')
    add('', label + (opts.base ? ' · 实际吸收量' : ''), value, effect + (geo ? '，所有元素与物理吸收效率 150%。'
      : '，按通用伤害计算。' + (element ? '对' + element + '伤可吸收 ' + number(value * 2.5) + ' 点。' : '')), main)
    if (element && !secondary) {
      add('.element', label + ' · 对' + element + '伤', value * 2.5, effect + '，对' + element + '伤吸收效率 250%。')
    }
  }
  const skill = (s: 'hp'|'em'|'atk'|'def', ratio: number, flat: number) => formula(E, s, ratio, flat)
  switch (ctx.key) {
    case '10000005-水':
    case '10000007-水':
      if (c >= 4) shield(E, 'torrent', '四命 · 水纹护盾', stat('hp', .1), { element:'水', note:'施放水纹剑期间，露滴命中每 2 秒可补满或重建。' })
      break
    case '10000015':
      if (c >= 4) shield(E, 'frost', '四命 · 极寒的轻吻护盾', stat('hp', .3), { element:'冰', note:'生命值低于 20% 时触发，持续 20 秒。' })
      break
    case '10000024':
      shield(E, 'tide', '捉浪格挡吸收量', skill('hp', 1, 2), { element:'雷', main:true })
      if (c >= 1) shield(Q, 'sea', '一命 · 斫雷护盾', stat('hp', .16), { element:'雷' })
      break
    case '10000030': {
      const stacks = a >= 1 ? field('fortify', '悬岩宸断 · 坚璧层数', '玉璋护盾受到伤害后每层提升 5% 护盾强效，最多 5 层', 5, 5, '层') : 0
      const jade = skill('hp', 6, 5)
      const strength = gain('fortify', '玉璋护盾强效', .05 * stacks, .25)
      shield(E, 'jade', '玉璋护盾', jade, { geo:true, strength, main:true, base:true })
      if (c >= 2) shield(Q, 'jadeBurst', '二命 · 天星护盾', jade, { geo:true, teamOnly:true, note:'天星陨落时为附近场上角色赋予新的玉璋护盾。' })
      break
    }
    case '10000034':
      shield(E, 'breastplate', '护心铠', skill('def', 1, 7), { geo:true, main:true, base:true })
      if (a >= 1) shield(E, 'devotion', '全心全意 · 护盾吸收量', stat('def', 4), { geo:true, teamOnly:true, note:'诺艾尔在后台，当前角色生命值低于 30% 时触发。' })
      break
    case '10000039': {
      let paws = skill('hp', 2, 3)
      if (c >= 2) paws = scale(paws, 1.15, '二命')
      const hold = scale(paws, 1.75, '长按')
      shield(E, 'pawTap', '点按护盾吸收量', paws, { element:'冰', secondary:true })
      shield(E, 'pawHold', '长按护盾吸收量', hold, { element:'冰', main:true })
      if (c >= 2) {
        shield(E, 'pawAllyTap', '二命 · 点按队友护盾', scale(paws, .5, '队友'), { element:'冰', teamOnly:true, secondary:true })
        shield(E, 'pawAllyHold', '二命 · 长按队友护盾', scale(hold, .5, '队友'), { element:'冰', teamOnly:true, secondary:true })
      }
      break
    }
    case '10000044': {
      const tier = c >= 2 && get('shieldBurst') ? 3 : Math.min(3, Math.max(1, get('targets') + (a >= 1 ? 1 : 0)))
      for (let n = 1; n <= 3; n++) {
        shield(E, 'chord' + n, ['一级','二级','三级'][n - 1] + '护盾吸收量', skill('def', 2*n, 2*n + 1),
          { element:'火', secondary:n < 3, main:n === tier })
      }
      if (c >= 2) shield(Q, 'chordBurst', '二命 · 三级护盾', skill('def', 6, 7), { element:'火', secondary:true })
      break
    }
    case '10000048':
      if (c >= 4) shield(Q, 'seal', '四命 · 丹书金铁券护盾', stat('hp', .45), { element:'火', main:true })
      break
    case '10000050': {
      const strength = a >= 1 ? .05 * field('armorStacks', '甲衣交叠 · 叠加层数', '获取或刷新护盾时每层提升 5% 护盾强效，最多 5 层', 5, 5, '层') : 0
      gain('armorStacks', '烈烧佑命护盾强效', strength, .25)
      const opts = { element:'火', strength }
      shield(E, 'barrier', '烈烧佑命 · 单次吸收量', skill('hp', 2, 3), { ...opts, secondary:true, main:true })
      shield(E, 'barrierCap', '叠加吸收量上限', skill('hp', 5, 6), { ...opts, main:true })
      shield(Q, 'barrierTick', '炽火崩破 · 单次补盾', formula(Q, 'hp', 3, 4), { ...opts, secondary:true, note:'与战技护盾共用同一叠加上限。' })
      break
    }
    case '10000061': {
      const parcel = skill('hp', 2, 3)
      const cap = skill('hp', 4, 5)
      shield(E, 'parcel', '安全运输 · 单次吸收量', parcel, { element:'草', main:true, secondary:true })
      if (a >= 1) shield(E, 'padding', '加固包装 · 每层补盾', scale(parcel, .2, '每层'), { element:'草', secondary:true, note:'结束猫箱急件状态时叠加，至多 3 层，共用吸收量上限。' })
      shield(E, 'parcelCap', '叠加吸收量上限', cap, { element:'草', main:true })
      if (c >= 2) shield(E, 'parcelAlly', '二命 · 要件护盾', scale(cap, .4, '队友'), { element:'草', secondary:true, teamOnly:true })
      break
    }
    case '10000064':
      shield(E, 'opening', '旋云开相格挡吸收量', skill('hp', 1, 2), { geo:true, note:'蓄力期间生效。' })
      break
    case '10000072':
      shield(E, 'parry', '长按格挡吸收量', skill('hp', 1, 2), { element:'水' })
      break
    case '10000074': {
      let veil = skill('hp', 3, 4)
      if (c >= 1) veil = scale(veil, 1.2, '一命')
      const strength = a >= 1 ? .06 * field('sleep', '如光骤现 · 深眠层数', '每获得一枚晚星提升 6% 护盾强效，发射后层数保留到破盾', 4, 4, '层') : 0
      gain('sleep', '安眠帷幕护盾强效', strength, .24)
      shield(E, 'veil', '安眠帷幕', veil, { element:'冰', strength, main:true, base:true })
      if (c >= 1) shield(E, 'veilAlly', '一命 · 队友护盾', scale(veil, .35, '队友'), { element:'冰', teamOnly:true, secondary:true })
      break
    }
    case '10000082':
      shield(Q, 'pulse', '无郤气护盾吸收量', formula(Q, 'hp', 1, 2), { element:'草', main:true })
      if (c >= 6) shield(E, 'pulseSpirit', '六命 · 游丝徵灵护盾', formula(Q, 'hp', 1, 2), { element:'草', secondary:true })
      break
    case '10000095':
      if (c >= 2) for (const group of [E, Q] as const) shield(group, 'bubble.' + group, '二命 · 水球护盾', stat('hp', .3), { element:'水', secondary:true, note:'仅在施放期间生效。' })
      break
    case '10000107':
      shield(E, 'opal', '白曜护盾吸收量', skill('em', 2, 3), { element:'冰', main:true })
      break
    case '10000108': {
      const element = a >= 1 ? ['风','火','水','雷','冰'][get('shieldElement')] : '风'
      const silk = skill('atk', 2, 3)
      shield(E, 'silk', '凤缕护盾吸收量', silk, { element, main:true })
      if (c >= 2) shield(E, 'mend', '二命 · 普攻补盾上限', scale(silk, .4, '每次恢复'), { element, secondary:true, note:'每 2 秒一次，不超过初始盾量。' })
      break
    }
    case '10000115': {
      const strength = c >= 2 && field('renewal', '二命 · 消耗祝颂后 12 秒内', '重新唤出圣眷护盾后，护盾强效提升 25%') ? .25 : 0
      gain('renewal', '圣眷护盾强效', strength)
      shield(Q, 'favor', '圣眷护盾吸收量', formula(Q, 'hp', 3, 2), { strength, element:'水', main:true, note:'每次护盾破碎后消耗一层祝颂重建，不叠加。' })
      break
    }
    case '10000116':
      shield(E, 'carrier', '光流屏障吸收量', skill('atk', 2, 3), { element:'雷', main:true })
      if (c >= 2) shield(Q, 'carrierBurst', '二命 · 光流屏障', skill('atk', 2, 3), { element:'雷', secondary:true, teamOnly:true })
      break
    case '10000125':
      if (c >= 1 && team(ctx).fullMoon) shield(E, 'rain', '一命 · 月结晶雨海护盾', stat('hp', .12), { element:'水', note:'满辉时，月结晶触发引力干涉。' })
      break
    case '10000131':
      shield(E, 'light', '炽光护盾吸收量', skill('atk', 2, 3), { element:'火', main:true })
      break
    case '10000137': {
      let lightning = skill('atk', 2, 3)
      if (c >= 2) {
        const excess = field('impactOverflow', '二命 · 溢出冲击势能', '每点增加相当于 8% 攻击力的护盾吸收量，最多转化 20 点', 20, 20, '点')
        const increment = gain('impactOverflow', '基础吸收量', ctx.panel.atk * excess * .08, ctx.panel.atk * 1.6,
          '攻击力 ' + number(ctx.panel.atk), true)
        lightning = plus(lightning, increment, excess + ' 点溢出势能')
      }
      shield(E, 'charge', '蓄雷护盾吸收量', lightning, { element:'雷', main:true })
      break
    }
    case '10000147':
      shield(E, 'guard', '御卫护盾吸收量', skill('atk', 5, 6), { main:true, note:c >= 4 ? '护持之志和四命清扫者形态均可展开。' : '护持之志展开御卫护盾。' })
  }
}

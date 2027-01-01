import type { SupportContext, SupportRow } from './types.ts'
import { shields } from './sustain-shields.ts'
import { healing } from './sustain-healing.ts'
import { Q, coefficients } from './sustain-math.ts'

/** Receiving bonuses on the wearer are shared with gear heals. They do not
 * change the panel used by damage conversions such as Kokomi's burst. */
export function applySustainBonuses(ctx: SupportContext): void {
  const { ascension: a, constellation: c } = ctx.build
  const { get, field, gain } = coefficients(ctx)
  switch (ctx.key) {
    case '10000035':
      if (a >= 1 && field('longevity', '延命妙法 · 触发元素反应后', '寒病鬼差持续期间触发反应，受治疗加成提高 20%，持续 8 秒'))
        ctx.incoming += gain('longevity', '受治疗加成', .2)
      break
    case '10000039':
      if (c >= 6 && !get('mix')) ctx.incoming += .3
      break
    case '10000065':
      if (a >= 1 && field('ringLow', '治疗时生命值不高于 50%', '破笼之志提高 15% 治疗加成，按治疗时的生命比例判断'))
        ctx.healBonus += gain('ringLow', '治疗加成', .15)
      break
    case '10000081':
      if (c >= 1 && field('coreHeal', '一命 · 施放画则巧施后 3 秒内', '高门的谒礼使自身受治疗加成提高 25%'))
        ctx.incoming += gain('coreHeal', '受治疗加成', .25)
      break
    case '10000089':
      ctx.incoming += Math.min(get('fanfare'), ctx.param(Q, 4) + (c >= 1 ? 100 : 0)) * ctx.param(Q, 6)
      break
    case '10000092':
      if (a >= 4 && !get('healthy')) ctx.incoming += .2
      break
    case '10000095':
      if (a >= 4) {
        const debt = field('partyBond', '细致入微的诊疗 · 队伍生命之契', '每 1,000 点生命之契提高 3% 治疗量，10,000 点达到上限', 10000, 0, '点')
        ctx.healBonus += gain('partyBond', '治疗加成', Math.min(.3, debt * .00003), .3)
      }
      break
  }
}

export function sustain(ctx: SupportContext): SupportRow[] {
  const rows: SupportRow[] = []
  shields(ctx, row => rows.push(row))
  healing(ctx, row => rows.push(row))
  return rows
}

// Values here are four-piece effects only. Read a cap from the same
// function at the selector's limit, including the jumps at full stacks.
export const clamRate = .9
export const echoRate = .7
export const emblemLimit = 3
export const emblemBonus = (er: number) => Math.min(emblemLimit, er) * .25
export const flowerBase = { bloom: .4, lunarBloom: .1 }
export const glowBase = .1
export const stackEffects = {
  '15006': (n: number) => ({ pyro: .075 * n }),
  '15018': (n: number) => ({ atkPct: .09 * n, physical: n === 2 ? .25 : 0 }),
  '15021': (n: number) => ({ geo: .06 * n, defPct: .06 * n }),
  '15022': (heal: number) => ({ bubble: clamRate * heal }),
  '15023': (n: number) => ({ atkPct: .08 + .10 * n }),
  '15028': (n: number) => ({ bloom: .10 * n, lunarBloom: .025 * n }),
  '15029': (n: number) => ({ atkPct: [0, .07, .16, .25][n]!, hydro: [0, .04, .09, .15][n]! }),
  '15030': (n: number) => ({ skills: .08 * n }),
  '15031': (n: number) => ({ cr: .12 * n }),
  '15033': (heal: number) => ({ flat: .08 * heal }),
  '15035': (n: number) => ({ bonus: .18 * n }),
  '15036': (n: number) => ({ bonus: .10 * n }),
  '15039': (n: number) => ({ plunge: .15 * n }),
}
export const finaleBonuses = (normal: number, burst: number) => ({
  normal: normal * .6, burst: burst * .6,
})

// These controls have different save keys in the dedicated bow calculator.
export const fixedBuffs = {
  brave: {stat:'bonus',value:.30},
  berserker: {stat:'cr',value:.24},
  martial: {stat:'normalCharged',value:.25},
  instructor: {stat:'em',value:120},
  noblesse: {stat:'atkPct',value:.20},
  bloodstained: {stat:'charged',value:.50},
  petra: {stat:'cryo',value:.35},
  bolide: {stat:'normalCharged',value:.40},
  depth: {stat:'normalCharged',value:.30},
  tenacity: {stat:'atkPct',value:.20},
  shimenawa: {stat:'attacks',value:.50},
  desert: {stat:'attacks',value:.40},
  ptTroupe: {stat:'skill',value:.25},
  scroll: {stat:'cryo',value:.12},
  winds: {stat:'atkPct',value:.25},
  epochalSpark: {stat:'cryoCr',value:.20},
}

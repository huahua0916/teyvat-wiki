type Team = { same: number; other: number; chain: number };
type Bonus = { atkPct: number; em: number; charged: number; burst: number; speed: number; hand: number; stage: number }
type Context = { effect: Bonus; party: Team; rank: number; scale: number; natlanWearer: boolean }

export const bowTeamRules: Record<number, (ctx: Context) => void> = {
  15512({ effect, party, rank, scale }) {
    effect.hand = Math.min(3, party.same + 1);
    effect.stage = Math.min(3, party.other);
    effect.atkPct = effect.hand * .16 * scale;
    if (effect.stage) effect.speed = ([4, 7, 10][effect.stage - 1]! + 2 * (rank - 1)) / 100;
  },
  15435({ effect, party, scale }) {
    effect.em = 64 * scale * party.same;
    effect.atkPct = .12 * scale * party.other;
  },
  15514({ effect, party, scale }) {
    effect.charged = [0, .2, .48][Math.min(2, party.other)]! * scale;
    effect.burst = [0, .1, .24][Math.min(2, party.other)]! * scale;
  },
  15431({ effect, party, scale, natlanWearer }) {
    const count = party.chain + Number(natlanWearer);
    effect.atkPct = count * .048 * scale;
    if (count >= 3) effect.em = 24 * scale;
  },
}

export function bowPartyEffects(id: number, rank: number, party: Team, natlanWearer = false) {
  const scale = 1 + (rank - 1) * .25;
  const effect = { atkPct: 0, em: 0, charged: 0, burst: 0, speed: 0, hand: 0, stage: 0 };
  bowTeamRules[id]?.({ effect, party, rank, scale, natlanWearer });
  return effect;
}

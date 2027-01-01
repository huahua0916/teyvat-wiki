import { pilotConfigs } from './pilots/index.ts'
import { talentConfigs } from './talents/index.ts'
import { characterConfigs } from './characters/index.ts'
import { talentInfo } from '../basic.ts'

// Combat talent images are already in the damage data. Only the passive
// and constellation icons need separate references to the archive assets.
const actorPics: Record<string, string> = {
  dawn: 'burst', embers: 'Diluc_02', blade: 'Diluc_04', timed2: 'Diluc_03', timed3: 'Diluc_03',
  lifeline: 'Yelan_03', dice: 'burst', diceTime: 'Yelan_06', weakspot: 'normal',
  sweeping: 'burst', shieldEnd: 'Noel_03',
  marked: 'skill', marks: 'skill', palace: 'burst', catalyzed: 'Nahida_02', karmic: 'Nahida_04',
  eye: 'skill', resolve: 'burst', musou: 'Shougun_03',
  skillElement: 'Kazuha_05', burstElement: 'burst', field: 'Kazuha_02', swirl: 'Kazuha_06',
  crimson: 'Kazuha_04', hold: 'skill', height: 'skill',
  paramita: 'skill', low: 'Hutao_06', butterfly: 'Hutao_04',
}

const sustainIcons: Record<string, Record<string,string>> = {
  10000030: {fortify:'a1', jadeDamage:'c6'}, 10000035: {longevity:'a1'},
  10000050: {armorStacks:'a1'}, 10000065: {ringLow:'a1'}, 10000074: {sleep:'a1'},
  10000081: {coreHeal:'c1'}, 10000095: {partyBond:'a4'}, 10000115: {renewal:'c2'}, 10000137: {impactOverflow:'c2'},
}

export function conditionImage(actor:string,key:string):string {
  if (!key.startsWith('actor.')) return ''
  const talents = talentInfo(actor)
  if ((actor==='10000114' && key==='actor.wither') || (actor==='10000127' && key==='actor.song')) {
    return talents.burst.image
  }
  const source = sustainIcons[actor]?.[key.slice('actor.'.length)]
  if (source && talentConfigs[actor]?.icons[source]) return talentConfigs[actor]!.icons[source]!
  if (pilotConfigs[actor]) {
    const pic = actorPics[key.split('.')[1]!]
    if (!pic) return ''
    return pic==='normal'||pic==='skill'||pic==='burst'
      ? talents[pic].image : '/images/assets/UI_Talent_S_'+pic+'.png'
  }
  const rule = characterConfigs[actor]?.rules.find(r=>r.control?.key===key)
  if (!rule) return ''
  const icon = rule.gate && talentConfigs[actor]?.icons[rule.gate]
  if (icon) return icon
  // Prefer the source skill identified by the action. Never fall back to
  // a different avatar's passive because their control names happen to match.
  for (const e of rule.effects) {
    if ('group' in e && e.group) return talents[e.group].image
    if (!('target' in e)) continue
    for (const target of [e.target].flat()) {
      if (target==='burst'||target==='Q'||target.startsWith('burst.')) return talents.burst.image
      if (target==='skill'||target==='E'||target.startsWith('skill.')) return talents.skill.image
      if (target==='A'||target.startsWith('normal.')) return talents.normal.image
    }
  }
  return talents.skill.image
}

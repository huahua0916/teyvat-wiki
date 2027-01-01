import catalog from '../../../../data/catalog.json' with { type:'json' }
import { talentDefinitions } from '../../basic.ts'
import type { Element, Talent } from '../../contract.ts'
import type { CharacterConfig, FieldHint, RuleBook } from '../schema.ts'
import { talentConfigs } from '../talents/index.ts'
import { early } from './early.ts'
import { middle } from './middle.ts'
import { modern } from './modern.ts'
import { traveler } from './traveler.ts'

const elements: Record<string,Element> = {
  火:'pyro',水:'hydro',雷:'electro',冰:'cryo',风:'anemo',草:'dendro',岩:'geo',
}
const archive = new Map(catalog.entries.filter(c=>c.kind==='characters').map(c=>[c.id,c.element]))
const sheets:RuleBook = { ...early,...middle,...modern }
// Number of non-direct source labels resolved by named effects in each slot.
// A new row must surface in the UI and fail the audit until it is reviewed.
export const handled:Record<string,Partial<Record<Talent,number>>> = {
  20:{burst:1},22:{normal:1,burst:1},35:{burst:1},43:{burst:1},49:{skill:1},
  53:{skill:2},59:{burst:1},75:{skill:2},83:{burst:1},86:{skill:1},
  104:{skill:1,burst:1},113:{burst:1},119:{skill:1},120:{burst:4},122:{skill:3},
  124:{skill:1},125:{normal:1,skill:3},126:{skill:2,burst:1},128:{skill:8},
  130:{skill:2},131:{burst:1},132:{skill:1},133:{normal:2,skill:2,burst:2},
  136:{normal:1,skill:2},137:{normal:1},143:{skill:3,burst:1},147:{skill:2,burst:2},
  149:{skill:6,burst:6},150:{skill:3},风:{burst:1},冰:{burst:2},
}
const fields:Record<string,FieldHint> = {
  '10000125':{control:'halo',constellation:2,requiresFullMoon:true,hint:'满辉下二命皎辉的生命转化仅对场上角色生效'},
  '10000140':{control:'duet',constellation:2,hint:c=>c<6?'二命 · 黑与白的双音只提高场上角色的暴击伤害':''},
  '10000014':{control:'ring',constellation:2,hint:'歌声之环只提高场上角色的水元素伤害'},
  '10000022':{control:'hurricane',hint:'暴风之眼期间的扩散增伤只提高当前场上角色的伤害'},
  '10000038':{constellation:2,hint:'后台积满四层生灭计数时额外生成三朵生灭之花'},
  '10000041':{constellation:1,hint:'后台时一命反应加成提高至原本的 160%'},
  '10000032':{control:'inspire',hint:c=>'鼓舞领域只提高场上角色的攻击力'+(c>=6?'，六命还提供火附魔和火伤加成':'')},
  '10000063':{control:'divine',hint:(c,a)=>a>=1
    ? '神女遣灵真诀的冰伤'+(c>=2?'和二命冰元素暴伤':'')+'加成只对场上角色生效'
    : c>=2?'二命冰元素暴伤加成只对场上角色生效':''},
  '10000067':{constellation:1,hint:'柯莱在后台时一命提供 20% 元素充能效率'},
  '10000024':{control:'stellar',constellation:6,hint:'辉映·星超导只提高场上角色的元素精通'},
  '10000039':{control:'mix',constellation:6,hint:'最烈特调只提高场上角色的元素精通'},
  草:{control:'lotusLight',ascension:1,hint:'莲光遍照只提高场上角色的元素精通'},
  火:{control:'nightsoul',constellation:1,hint:'夜魂加持的一命增伤要求旅行者在场'},
  冰:{control:'iceHit',constellation:2,hint:'冰晶命中后的精通加成仅对场上角色生效'},
}
const byKey = {...traveler, ...Object.fromEntries(Object.entries(sheets).map(([id,rules])=>[String(10000000+Number(id)),rules]))}
export const characterConfigs:Readonly<Record<string,CharacterConfig>> = Object.freeze(Object.fromEntries(
  Object.entries(byKey).map(([key,rules])=>{
    const {name,boosts} = talentConfigs[key]!
    const [id,variant] = key.split('-')
    const element = elements[variant ?? archive.get(id!)!]!
    const {hits,notes} = talentDefinitions(key,handled[variant ?? Number(id)-10000000])
    const party = {
      field:fields[variant ?? key],
      witch:[20,22,29,31,38,41,43,123,129,131,132].includes(Number(id)-10000000),
      // Only offer the team selector for talents with different Nascent and
      // Ascendant effects. Ineffa grants a level but her own hits use neither.
      moon:[119,120,121,122,124,125,126,127,130].includes(Number(id)-10000000),
    }
    return [key,{ key,name,element,boosts,hits,rules,party,notes }]
  }),
))

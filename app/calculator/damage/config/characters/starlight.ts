import { display,
  E,active,chargedAction,choice,field,flat,gate,gated,hide,mod,multi,note,optional,passive,polestar,independentPolestar,inPolarField,scale,
  shred,stacks,stat,stellarStrike,talent,toggle,unlock,when,
  type Amount,type Condition,type Effect,type State,
} from '../schema.ts'
import type { Talent } from '../../contract.ts'

const swirl = (s:State) => s.get('radiance')===2
const activeStar = (s:State) => !!s.get('radiance')
const conduct = (s:State) => s.get('radiance')===1
const glow = (hint:string) => choice('radiance','辉映·星烁',hint,['未触发','星超导','星扩散'],0)
const zone = active(conduct,polestar())
const blessing = passive('星耀祝礼',mod('stellar','baseBonus',scale('atk',.00007,.14)))
// The inactive alternative of an explicitly stellar finisher is superconduct.
// A different element changes the formula and the talent parameter, not just
// the color. Ordinary hits replaced by a stellar hit are removed separately.
function pair(group:Talent,id:string,label:string,first:Amount,second:Amount):Effect[] {
  return [
    when(s=>!swirl(s),stellarStrike(group+'.'+id,label,group,'starSuperconduct','cryo',first)),
    when(swirl,stellarStrike(group+'.'+id,label,group,'starSwirl','cryo',second)),
  ]
}
function rates(group:Talent,id:string,label:string,first:number,second=first+1) {
  return pair(group,id,label,talent(group,first),talent(group,second))
}

export const mizuki:Condition[] = [
  active(s=>!!s.get('dream')&&!!(s.get('next')||s.get('mark')),optional('radiance','辉映·星扩散',c=>'星扩散后 8 秒内，廓然梦生额外造成星扩散伤害'+(c>=1?'，一命追加攻击改为星扩散':''),
    when(s=>!!s.get('next'),stellarStrike('skill.dream','廓然梦生 · 星扩散','skill','starSwirl','anemo',10,'em')),
    when(s=>!!s.get('mark'),hide('skill.c1')),
    when(s=>!!s.get('mark'),stellarStrike('skill.moon','二十三夜待 · 星扩散','skill','starSwirl','anemo',4,'em')),
    mod('starSwirl','reactionBonus',s=>s.panel.em*s.param('skill',6)/100),
    gate('c6',mod('starSwirl','cr',.10)),gate('c6',mod('starSwirl','cd',.20)))),
]

const beam = (s:State) => s.get('power')<100&&!s.get('overheated')
export const sandrone:Condition[] = [
  glow('第二枚棱晶弹、冷凝射线和聚能光束转为对应星烁伤害'),...independentPolestar(),
  active(s=>!activeStar(s),passive('普通棱晶弹',note('未进入辉映时不触发棱晶弹星超导或星扩散，两枚均为普通冰伤。'))),
  active(activeStar,passive('辉映 · 棱晶弹',hide(['normal.5','burst.2']),
    ...rates('skill','prism','第二枚棱晶弹',2,4),...rates('burst','focus','负温聚能光束',3,6),
    when(s=>s.a>=1&&s.get('power')>50,display(multi('skill.prism',4),'第二枚棱晶弹原伤害提升',undefined,'power')))),
  active(s=>activeStar(s)&&beam(s),passive('辉映 · 解算模式',...rates('normal','beamStar','冷凝射线',6,11).map(chargedAction))),
  active(activeStar,unlock('a1',stacks('tactics','改进战术','每层提高负温聚能光束原本伤害的 10%，爆发清空层数',10,
    multi('burst.focus',s=>1+s.n*.1)))),
  active(s=>activeStar(s)&&beam(s),unlock('c2',stacks('rays','二命 · 发射冷凝射线次数','基础提高射线暴伤 40%，每次再提高 20%',3,
    mod(['normal.beamStar','normal.beam'],'cd',s=>.4+s.n*.2)))),
  active(activeStar,unlock('c4',toggle('resonance','四命 · 星烁反应命中','每 4 秒至多一次对应星烁协同攻击',
    ...pair('skill','assist','四命 · 棱晶谐振炮',1.25,1.875)))),
  active(beam,gated('c6','六命 · 第三次冷凝射线',
    when(s=>!activeStar(s),{type:'strike',id:'normal.beam',label:'六命 · 集束型冷凝射线',group:'normal',kind:'charged',stat:'atk',element:'cryo',amount:1}),
    when(conduct,chargedAction(stellarStrike('normal.beam','六命 · 集束型冷凝射线','normal','starSuperconduct','cryo',.8))),
    when(swirl,chargedAction(stellarStrike('normal.beam','六命 · 集束型冷凝射线','normal','starSwirl','cryo',1.2))),
    when(s=>activeStar(s),mod('normal.beam','cd',s=>.4+s.get('rays')*.2)))),
  blessing,active(beam,gated('c1','一命 · 解算模式',mod('stellar','reactionBonus',.3))),
  gated('c6','六命 · 星烁擢升',mod('stellar','elevate',.2)),
]

const core = (s:State) => s.get('core')
const beacons = (s:State) => s.get('beacons')||s.get('beaconsC1')
// https://library.keqingmains.com/characters/electro/mitya — both an
// overflowing beacon and the final detonation deal Stellar-Conduct DMG.
export const mitya:Condition[] = [
  toggle('radiance','处于极星辉域',c=>'强化星超导，降低敌人物抗 40%'+(c>=2?'。二命时，炉心在场可降低敌人雷抗和冰抗':''),gate('c2',shred('cryo',s=>core(s)?.2:0)),
    gate('c2',shred('electro',s=>core(s)?.2:0))),zone,
  active(s=>core(s)===1&&beacons(s)>0,passive('炉心引爆',
    when(s=>beacons(s)===(s.c?5:4),stellarStrike('skill.overflow','稳态炉心 · 满额后消耗信标','skill','starSuperconduct','electro',talent('skill',4),'em')),
    stellarStrike('skill.detonate','稳态炉心 · 引爆','skill','starSuperconduct','electro',s=>s.param('skill',5)*beacons(s),'em'))),
  active(s=>core(s)===2&&beacons(s)>0,passive('长按聚爆',
    chargedAction(stellarStrike('normal.detonate','递变聚爆 · 消耗信标','normal','starSuperconduct','electro',talent('normal',10),'em')))),
  active(s=>!!core(s),unlock('c4',optional('fifth','四命 · 累计消耗满 5 枚信标','额外造成 300% 精通的星超导伤害',
    stellarStrike('skill.fifth','四命 · 炉心追击','skill','starSuperconduct','electro',3,'em')))),
  passive('极密协议',mod('stellar','baseBonus',scale('em',.00028,.14))),
  gated('c6','六命 · 星超导强化',mod('stellar','elevate',.2),
    when(s=>core(s)===1,multi(['skill.overflow','skill.detonate','skill.fifth'],1.15))),
]

const third = (s:State) => s.get('tier')===2
export const vesna:Condition[] = [
  active(activeStar,passive('辉映 · 灵剑',
    stellarStrike('burst.spirit','灵剑','burst','starSwirl','anemo',talent('burst',2)),
    when(s=>s.get('tier')===1,stellarStrike('skill.second','二阶灵剑','skill','starSwirl','anemo',talent('skill',5))),
    when(third,stellarStrike('skill.third','三阶灵剑','skill','starSwirl','anemo',talent('skill',7))),
    when(third,stellarStrike('skill.last','三阶灵剑 · 最终段','skill','starSwirl','anemo',talent('skill',9))),
    when(s=>!!s.get('shift'),stellarStrike('skill.starShift','变移 · 灵剑','skill','starSwirl','anemo',2)),
    when(s=>s.c>=1&&!!s.get('gale'),display(mod('stellar','reactionBonus',.2),'星烁反应增伤',undefined,'gale')),
    gate('a1',display(multi('stellar',s=>1+.1*s.get('order')),'灵剑增伤',.6,'order')),gate('c6',mod('stellar','elevate',.2)))),
  blessing,
]

const guard = (s:State) => s.get('attendant')===1
const sweep = (s:State) => s.get('attendant')===2
// https://alioth.wiki/gi/char/147 — 100 涤尘的心意, mutually exclusive forms.
export const danika:Condition[] = [
  toggle('radiance','辉映·星超导','辉映时，爆发第一段与第五段追加星超导伤害'),...independentPolestar(),
  active(s=>!!s.get('anchor'),unlock('a1',toggle('near','目标在定锚附近','雷抗降低 15%，辉映时冰雷抗性各降低 30%',
    shred('electro',s=>inPolarField(s)?.3:.15),shred('cryo',s=>inPolarField(s)?.3:0)))),
  active(s=>!!s.get('anchor'),choice('attendant','涤尘的心意满 100 点','切上场施放护持之志，在场时施放荡除之志，形态互斥',
    ['未施放','御前护卫','清扫者'],1,
    when(guard,stellarStrike('skill.guard','护持之志','skill','starSuperconduct','electro',talent('skill',2))),
    when(sweep,stellarStrike('skill.sweep','荡除之志','skill','starSuperconduct','electro',talent('skill',3))),
    when(s=>guard(s)&&s.a>=4,stat('atkPct',.2)))),
  active(activeStar,passive('净世卫仪',stellarStrike('burst.first','第一段追加','burst','starSuperconduct','electro',talent('burst',2)),
    stellarStrike('burst.last','第五段追加','burst','starSuperconduct','electro',talent('burst',5)))),
  active(s=>inPolarField(s)&&!!s.get('attendant'),toggle('oath','侍者形态 · 爆发后 20 秒内','护卫提高攻击力，清扫者提高荡除之志伤害',
    when(guard,display(stat('atk',s=>Math.min(s.panel.atk*s.param('burst',6),s.param('burst',7))*(s.c>=1?2:1)),'攻击力',s=>s.param('burst',7)*(s.c>=1?2:1),undefined,
      {stat:'atk',full:s=>s.param('burst',7)/s.param('burst',6)})),
    when(sweep,display(mod('skill.sweep','reactionBonus',s=>s.param('burst',8)*(s.c>=1?2.2:1)),'荡除之志星超导增伤')))),
  active(sweep,unlock('c2',optional('decree','二命 · 清扫御令','入战护持之志后 6 秒内施放的荡除之志造成原本 150% 的伤害',multi('skill.sweep',1.5)))),
  active(s=>!!s.get('anchor'),unlock('c2',toggle('prayer','二命 · 祝歌仍有剩余','星超导追加 80% 攻击力，清扫者消耗两层时改为 500%',flat('starSuperconduct',s=>s.panel.atk*(sweep(s)?5:.8))))),
  active(s=>!!s.get('anchor'),gated('c6','六命 · 准雷定锚',
    display(mod('starSuperconduct','elevate',.15),'星超导伤害擢升',undefined,'anchor'),
    when(guard,display(mod('starSuperconduct','reactionBonus',scale('atk',.0001,.4)),'御前护卫星超导增伤',undefined,'attendant')),
    display(mod('skill.sweep','cr',scale('atk',.00005,.1)),'荡除之志暴击率',undefined,'attendant'),
    display(mod('skill.sweep','cd',scale('atk',.0005,1)),'荡除之志暴击伤害',undefined,'attendant'))),
  blessing,
]

const glory = (s:State) => !!s.get('grace')
const release = (s:State) => !!s.get('release')
export const anastasia:Condition[] = [
  glow('辉映时圣冕第二击或每段枪击末击转为星烁伤害。未辉映时，爆发自带的星超导仍生效'),...independentPolestar(s=>s.a>=4?1:0),
  active(activeStar,passive('辉映·星烁',hide([E(6),E(8)]))),
  active(s=>activeStar(s)&&glory(s),passive('圣佑之枪',
    ...[0,1,2,3,4].flatMap(i=>rates('skill','spear'+(i+1),'圣佑之枪 · 第 '+(i+1)+' 段末击',11+i*2)))),
  active(s=>!glory(s)&&activeStar(s),passive('苍星圣冕',...rates('skill','crown','苍星圣冕 · 第二击',4))),
  active(s=>!glory(s),toggle('domain','致新世界持续期间','星烁反应伤害提高，苍星圣冕追加一次对应星烁伤害',
    ...rates('burst','crown','苍星圣冕 · 额外攻击',3))),
  active(glory,passive('永夜将明',...rates('burst','night','永夜将明',7))),
  choice('release','封存进度','仅解封后可施放凯旋或裁灭，按加护选择其一',['封存中','已解封'],1,
    when(s=>!release(s),hide('burst.9'))),
  active(s=>!glory(s)&&release(s),passive('苍星圣敕·凯旋',...rates('burst','triumph','解封 · 凯旋',5))),
  active(s=>glory(s)&&release(s),passive('苍星圣敕·裁灭',
    ...[0,1,2].flatMap(i=>rates('burst','sentence'+(i+1),'裁灭 · 第 '+(i+1)+' 段追加',10+i*2)))),
  active(s=>s.c>=6&&!glory(s),toggle('switch','六命 · 下一次角色切换上场','触发一次原本 200% 的凯旋，每 15 秒至多一次',
    ...rates('burst','c6','六命 · 凯旋',5),multi('burst.c6',2))),
  active(s=>s.c>=6&&glory(s),toggle('cast','六命 · 下一次点按战技','触发一次原本 250% 的裁灭第三段，每 15 秒至多一次',
    ...rates('burst','c6','六命 · 裁灭第三段',14),multi('burst.c6',2.5))),
  passive('极星圣裁',when(s=>!!s.get('domain'),display(mod('stellar','reactionBonus',talent('burst',2)),'星烁反应增伤',undefined,'domain'))),
  gated('a4','未挽的悼亡',multi('starSwirl',1.1)),
  gated('c2','二命 · 加护',when(s=>!glory(s),mod('stellar','cd',.5)),when(glory,multi('stellar',1.3)),mod('stellar','elevate',.05)),
  gated('c6','六命 · 星烁擢升',mod('stellar','elevate',s=>glory(s)?.2:.1)),
  blessing,
]

// The linked keyword https://alioth.wiki/gi/char/150 distinguishes the extra
// steps after 破晓终奏 from the ordinary alternating dance, and defines 华彩.
const hasDanceHit = (s:State) => !!(s.get('duet') || s.get('assist'))
export const odetta:Condition[] = [
  glow('共舞结束的星烁伤害按辉映类型结算，无辉映时为星超导'),...independentPolestar(),
  active(s=>!!s.get('duet'),passive('破晓终奏',...rates('skill','finale','共舞结束',3))),
  active(s=>!!s.get('duet')&&activeStar(s),passive('独舞倒影',...rates('skill','feather','拂羽舞步 · 追加',6),
    ...rates('skill','wing','旋翼舞步 · 追加',9))),
  active(s=>!!s.get('duet'),gated('c1','共舞结束',...pair('skill','c1','一命 · 共舞结束追加',3,4.5))),
  active(s=>s.scene.values['actor.polarField']!=null,unlock('c2',toggle('reflection','二命 · 辉映时独舞倒影在场',
    '附近敌人的冰抗降低 20%，星超导时还降低雷抗，星扩散时还降低风抗'))),
  active(s=>s.scene.values['actor.polarField']==null?activeStar(s):!!s.get('reflection'),
    gated('c2','二命 · 独舞倒影',display(shred('cryo',.2),'冰抗',undefined,'reflection'),
      when(conduct,display(shred('electro',.2),'雷抗',undefined,'reflection')),
      when(swirl,display(shred('anemo',.2),'风抗',undefined,'reflection')))),
  unlock('c4',toggle('assist','四命 · 队伍星烁反应命中','每 3.5 秒至多追加一次星烁协同攻击',
    ...pair('skill','c4','四命 · 协同攻击',.66,.99))),
  active(hasDanceHit,toggle('dream','雪鹄之梦生效','爆发后 20 秒内，提高自身星烁反应伤害',mod('stellar','reactionBonus',talent('burst',3)))),
  active(s=>s.c===0&&hasDanceHit(s),unlock('a1',stacks('shine','华彩','每层提高星烁伤害 15%，召唤倒影时获得四层',4))),
  active(s=>s.c>=2||s.c===1&&hasDanceHit(s),unlock('a1',stacks('shineC1','一命 · 华彩',c=>'每层提高星烁伤害 15%'+(c>=2?'，二命每层另提高 7% 攻击力':''),6))),
  gated('a1','获选者的春祭',
    display(mod('stellar','reactionBonus',s=>(s.get('shine')+s.get('shineC1'))*.15),'星烁增伤',s=>s.c?.9:.6,['shine','shineC1']),
    gate('c2',display(stat('atkPct',s=>s.get('shineC1')*.07),'攻击力',.42,'shineC1'))),
  gated('a4','赤忱者的悲歌',multi('stellar',s=>1+Math.max(0,Math.min(.3,(s.panel.atk-1000)*.00015)))),
  gated('c6','六命 · 华彩擢升',mod('stellar','elevate',s=>s.get('shineC1')?.45:.2)),
  blessing,
]

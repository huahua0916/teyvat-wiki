import { anastasia, danika, mitya, odetta, sandrone, vesna } from './starlight.ts'
import { points } from './modern-common.ts'
import { display,
  A,E,Q,active,bonus,choice,field,flat,gate,gated,hide,infuse,mod,multi,note,optional,passive,
  per,polestar,scale,select,shred,stacks,stat,strike,talent,toggle,unlock,when,
  type RuleBook,type State,
} from '../schema.ts'

const overheated = (s:State) => s.get('power')>=100||s.get('power')>=50&&!!s.get('overheated')
const core = (s:State) => s.get('core')
const beacons = (s:State) => s.get('beacons')||s.get('beaconsC1')
const mortar = (s:State) => s.get('impact')||s.get('impactC4')
// These supports can enter a teammate's field without dealing a direct
// Stellar hit. Keep their ordinary solo setup until the field is selected.
const allyField = (hint:string) => [
  optional('polarField','处于极星辉域','敌人物抗降低 40%。'+hint),
  active(s=>!!s.get('polarField'),polestar()),
]
const gale = (s:State) => !!s.get('gale')
const frost = (s:State) => 1+s.team.filter(el=>el==='冰'||el==='风').length
const spirit = [E(4),E(6),E(8),Q(1),'skill.spirit'] as const
const third = (s:State) => s.get('tier')===2
const glory = (s:State) => s.get('grace')===1
const honor = (s:State) => {
  const party = s.team.length+1
  const sealed = s.get('sealed')
  return (s.c>=4?1.3:1)*party/(party-sealed)
}

export const stellar:RuleBook = {
  133: [
    points('power','解算功率','超过 50 点时，辉映的第二枚棱晶弹造成原本 4 倍伤害',100,50),
    active(s=>s.get('power')>=50&&s.get('power')<100,optional('overheated','仍处于功率过载','已达到过 100 点且尚未回落至 50 点以下')),
    passive('解算模式',when(overheated,hide([A(4),A(5)])),when(s=>!overheated(s),hide(A(7)))),
    ...sandrone,
  ],
  136: [
    choice('cast','律定·变量侦测','按施放方式切换战技初击倍率',['短按','长按'],0,select([E(1),E(2)])),
    choice('core','侦测炉心状态','影响当前面板，稳态与过载专属攻击按各自状态计算',['离场','稳态','过载'],1,
      when(s=>s.n!==1,hide(E(3))),gate('c1',stat('cd',s=>s.n?.4:0)),gate('c2',stat('em',s=>[0,123,234][s.n]!))),
    // Carry limit at C0: https://gamewith.net/genshin-impact/article/show/76475
    active(s=>!!core(s)&&!s.c,stacks('beacons','持有递变信标','稳态每枚提高 30 点精通，过载至少一枚可施放递变聚爆',4)),
    active(s=>!!core(s),unlock('c1',stacks('beaconsC1','一命 · 持有递变信标','信标上限增加至五枚，稳态每枚提高 30 点精通',5))),
    passive('递变信标',
      when(s=>s.a>=1&&core(s)===1,display(stat('em',s=>beacons(s)*30),'精通',s=>s.c?150:120,['beacons','beaconsC1'])),
      when(s=>core(s)===2&&!!beacons(s),hide(A(4))),
      when(s=>core(s)!==2||!beacons(s),hide(A(9)))),
    unlock('a4',stacks('created','15 秒内创造递变信标次数','每次提高 5% 暴击率，最多四层',4,display(stat('cr',per(.05)),'暴击率',.2))),
    ...mitya,
    active(s=>core(s)===1,gated('c6','六命 · 稳态炉心',multi(E(3),1.15))),
    active(s=>core(s)===2,gated('c6','六命 · 过载',note('消耗信标时有 34% 概率补充一枚，不影响单次倍率。'))),
  ],
  137: [
    // Impact Momentum and Direct-Fire Mortar:
    // https://library.keqingmains.com/characters/electro/valeriy
    active(s=>s.c<4,points('impact','重击前冲击势能','达到 40 点切换抵近轰击并消耗全部势能',100,100)),
    unlock('c4',points('impactC4','四命 · 重击前冲击势能','势能上限提高至 130 点，达到 40 点切换抵近轰击',130,130)),
    active(s=>mortar(s)>=40,passive('臼炮直射',hide(A(4)),
      strike('normal.mortar','臼炮直射·抵近轰击','normal','electro',talent('normal',5),'atk','charged'))),
    ...allyField('进入辉映后，攻斥指令只强化星超导，不再提高普通雷伤'),
    active(s=>mortar(s)>=40&&!s.get('polarField'),toggle('directive','抵近轰击后的攻斥指令','指令仍有剩余时，提高后续战技和爆发的雷伤',
      flat(['E','Q'],s=>s.panel.atk*(s.param('normal',7)+(s.a>=4?mortar(s)*.003:0))))),
    unlock('c2',toggle('fort','二命 · 战技后 18 秒内','元素精通提高 100 点',stat('em',100))),
    gated('c6','六命 · 抵近轰击与雷霰重弹',bonus(['normal.mortar',Q(2)],1)),
    unlock('c6',toggle('shell','六命 · 抵近轰击或雷霰重弹命中后','目标受到的雷伤暴击率提高 10%，额外暴伤只适用于星超导',mod('electro','cr',.1))),
  ],
  140: [
    toggle('song','遥久之歌',c=>'施放战技后，按爆发等级提高爆发伤害'+(c>=6?'，六命再提高水伤和冰伤 60%':''),bonus('Q',talent('burst',2)),gate('c6',bonus(['hydro','cryo'],.6))),
    toggle('horn','战技初击或角笛命中后 6 秒内','按战技等级降低目标的水抗和冰抗',
      shred('hydro',talent('skill',8)),shred('cryo',talent('skill',8))),
    unlock('c4',stacks('heals','四命 · 治疗生命值不低于 40% 的角色','每次提高生命上限 20%，持续 6 秒',3,stat('hpPct',per(.2)))),
    unlock('c1',toggle('healed','一命 · 遥久之歌治疗后 5 秒内','攻击力提高生命上限的 0.8%',stat('atk',scale('hp',.008)))),
    // https://alioth.wiki/gi/char/140 — 领唱 and 重唱 share an HP threshold.
    unlock('a4',toggle('chorus','领唱或重唱仍有剩余，流荡风旋未生效','生命上限超过 40,000 的部分，每 1,000 点为水伤和冰伤附加 140 点，最多 3,500 点',
      display(flat(['hydro','cryo'],scale('hp',.14,3500,40000)),'水冰伤害附加值'))),
    unlock('c2',choice('duet','二命 · 唤春角笛攻击后 5 秒内',c=>(c<6?'仅在场时，':'')+'无风旋时水冰暴伤提高 50%。风旋生效时改为星扩散暴伤提高 60%，本角色单人伤害不适用',
      ['未命中','无风旋','风旋生效'],1,when(s=>s.n===1&&(s.c>=6||!s.scene.values.backstage),mod(['hydro','cryo'],'cd',.5)))),
  ],
  143: [
    choice('gale','巡风列装','普通攻击、重击和下落攻击转为风伤，并唤出风翎',['关闭','开启'],1,
      when(gale,infuse('anemo','A')),when(s=>!gale(s),hide([2,3,4,6,8,10].map(E)))),
    active(gale,choice('tier','翔风剑境界','二阶起追加灵剑，三阶使用四段及最终段',['一阶','二阶','三阶'],2,
      when(s=>s.n!==0,hide(E(2))),when(s=>s.n!==1,hide([E(3),E(4)])),when(s=>s.n!==2,hide([E(6),E(8)])))),
    active(third,unlock('c6',toggle('shift','六命 · 最高境界后 5 秒内施放变移','额外一次翔风剑与一次灵剑，列装期间再唤出风翎',
      strike('skill.shift','翔风剑·变移','skill','anemo',1.5),strike('skill.spirit','变移 · 灵剑','skill','anemo',2)))),
    optional('radiance','辉映·星扩散','灵剑改为星扩散伤害，不再计入风元素直伤',hide([...spirit])),
    unlock('a1',stacks('order','整肃层数',c=>'每层提高灵剑原本伤害的 10%'+(c>=2?'，二命满层提高攻击力 40%':''),6,
      display(multi([...spirit],s=>1+.1*s.n),'灵剑增伤',.6),gate('c2',stat('atkPct',s=>s.n===6?.4:0)))),
    gated('a4','理典·冬之凯风',stat('atkPct',s=>frost(s)*(s.c>=4?.18:.06)),
      stat('em',s=>(1+s.team.length-frost(s))*(s.c>=4?75:25))),
    ...vesna,
  ],
  147: [
    choice('anchor','准雷定锚','召唤后可获得侍者增益，在场雷伤普攻和后台协同分开计算',['未召唤','场上','后台'],1,
      when(s=>!!s.n,hide('A')),when(s=>s.n!==2,hide(E(4))),when(s=>s.n!==1,hide([7,8,9,10].map(E)))),
    active(s=>s.get('anchor')===2,choice('allyHit','场上队友命中','雷或冰元素攻击命中后，每 1.5 秒至多触发一次协同',
      ['未触发','冰或雷命中'],1,when(s=>!s.n,hide(E(4))))),
    ...danika,
  ],
  148: [
    choice('aim','施放战技','按点按或长按选择雷元素伤害倍率',['点按','长按'],0,select([E(1),E(2)])),
    ...allyField('进入辉映后，猎者之准还会使场上角色的星超导伤害提高 20%'),
    gated('a4','告别冬麦与残叶',bonus(['E','Q'],scale('er',.35,.7))),
    active(s=>s.c<6,toggle('prey','猎者之准','激活弋猎印记后 15 秒内提高攻击力',stat('atkPct',talent('skill',5)))),
    unlock('c6',stacks('preyC6','六命 · 猎者之准','每层提高攻击力，两层时场上自身元素精通提高 100 点',2,
      stat('atkPct',s=>s.n*s.param('skill',5)),stat('em',s=>s.n===2?100:0))),
  ],
  149: [
    choice('grace','极星圣裁加护','切换面板上的荣勋加成，慈爱与荣耀的攻击分别按各自加护计算',['慈爱','荣耀'],0,
      when(glory,hide([E(1),E(3),Q(1),'A'])),when(s=>!glory(s),hide([E(2),...[6,7,8,9,10].map(E),Q(9)])),
      when(s=>glory(s)&&s.c>=2,multi(['normal',Q(9)],1.3))),
    ...anastasia,
    unlock('a1',toggle('medal','施放战技后 20 秒内获得荣勋',c=>'提高暴击伤害'+(c>=1?'，一命冰元素角色还获得攻击力加成':''))),
    active(s=>glory(s)&&!!s.get('medal')&&s.team.length>0,{
      ...field('sealed','荣勋仍在均分的队友数','荣耀加护下，未封存角色均分这些队友的荣勋',3,3,[],{unit:'名'}),
      limit:s=>s.team.length,
    }),
    active(s=>!!s.get('medal'),passive('煌夜的明威',
      display(stat('cd',s=>.12*honor(s)),'暴击伤害',undefined,'medal'),
      gate('c1',display(stat('atkPct',s=>.15*honor(s)),'攻击力',undefined,'medal')))),
  ],
  150: [
    choice('duet','独舞倒影与共舞','再次召唤只刷新持续时间，施放战技或爆发后 6 秒内可切换破晓终奏',
      ['幻灵夜舞','破晓终奏'],0,when(s=>!s.n,hide(E(2)))),
    ...odetta,
  ],
}

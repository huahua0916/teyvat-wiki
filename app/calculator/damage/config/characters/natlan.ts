import {
  display,A,E,Q,active,baseAttack,bonus,choice,copy,defDown,field,flat,gate,gated,hide,infuse,mod,multi,note,
  optional,passive,per,scale,select,shred,stacks,stat,strike,talent,toggle,unlock,when,
  type Effect,type RuleBook,type State,type Target,
} from '../schema.ts'
import { absorption, colors, convertible, convert, elements, enemies, points } from './modern-common.ts'

const cannon:Target[] = [E(2),'skill.bounce']
const normals = [4,5,6,7,8].map(E)
const charged = [E(10),E(11)]
const ring = (s:State) => s.get('armament') === 1
const bike = (s:State) => s.get('armament') === 2
const storm = (s:State) => s.c >= 6 || s.get('soul') >= 50 || (s.get('soul') > 0 && !!s.get('white'))

// Each distinct converted element can change resistance and reactions.
// Duplicate slots of that element share the same talent coefficient.
const shadowShots:Target[] = [E(3)]
const convertedShots:Effect[] = []
for (const [index,element] of elements.entries()) {
  const name = colors[index]!
  const shot = `skill.shot${index+1}` as const
  shadowShots.push(shot)
  const available = (s:State) => convertible(s).includes(name)
  convertedShots.push(
    when(available,strike(shot,'焕光追影弹 · '+name,'skill',element,talent('skill',4),'atk','charged')),
    when(available,strike('burst.shell'+index,'溢光索魂弹 · '+name,'burst',element,talent('burst',3))),
    when(s=>s.a>=1 && available(s),bonus(shot,s=>[0,.15,.35,.65][Math.min(3,new Set(convertible(s)).size + Number(s.c>=2))]!)),
  )
}

export const natlan:RuleBook = {
  100: [
    choice('turbo','冲天转转','按搭乘状态选择防御力倍率',['独立','搭乘'],1,select([E(2),E(1)])),
    unlock('a1',toggle('echo','夜魂迸发后 12 秒内','岩元素伤害提高 20%',stat('geo',.2))),
    gated('a4','坚岩之重',flat([E(1),E(2)],scale('def',.2))),
    unlock('c4',field('drill','四命 · 领域中的敌人数','防御力提高 8%～20%，0 表示未在领域中',4,1,[
      stat('defPct',s=>s.n ? .04*(1+s.n) : 0),
    ],{unit:'名'})),
    unlock('c6',optional('replaceShield','六命 · 护盾被替换或摧毁','触发一次岩伤，每 5 秒至多一次',
      strike('skill.shatter','六命 · 护盾破裂','skill','geo',2,'def','extra'))),
  ],
  101: [
    unlock('c6',enemies('prey','六命 · 可弹跳的目标数','至少两名敌人时另计一次弹跳',2,
      when(s=>s.n>=2,strike('skill.bounce','六命 · 迴猎贯鳞炮弹跳','skill','dendro',7)))),
    unlock('a4',stacks('hunt','本炮消耗的猎人心得','每层追加 320% 攻击力，发射后清空',2,flat(cannon,s=>s.n*3.2*s.panel.atk))),
    gated('c1','一命 · 迴猎贯鳞炮',mod(E(2),'cd',1)),
    unlock('c2',toggle('shred','二命 · 战技命中后 6 秒内','降低目标 30% 草元素抗性',shred('dendro',.3))),
    unlock('c2',toggle('first','二命 · 本次为夜魂首炮',c=>c>=6?'首炮及六命弹跳伤害提高 100%':'首炮伤害提高 100%',bonus(cannon,1))),
    gated('c4','四命 · 向伟大圣龙致意',bonus('Q',.7)),
  ],
  102: [
    stacks('waves','浪势充能','每层提高鲨鲨撕咬倍率，三层转为巨浪鲨鲨撕咬',3,
      display(flat(E(1),s=>s.panel.hp*(s.n*s.param('skill',2)+(s.n===3?s.param('skill',3):0))),'浪势附加值')),
    active(s=>s.get('waves')===3 && s.c<6,unlock('c1',toggle('first','一命 · 本次为首次巨浪鲨鲨撕咬','追加生命上限的 66%',
      display(flat(E(1),scale('hp',.66)),'首次撕咬附加值')))),
    gated('c6','六命 · 每次巨浪鲨鲨撕咬',when(s=>s.get('waves')===3,flat(E(1),scale('hp',.66)))),
    optional('crowd','至少三名猎物','鲨鲨撕咬对单个目标的伤害降至 72%',multi(E(1),.72)),
    unlock('a4',stacks('surf','本次爆发消耗的逐浪心得','每层追加生命上限的 15%，下一次施放需重新累积',3,
      flat(Q(1),s=>s.panel.hp*.15*s.n))),
    gated('c4','四命 · 爆瀑飞弹',bonus('Q',.75)),
  ],
  103: [
    choice('skates','刃轮巡猎','影响下落攻击、岩抗和夜魂装备，剑击与岩元素踢击分开计算',['普通状态','夜魂加持'],1,
      when(s=>s.n===0,hide([10,11,12,13].map(A))),when(s=>s.n===1,hide([1,2,3,4,5].map(A))),
      when(s=>s.n===1,infuse('geo','plunge')),
      when(s=>s.n===1 && s.a>=1 && convertible(s).length<2,bonus(['normal','plunge'],.3))),
    passive('源音采样',
      when(s=>convertible(s).length>=2,hide(Q(5))),
      when(s=>s.c>=2 || !!s.get('skates') && convertible(s).length<3,shred('geo',talent('skill',2))),
      note('源音采样按实际火、水、冰、雷队友人数统计。两枚及以上时，追加节拍转为治疗。')),
    unlock('a4',toggle('armor','夜魂迸发后 15 秒内','防御力提高 20%',stat('defPct',.2))),
    gated('c2','二命 · 岩元素采样',bonus('all',.5)),
    unlock('c4',toggle('bloom','四命 · 荣花之赐','前 6 次普攻、重击或下落攻击附加防御力的 65%',flat('attacks',scale('def',.65)))),
    active(s=>!!s.get('skates'),unlock('c6',toggle('blessing','六命 · 永夜的祝福','普攻与下落攻击追加防御力的 300%',flat(['normal','plunge'],scale('def',3))))),
  ],
  104: [
    passive('多重瞄准',...convertedShots),
    gated('c2','二命 · 焕光追影弹',
      when(s=>!!convertible(s).length,strike('skill.c2','二命 · 焕光追影弹范围伤害','skill','anemo',4,'atk','charged')),
      ...convert('skill.c2',s=>convertible(s)[0])),
    unlock('a4',toggle('support','夜魂迸发时触发流焰追影弹','另计一次 150% 追影弹伤害，有可转化队友时使用首位元素',
      strike('skill.support','流焰追影弹','skill','anemo',s=>1.5*s.param('skill',convertible(s).length?4:3),'atk','charged'),
      ...convert('skill.support',s=>convertible(s)[0]))),
    gated('c4','四命 · 溢光索魂弹',when(s=>!!convertible(s).length,strike('burst.c4','四命 · 溢光索魂弹范围伤害','burst','anemo',4,'atk','charged')),
      ...convert('burst.c4',s=>convertible(s)[0])),
    unlock('c6',toggle('fated','六命 · 命袭生效','本轮追影弹和焕光追影弹暴击伤害提高 120%',
      mod(shadowShots,'cd',1.2))),
  ],
  105: [
    passive('宿灵球',note('同一名敌人至多命中一次，弹跳到其他敌人的伤害不重复计入。')),
    unlock('a1',points('soul','受感电或夜魂伤害时的夜魂值','至少 10 点时触发显象超感，间隔 1.8 秒',80,40,
      when(s=>s.n>=10,strike('skill.sense','显象超感','skill','electro',1.6,'atk','extra')))),
    gated('c6','六命 · 黯声回响',gate('a1',strike('burst.sense','六命 · 显象超感','burst','electro',3.2,'atk','extra'))),
    unlock('c1',toggle('night','一命 · 夜暝','显象超感伤害提高 50%',bonus(['skill.sense','burst.sense'],.5))),
    unlock('c2',stacks('spirit','二命 · 灵式超感','每层提高 8% 雷元素伤害，包含初始一层',4,stat('electro',per(.08)))),
    unlock('c6',stacks('sense','六命 · 显象超感加成','每层提高 10% 攻击力，持续 9 秒',3,stat('atkPct',per(.1)))),
  ],
  106: [
    choice('armament','诸火武装',c=>'影响夜魂装备，两种武装分别计算'+(c>=2?'，二命开启武装时基础攻击力提高 200 点':''),['未开启','焚曜之环','驰轮车'],2,
      when(s=>!ring(s),hide(E(2))),when(s=>!bike(s),hide([...normals,...charged,E(9),E(12)])),
      when(s=>s.c>=2 && s.n>0,baseAttack(200)),when(s=>s.c>=2 && (ring(s)||s.c>=6 && bike(s)),defDown(.2)),
      when(s=>s.c>=2 && bike(s),display(flat(normals,scale('atk',.6)),'普攻附加值')),when(s=>s.c>=2 && bike(s),display(flat(charged,scale('atk',.9)),'重击附加值')),
      when(s=>s.c>=2 && bike(s),display(flat(Q(1),scale('atk',1.2)),'坠日斩附加值')),
      when(s=>s.c>=6 && ring(s),strike('skill.crash','六命 · 驰轮车冲撞','skill','pyro',2)),
      when(s=>s.c>=6 && bike(s),strike('skill.flare','六命 · 焚曜之环·灼象','skill','pyro',5))),
    unlock('a1',toggle('flower','夜魂迸发后 10 秒内','攻击力提高 30%',stat('atkPct',.3))),
    unlock('c1',toggle('fight','一命 · 获得战意后 8 秒内','攻击力提高 40%',stat('atkPct',.4))),
    field('spirit','施放时战意','按每点战意提升坠日斩、驰轮车普攻与重击伤害',200,200,[
      display(flat(Q(1),s=>s.panel.atk*s.n*s.param('burst',3)),'坠日斩附加值'),display(flat(normals,s=>s.panel.atk*s.n*s.param('burst',4)),'普攻附加值'),
      display(flat(charged,s=>s.panel.atk*s.n*s.param('burst',5)),'重击附加值'),
    ],{min:100,unit:'点'}),
    unlock('a4',toggle('sun','基扬戈兹生效',c=>'按爆发后的初始增伤试算'+(c>=4?'，四命额外提高 10%':''),
      bonus('all',s=>s.get('spirit')*.002+(s.c>=4?.1:0)))),
  ],
  107: [
    active(s=>s.c<6,points('soul','夜魂值','影响夜魂相关套装，霜陨风暴按达到 50 点进入白燧计算',100,50)),
    active(s=>s.c<6 && s.get('soul')>0 && s.get('soul')<50,optional('white','已进入白燧','曾达到 50 点且尚未耗尽时，黑曜秘典默认计入夜魂消耗')),
    passive('白燧',when(s=>!storm(s),hide(E(5)))),
    gated('a4','白燧蝶的星衣',flat(E(5),scale('em',.9)),flat(Q(1),scale('em',12))),
    active(storm,unlock('c4',toggle('star','四命 · 霜陨风暴命中','每 8 秒追加一次黑星伤害，不计作爆发',
      strike('skill.star','宿灵之髑·黑星','skill','cryo',18,'em','extra')))),
    unlock('c6',points('mystery','六命 · 秘律之数','白燧始终生效，每点提高自身 2.5% 伤害',40,40,bonus('all',per(.025)))),
  ],
  108: [
    unlock('c4',toggle('fan','四命 · 爆发后 12 秒内','元素精通提高 60 点',stat('em',60))),
    unlock('a1',absorption('shieldElement','凤缕护盾转化',c=>'转化后翦月环附加对应元素伤害'+(c>=1?'，一命多抛一枚':''),'skill.absorb',
      when(s=>s.n>0,copy(E(1),'skill.absorb','翦月环 · 附加元素伤害',.5)))),
    gated('a4','苍翎镇邪敕符',flat('E',scale('em',3.09)),flat('Q',scale('em',7.74))),
  ],
}

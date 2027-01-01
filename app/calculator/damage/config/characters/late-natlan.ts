import { mizuki } from './starlight.ts'
import { ineffa } from './lunar.ts'
import { display,
  A,E,Q,active,bonus,choice,field,flat,gate,gated,hide,mod,multi,note,optional,passive,
  per,react,reactFlat,reactionCrit,scale,select,shred,stacks,stat,strike,talent,talentLevel,toggle,unlock,when,
  type RuleBook,type State,
} from '../schema.ts'
import { absorption, convertible, elements, points } from './modern-common.ts'

const dream = (s:State) => !!s.get('dream')
const impact = [7,8,15,16].map(A)
const iceAndWater = (s:State) => s.team.filter(el=>el==='冰'||el==='水').length
const frost = (s:State) => [.05,.10,.15,.55][iceAndWater(s)]!
const seven = (s:State) => !!s.get('seven')
const river = (s:State) => Math.min(s.n,iceAndWater(s))
// The archive links the keyword without its definition. See Rescue Essentials:
// https://library.keqingmains.com/characters/anemo/ifa
const rescue = (s:State) => .015*(s.c>=2 ? Math.min(200,s.n+4*Math.max(0,s.n-60)) : Math.min(150,s.n))

export const lateNatlan:RuleBook = {
  109: [
    // Proportional EM bonuses cannot feed themselves or another conversion.
    passive('廓然梦生 · 梦浮期间精通',when(dream,display(stat('em',s=>s.convertibleEm()*.1,'late'),'梦浮精通',undefined,'dream'))),
    toggle('dream','梦浮状态',c=>'先获得可转化精通的 10%，再按命中时精通提高扩散伤害'+(c>=2?'，二命降低风、火、水、雷、冰抗性':''),
      react('swirl',s=>s.param('skill',2)*s.panel.em/100),
      ...[...elements,'anemo' as const].map(el=>gate('c2',shred(el,.2))),
      gate('c6',reactionCrit('swirl',.3,1))),
    active(s=>!dream(s),passive('退出梦浮',hide(E(1)))),
    active(s=>dream(s)&&convertible(s).length>0,unlock('a4',toggle('ally','队友元素攻击命中后 4 秒内','火、水、冰或雷队友命中后，元素精通提高 100 点',stat('em',100)))),
    active(dream,optional('next','廓然梦生 · 扩散后首次周期攻击','解锁后追加元素精通的 1000%，每 2.5 秒至多一次',flat(E(1),scale('em',10)))),
    active(dream,unlock('c1',toggle('mark','一命 · 触发二十三夜待','另计元素精通 1000% 的一次风伤',
      strike('skill.c1','一命 · 二十三夜待','skill','anemo',10,'em','extra'),
      reactFlat('swirl',scale('em',11))))),
    ...mizuki,
    active(s=>s.c<4,optional('heal','生命值不高于 70% 时拾取点心','只治疗，不产生梦念冲击波',hide(Q(2)))),
  ],
  110: [
    toggle('dash','突进结束后 5 秒内','点按普攻施放雷霆飞缒，按雷元素重击结算'),
    active(s=>!s.get('dash'),passive('普通重击',hide(A(5)))),
    unlock('a1',toggle('standard','标准动作生效',c=>'雷霆飞缒命中'+(c>=2?'或二命施放爆发':'')+'后，攻击力提高 20%',stat('atkPct',.2))),
    points('soul','动能标示生效时的夜魂值','按攻击力换算，42 点起进入炽烈声援',54,54,
      display(stat('atk',s=>Math.min(s.param('burst',4),s.panel.atk*(s.n>=42?s.param('burst',2):s.n*s.param('burst',3)))),'攻击力',s=>s.param('burst',4),undefined,
        {stat:'atk',full:s=>s.param('burst',4)/(s.n>=42?s.param('burst',2):s.n*s.param('burst',3))})),
    unlock('c6',toggle('overflow','六命 · 夜魂恢复溢出后 3 秒内','当前场上角色伤害提高 25%',bonus('all',.25))),
  ],
  111: [
    choice('passion','炽热激情','切换普攻、重击、下落攻击、战技与飞踢倍率',['普通状态','炽热激情'],1,
      when(s=>!s.n,hide([9,10,11,12,14,15,16].map(A))),when(s=>!!s.n,hide([1,2,3,4,6,7,8].map(A))),
      select([E(1),E(2)]),select([Q(1),Q(2)])),
    active(s=>!!s.get('passion')||s.c>=2,toggle('drive','下落攻击后进入极限驱动','爆发切换为大火山崩落，适用下落攻击增伤',hide([Q(1),Q(2)]))),
    active(s=>!s.get('drive'),passive('飞踢',hide(Q(5)))),
    unlock('a1',toggle('rainbow','战技后的首次坠地冲击',c=>c>=1?'一命追加 180% 攻击力':'追加 50% 攻击力，炽热激情时改为 180%',
      flat(impact,s=>s.panel.atk*(s.get('passion')||s.c>=1?1.8:.5)))),
    unlock('a4',stacks('hero','夜魂迸发次数','每层提高 35% 攻击力，持续 12 秒',2,stat('atkPct',per(.35)))),
    gated('c4','四命 · 精进勇猛',bonus([Q(2),Q(5)],1)),
    unlock('c4',optional('brave','四命 · 普通飞踢后的首次坠地冲击','追加 500% 攻击力，至多 20000',
      display(flat(impact,scale('atk',5,20000)),'坠地附加值',20000))),
    gated('c6','六命 · 正义英雄',mod(['plunge','Q'],'cr',.1),mod(['plunge','Q'],'cd',1)),
  ],
  112: [
    toggle('refrigerate','启动低温冷藏','厨艺机关发射冻霜芭菲'),
    active(s=>!s.get('refrigerate'),passive('长按',hide(E(2)))),
    unlock('a4',toggle('frost','战技或爆发命中后 12 秒内',c=>'按队伍水冰人数降低水冰抗性'+(c>=1?'，一命满四人时提高冰伤暴击伤害':''),
      shred('cryo',frost),shred('hydro',frost),gate('c1',mod('cryo','cd',s=>iceAndWater(s)===3?.6:0)))),
    active(s=>!!s.get('refrigerate'),gated('c6','六命 · 特级冻霜芭菲',
      strike('skill.special','特级冻霜芭菲','skill','cryo',5))),
  ],
  113: [
    unlock('a1',points('rescue','夜魂加持期间队伍夜魂值总和',c=>'每点救援要义提高扩散和感电伤害 1.5%'+(c>=2?'，二命额外折算超过 60 点的部分':''),150,80,
      display(react('swirl',rescue),'扩散与感电增伤',s=>s.c>=2?3:2.25),react('electroCharged',rescue))),
    unlock('a4',toggle('rescueBurst','夜魂迸发后 10 秒内','元素精通提高 80 点',stat('em',80))),
    absorption('sedative','镇静标记附着元素','爆发命中元素附着的敌人后，追加对应元素伤害','burst.mark',
      when(s=>s.n>0,strike('burst.mark','镇静标记','burst','anemo',talent('burst',2)))),
    unlock('c4',toggle('sedated','四命 · 爆发后 15 秒内','元素精通提高 100 点',stat('em',100))),
    unlock('c6',optional('sustain','六命 · 长按援护射击触发追加弹','触发概率 50%，触发时单列一次 120% 攻击力的普攻',
      strike('skill.extra','六命 · 额外秘药弹','skill','anemo',1.2,'atk','normal'))),
  ],
  114: [
    active(s=>s.team.includes('水')&&iceAndWater(s)===s.team.length,passive('诸武相授',talentLevel('skill',1))),
    choice('seven','七相一闪',c=>'影响元素普攻相关的武器被动'+(c>=2?'和二命攻击力加成':'')+'，剑技与连续斩击分开计算',['关闭','开启'],1,
      when(seven,hide(['A','Q'])),when(s=>!seven(s),hide('E'))),
    active(s=>!seven(s),points('cunning','施放极恶技·灭时的蛇之狡谋',c=>'至少 50 点才可施放，超出部分'+(c>=2?'二命至多计 22 点':'至多计 12 点'),100,72,
      when(s=>s.n<50,hide('Q')),flat('Q',s=>s.param('burst',3)*s.panel.atk*Math.min(s.c>=2?22:12,Math.max(0,s.n-50))))),
    unlock('a1',stacks('rifts','本次汲取的虚境裂隙',c=>'每枚恢复 8 点蛇之狡谋，增强凋尽'+(c>=1?'，一命追加晶刃':''),3,
      gate('c1',strike('skill.crystal','一命 · 晶刃','skill','cryo',5,'atk','charged')))),
    active(seven,toggle('wither','本次普攻受凋尽强化','极恶技·尽强化前 10 次普攻，按汲取的虚境裂隙数提高增伤',
      bonus('normal',s=>s.param('burst',4+s.get('rifts'))))),
    active(seven,unlock('c2',toggle('c2Attack','二命 · 施放极恶技·尽后 12.5 秒内','七相一闪期间攻击力提高 70%，凋尽次数耗尽后仍可生效',
      stat('atkPct',.7)))),
    active(s=>iceAndWater(s)>0,unlock('a4',stacks('river','死河渡断',c=>'按命中的水冰队友人数封顶，提高剑技普攻与连续斩击'+(c>=4?'，四命增加攻击力':''),3,
      when(seven,multi('normal',s=>[1,1.1,1.2,1.7][river(s)]!)),multi('Q',s=>[1,1.05,1.15,1.6][river(s)]!),
      gate('c4',stat('atkPct',s=>[0,.1,.2,.4][river(s)]!))))),
    active(seven,unlock('c6',choice('bladeTrigger','六命 · 极恶技·斩触发方式','消耗一层，普攻协同与受击反击分别按普通攻击和重击结算',['第三或第五段命中','七相一闪期间受击'],0))),
    gated('c6','六命 · 极恶技·斩',
      when(s=>seven(s)&&!!s.get('bladeTrigger'),strike('skill.counter','六命 · 受击反击','skill','cryo',1.8,'atk','charged')),
      when(s=>seven(s)&&!s.get('bladeTrigger'),strike('skill.coop','六命 · 普攻协同','skill','cryo',1.8,'atk','normal')),
      when(s=>!seven(s),strike('burst.coop','六命 · 爆发协同','burst','cryo',7.5))),
  ],
  115: [
    choice('contact','雾雨秘迹接触者','敌人接触时爆炸，自己接触时仅弹起',['自己','敌人'],1,when(s=>!s.n,hide(E(1)))),
    gated('a4','西风之眷',note(s=>'西风之眷每 1000 点生命上限提高 0.5% 攻速，至多 20%'+(s.c>=6?'，六命再提高 10%':'')+'。攻速不改变单次伤害。')),
  ],
  116: [
    unlock('a4',toggle('reconstruct','参数重构生效','爆发后 20 秒内，按攻击力的 6% 提高元素精通',stat('em',scale('atk',.06),'late'))),
    ...ineffa,
  ],
}

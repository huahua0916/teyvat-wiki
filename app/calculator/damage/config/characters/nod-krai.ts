import { columbina, flins, lauma, nefer } from './lunar.ts'
import { display,
  E,Q,active,bonus,choice,field,flat,gate,gated,hide,mod,multi,optional,passive,
  per,react,reactFlat,reactionCrit,scale,select,shred,stacks,stat,strike,talent,toggle,unlock,when,
  type RuleBook,type State,
} from '../schema.ts'
import { colors, convert, fullMoon } from './modern-common.ts'

const challenge = (s:State) => s.get('flame')===2
const black = (s:State) => s.get('aspect')===2
const witch = (s:State) => s.team.length && (s.scene.values['party.witch']??s.scene.partyTraits?.witch) &&
  (s.scene.values['party.witchAlly']??s.scene.partyTraits?.witchAlly)
const dragon = (s:State) => witch(s) ? .35 : .2
const recorded = (s:State) => colors.map(el=>({el,n:s.team.filter(e=>e===el).length}))
  .filter(row=>row.n).sort((a,b)=>b.n-a.n).slice(0,s.c>=2&&fullMoon(s)?2:1).map(row=>row.el)
const bottle = (s:State) => s.get('bottle')===2 && fullMoon(s)

export const nodKrai:RuleBook = {
  119: [
    field('dew','长按消耗的草露','每枚提高长按二段伤害并获得 1 层月咏，点按不消耗草露',3,0,[
      when(s=>!s.n,hide(E(2))),when(s=>!!s.n,hide(E(1))),
    ],{unit:'枚'}),
    toggle('forest','战技或圣域攻击命中后 10 秒内','降低敌人的草、水元素抗性',
      shred('dendro',talent('skill',8)),shred('hydro',talent('skill',8))),
    active(s=>!fullMoon(s),unlock('a1',toggle('light','初辉 · 战技后 20 秒内','绽放、超绽放和烈绽放按 15% 暴击率和 100% 暴伤结算',
      ...['bloom','hyperbloom','burgeon'].map(id=>reactionCrit(id,.15,1))))),
    toggle('prayer','苍色祷歌仍有剩余','爆发获得 18 层，每层月咏再获得 6 层，按精通提高绽放类和月绽放伤害',
      ...['bloom','hyperbloom','burgeon'].map(id=>reactFlat(id,s=>s.panel.em*(s.param('burst',3)+(s.c>=2?5:0))))),
    gated('a4','奉向甘泉的沐濯',bonus('skill',scale('em',.0004,.32))),
    ...lauma,
  ],
  120: [
    choice('flame','幽焰显迹','战技状态使用雷元素枪术，北国枪阵后 6 秒内爆发切换雷霆交响',['未开启','幽焰显迹','北国枪阵'],1,
      when(s=>!s.n,hide('E')),when(s=>!!s.n,hide('A')),when(challenge,hide('Q'))),
    active(fullMoon,unlock('c2',toggle('lamp','二命 · 满辉下雷伤命中后 7 秒内','菲林斯在场时降低目标 25% 雷元素抗性',shred('electro',.25)))),
    ...flins,
  ],
  121: [
    unlock('c1',toggle('device','一命 · 战技或爆发后 15 秒内','元素精通提高 80 点，重复施放不叠加',stat('em',80))),
    unlock('c2',optional('support','二命 · 水冷域内队友命中','爱诺在后台时追加一次水弹，每 5 秒至多一次',
      strike('burst.extra','二命 · 额外水弹','burst','hydro',.25),flat('burst.extra',scale('em',1)))),
    gated('a4','结构化功率提升',flat('Q',scale('em',.5))),
    unlock('c6',toggle('cool','六命 · 爆发后 15 秒内','场上感电、绽放伤害提高 15%，满辉额外提高 20%',
      ...['electroCharged','bloom'].map(id=>react(id,s=>fullMoon(s)?.35:.15)))),
  ],
  122: [
    choice('dance','影舞中的幻戏',c=>c>=4?'四命影舞期间草抗降低 20%，幻戏按有草露和剩余次数计算':'至少 1 枚草露且有剩余次数时，幻戏取代普通重击',['未进入','无草露','可施放','次数耗尽'],2,
      when(s=>s.n!==2,hide([E(5),E(7)])),when(s=>s.n===2,hide('normal.5')),
      when(s=>s.n===2&&s.c>=6,hide(E(7))),
      gate('c4',shred('dendro',s=>s.n?.2:0))),
    ...nefer,
  ],
  123: [
    choice('aspect','精质转变','无转变时施放白化法，黑度状态改用黑度法',['无转变','白化之是','黑度之否'],1,
      when(s=>!s.n,hide('E')),when(s=>s.n===1,hide([2,3,4].map(E))),when(black,hide(E(1))),
      when(black,hide([1,2,3,7].map(Q))),when(s=>!black(s),hide([4,5,6,8].map(Q)))),
    active(s=>!black(s),unlock('a1',toggle('white','白焰之龙 · 触发减抗后 6 秒内','燃烧、超载、火扩散或火结晶降低火抗，魔导·秘仪增强效果',display(shred('pyro',dragon),'火抗降低')))),
    active(black,gated('a1','黑蚀之龙',react('vaporize',s=>2*dragon(s)),react('melt',s=>2*dragon(s)))),
    unlock('a4',toggle('forge','爆发后肇象仍有剩余','双龙前 10 次间歇攻击每 100 点攻击力增强 3%，至多 75%',
      display(multi([Q(7),Q(8)],s=>1+Math.min(.75,s.panel.atk*.0003)),'间歇攻击增伤',.75,undefined,{stat:'atk',full:2500}))),
    active(black,unlock('c1',toggle('cycle','一命 · 轮变启迪至少两层','每次爆发伤害消耗两层，追加 150% 攻击力',flat('Q',scale('atk',1.5))))),
    unlock('c2',toggle('fire','二命 · 爆发后触发火元素反应','火元素伤害提高 50%，持续 6 秒',bonus('pyro',.5))),
    gated('c4','四命 · 元素爆发',bonus('Q',.4)),
    gated('c6','六命 · 元素爆发',mod('Q','ignoreDef',s=>black(s)?.7:.3)),
    active(s=>!black(s),unlock('c6',toggle('alchemy','六命 · 白化法或白焰之龙命中后','目标防御力降低 30%，持续 6 秒，普攻和白化伤害计入此效果',mod('all','defDown',.3)))),
  ],
  124: [
    choice('bottle','呼噜噜秘藏瓶','未接触投掷烟雾弹，满辉装满后改为猫猫球',['未接触','未装满','装满'],2,
      select([E(1),E(2),E(3)]),when(bottle,hide(E(3)))),
    // https://alioth.wiki/gi/char/124 — the coordinator attacks only after
    // converting to an infused element. The bottle can absorb another one.
    active(bottle,choice('ball','秘藏瓶吸取的元素','满辉下按装填元素计算猫猫球伤害',colors,0,
      strike('skill.ball','软绒绒猫猫球','skill','anemo',talent('skill',5)),...convert('skill.ball',s=>colors[s.n]))),
    active(fullMoon,choice('coordinator','协调器转化元素','敌人有多种附着时，依次优先选择火、水、雷、冰',['未转化',...colors],1,
      ...convert(Q(2),s=>colors[s.n-1]))),
    active(s=>!s.get('coordinator'),passive('协调器尚未转化',hide(Q(2)))),
    gated('a1','索酬的巧计',when(s=>recorded(s).includes('火'),multi(Q(2),1.3))),
    unlock('a4',toggle('berry','生命值高于 70% 时接受协调器治疗','元素精通提高 100 点，持续 6 秒',stat('em',100))),
    active(bottle,unlock('c6',toggle('fluff','六命 · 秘藏瓶装满后 20 秒内','满辉时暴击率提高 5%，暴击伤害提高 40%',stat('cr',.05),stat('cd',.4)))),
  ],
  125: [
    unlock('a1',stacks('lure','月诱','每次触发引力干涉后暴击率提高 5%，持续 10 秒',3,stat('cr',per(.05)))),
    ...columbina,
  ],
}

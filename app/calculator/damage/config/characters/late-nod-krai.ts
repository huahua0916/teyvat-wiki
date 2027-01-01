import { linnea, zibai } from './lunar.ts'
import type { Kind } from '../../contract.ts'
import { display,
  A,E,Q,active,bonus,choice,field,flat,gate,gated,hide,mod,multi,note,optional,passive,
  per,scale,select,shred,stacks,stat,strike,talent,talentLevel,toggle,unlock,when,
  type Effect,type RuleBook,type State,type Target,
} from '../schema.ts'
import { colors, convert, elements, fullMoon, points } from './modern-common.ts'

const whistle = (s:State) => s.param('burst',3)+(s.a<4 ? 0 :
  [.07,.14,.24][Math.min(2,s.team.filter(el=>el==='岩'||el==='水').length)]!)
const witch = (s:State) => !!(s.team.length && (s.scene.values['party.witch']??s.scene.partyTraits?.witch) &&
  (s.scene.values['party.witchAlly']??s.scene.partyTraits?.witchAlly))
const wind = (s:State) => colors.find(color=>s.team.includes(color))
const storm = (s:State) => !!s.get('charge')
const special = (s:State) => storm(s) && !!wind(s)
const windFactor = (s:State) => {
  const twins = colors.some(el=>s.team.filter(e=>e===el).length>=2)
  return [1,1.4,2.2][Number(twins)+Number(s.team.includes('风'))]!
}
// https://alioth.wiki/gi/char/128
// Each sword is resolved independently. The first term in the source rows
// for attacks 2 and 3 is the left-hand (Anemo) strike.
const blades:Effect[] = []
const swordTargets:Target[] = []
const specialTargets:Target[] = []
function blade(index:number,label:string,kind:Kind,right:boolean) {
  const id = `skill.blade${index}` as const
  swordTargets.push(id)
  if (index>=14) specialTargets.push(id)
  blades.push(when(index>=14?special:storm,strike(id,label,'skill','anemo',talent('skill',index),'atk',kind)))
  if (right) blades.push(...convert(id,wind))
}
blade(3,'狂飙突进 · 一段','normal',true)
for (const [name,p1,p2] of [['二段',5,4],['三段',7,6],['四段',8,9],['五段',10,11],['重击',12,13],['四风将起',14,15],['苍噬',16,17]] as const) {
  const kind = p1===14 ? 'skill' : p1>=12 ? 'charged' : 'normal'
  blade(p1,name+' · 第一击',kind,p1%2===0)
  blade(p2,name+' · 第二击',kind,p2%2===0)
}
const firstWind = ['skill.blade14','skill.blade15'] satisfies Target[]
const firstDevour = ['skill.blade16','skill.blade17'] satisfies Target[]
const scheme = (s:State) => !!s.get('scheme')
// Will to Win cap: https://www.icy-veins.com/genshin-impact/lohen-guide-best-builds
const limit = (s:State) => s.c>=1 ? 300 : 100
const will = (s:State) => s.get('willC1') || s.get('will')
const blessing = (s:State) => !!s.get('blessing')
const hammer = (key:string,label:string,id:`skill.${string}`|`burst.${string}`) => choice(key,label,
  id.startsWith('skill')?'猎魔之音触发扩散后 6 秒内切换为裁魔之惩':'饵铃触发扩散后追加一次元素转化的爆发伤害',
  ['未触发',...colors],0,
  ...(id.startsWith('skill') ? [when(s=>s.n>0,hide(E(1))),when(s=>s.n>0,strike(id,'咚锵锵·裁魔之惩','skill','anemo',talent('skill',2)))]
    : [when(s=>s.n>0,strike(id,'狩灾誓锤','burst','anemo',1.5))]),
  when(s=>s.c>=4&&s.n>0,strike(id+'.bounce','四命 · 誓锤弹跳',id.startsWith('skill')?'skill':'burst','anemo',.8,'atk','extra')),
  ...convert([id,id+'.bounce' as Target],s=>colors[s.n-1]))

export const lateNodKrai:RuleBook = {
  126: [
    choice('moonShift','月转时隙',c=>c>=2?'二命开启后月结晶伤害提高 30%，剑术与灵驹飞踏按开启计算':'灵驹飞踏第一段与第二段月结晶分开计算',['关闭','开启'],1,
      when(s=>!!s.n,hide('A')),when(s=>!s.n,hide('E'))),
    ...zibai,
  ],
  127: [
    choice('aim','衔莺破晓','长按瞄准后使用强化倍率',['点按','长按'],0,select([E(1),E(3)])),
    toggle('song','本次岩伤受夜莺之歌强化',c=>'爆发提供 21 层，岩造物最多追加 15 层'+(c>=4?'，四命额外提高 200 点防御力':''),
      flat('geo',s=>s.panel.em*whistle(s)),gate('c4',stat('def',200))),
    active(s=>!!s.get('song'),gated('c2','二命 · 消耗满 7 层',
      strike('burst.adon','二命 · 阿咚','burst','geo',4,'em'),flat('burst.adon',scale('def',2)))),
  ],
  128: [
    choice('charge','狂飙突进','右手按队伍火、水、雷、冰顺序转化，左手保持风伤',['关闭','开启'],1,
      when(storm,hide('A')),...blades,...convert(Q(1),wind)),
    gated('a1','晓风的行军',multi(swordTargets,windFactor)),
    unlock('a4',stacks('fang','苍牙之誓',c=>'每层提高普攻、重击与四风将起伤害 7.5%'+(c>=6?'，六命每层再提高暴伤 20%':''),4,
      bonus(['normal','charged',...specialTargets],per(.075)),gate('c6',stat('cd',per(.2))))),
    active(special,unlock('c1',choice('wine','一命 · 歌中的佳酿','仅首个消耗佳酿的招式伤害翻倍',['已消耗','四风将起先手','苍噬先手'],1,
      when(s=>s.n===1,multi(firstWind,2)),when(s=>s.n===2,multi(firstDevour,2))))),
    active(special,gated('c2','二命 · 额外风伤',strike('skill.gale','二命 · 额外攻击','skill','anemo',8,'atk','extra'))),
    unlock('c4',choice('gale','四命 · 扩散元素','提高风伤与所选元素伤害 20%，持续 10 秒',['未触发',...colors],0,
      when(s=>!!s.n,bonus('anemo',.2)),...elements.map((el,i)=>when(s=>s.n===i+1,bonus(el,.2))))),
  ],
  129: [
    choice('scheme','奇谋','开启后争胜强化裁罚遂成，冰元素剑术按奇谋状态计算',['关闭','开启'],1,
      when(scheme,hide('A')),when(s=>!scheme(s),hide('E'))),
    active(scheme,toggle('ride','乘兴生效','施放战技后，持续期间元素战技等级提高 1 级',talentLevel('skill',1))),
    active(s=>scheme(s)&&s.c<1,points('will','本次争胜','每点分别提高镂骨彻心与裁罚遂成的原本伤害',100,100)),
    active(scheme,unlock('c1',points('willC1','一命 · 本次争胜',c=>'上限提高至 300 点'+(c>=4?'，四命在奇谋中施放爆发时自动填满':''),300,300))),
    active(scheme,passive('争胜',
      display(multi(E(17),s=>1+will(s)*s.param('skill',18)),'镂骨彻心增伤',
        s=>limit(s)*s.param('skill',18),['will','willC1']),
      display(multi('Q',s=>1+(s.c>=4?limit(s):will(s))*s.param('burst',2)),'裁罚遂成增伤',
        s=>limit(s)*s.param('burst',2),['will','willC1']))),
    active(s=>scheme(s)&&s.team.length>0,unlock('a4',toggle('joke','队友触发冰元素反应后 8 秒内','奇谋期间攻击力提高 15%',stat('atkPct',.15)))),
    active(s=>scheme(s)&&witch(s),toggle('thorns','魔导·秘仪 · 争胜达到上限一半','镂骨彻心命中或施放爆发后，普攻、重击伤害提高 40%',bonus(['normal','charged'],.4))),
    active(scheme,unlock('c2',toggle('blade','二命 · 破邪之刃','镂骨彻心或爆发后的下次普攻或重击追加一次冰伤',
      strike('skill.blade','二命 · 破邪之刃','skill','cryo',5,'atk','extra')))),
    active(scheme,gated('c6','六命 · 保留争胜',mod([E(17),'Q'],'cd',1.75),note('奇谋中两招不消耗争胜，命中或施放后恢复全部欢悦。'))),
  ],
  130: [
    choice('lumi','露米形态','点按使用捶捶乱打，连续点按的百万吨重锤按月结晶结算',['离场','点按','连续点按'],1,
      when(s=>s.n!==1,hide(E(1))),when(s=>s.n===2,note('百万吨重锤只触发一次，之后切换为普通厉害形态。'))),
    active(s=>!!s.get('lumi'),unlock('a1',toggle('near','目标在露米附近','岩元素抗性降低 15%，满辉时降低 30%',shred('geo',s=>fullMoon(s)?.3:.15)))),
    optional('quick','非战斗状态 · 超便利快捷矢','快捷矢对敌人只造成原本 20% 的伤害',multi(A(5),.2)),
    unlock('c2',toggle('cage','二命 · 触发月笼谐奏后 8 秒内','自身暴伤提高 40%，百万吨重锤另获 150% 暴伤',stat('cd',.4))),
    unlock('c4',choice('cageDef','四命 · 触发月笼谐奏后 5 秒内','自身防御力提高 25%，莉奈娅在场时可叠加两次',['未触发','莉奈娅在后台','莉奈娅在场'],2,stat('defPct',per(.25)))),
    ...linnea,
  ],
  131: [
    toggle('gift','虚己之赐',c=>'按战技倍率与上限提高攻击力'+(c>=2?'，二命额外提高 300 点':''),
      display(stat('atk',s=>Math.min(s.panel.atk*s.param('skill',5),s.param('skill',6))+(s.c>=2?300:0)),'攻击力',s=>s.param('skill',6)+(s.c>=2?300:0),undefined,
        {stat:'atk',full:s=>s.param('skill',6)/s.param('skill',5)})),
    active(s=>!!s.get('gift'),unlock('a4',toggle('blessing','元素伤害命中后升变为圣祝之引',c=>'攻击力再提高 300 点'+(c>=2?'，二命降低火抗':'')+(c>=6?'，六命无视 40% 防御':''),
      stat('atk',300,'late'),gate('c2',shred('pyro',.25))))),
    active(blessing,unlock('c4',toggle('pioneer','四命 · 先导之佑','前 8 次普攻、重击、下落、战技或爆发追加 70% 攻击力',
      flat(['attacks','skill','burst'],scale('atk',.7))))),
    passive('默观颂祷 · 本人触发',
      strike('burst.shadow','奥迹造影','burst','pyro',talent('burst',2),'atk','extra'),
      when(witch,flat('burst.shadow',scale('atk',3)))),
    unlock('c1',toggle('unity','一命 · 本人触发合一','单列尼可攻击力 600% 的火伤，每 6 秒至多一次',
      strike('burst.unity','一命 · 奥迹造影·合一','burst','pyro',6,'atk','extra'))),
    active(blessing,gated('c6','六命 · 圣祝之引',mod('all','ignoreDef',.4))),
  ],
  132: [
    hammer('hunter','猎魔之音扩散元素','skill.hammer'),
    unlock('a1',hammer('bell','诱巫饵铃扩散元素','burst.hammer')),
    unlock('c2',toggle('hunt','二命 · 寻猎模式','攻击力提高 10%，命中后可进一步提高',stat('atkPct',.1))),
    active(s=>!!s.get('hunt'),field('huntHits','二命 · 饵铃与转化誓锤命中次数','每次额外提高 5% 攻击力，最多 30%',6,6,
      [stat('atkPct',per(.05))],{unit:'次'})),
    active(s=>s.a>=4&&witch(s),toggle('witch','魔导队友在振铃鼓舞期间触发反应','布伦妮攻击力提高 60%，持续 5 秒',stat('atkPct',.6))),
    active(s=>s.a>=4&&s.team.length>0,unlock('c6',toggle('drum','六命 · 振铃鼓舞队友触发反应','布伦妮攻击力提高 350 点，持续 5 秒',stat('atk',350)))),
  ],
}

import { display,
  E,active,bonus,chargedAction,choice,field,flat,gate,gated,hide,lunarStrike,mod,multi,note,passive,
  scale,stacks,stat,talent,toggle,unlock,when,
  type Amount,type Condition,type Scope,type State,type Target,
} from '../schema.ts'
import { fullMoon, points } from './modern-common.ts'

// Only damage explicitly owned by the selected character is generated here.
// Thundercloud and Moondrift team contributions are not additional talent hits.
// https://keqingmains.com/misc/lunar-reactions/
const swift = (s:State) => !!s.get('cloud')&&fullMoon(s)
const charged = (s:State) => s.get('flame')===2
const shade = (s:State) => s.get('dance')===2
const benefit = (targets:Scope,amount:Amount) => mod(targets,'reactionBonus',amount)
const elevation = (targets:Scope,amount:Amount) => mod(targets,'elevate',amount)
const base = (targets:Scope,amount:Amount) => mod(targets,'baseBonus',amount)
const atkBlessing = (targets:Scope) => base(targets,scale('atk',.00007,.14))
const emBlessing = (targets:Scope) => base(targets,scale('em',.000175,.14))
const defBlessing = (targets:Scope) => base(targets,scale('def',.00007,.14))

const robot:Target[] = ['skill.cloud','burst.edict','skill.current']
export const ineffa:Condition[] = [
  unlock('a1',toggle('cloud','薇尔琪塔附近有雷暴云','放电额外造成攻击力 65% 的月感电伤害',
    lunarStrike('skill.cloud','频率超限回路','skill','lunarCharged',.65))),
  unlock('c1',toggle('current','一命 · 载流复合','护盾展开后 20 秒内，每 100 点攻击力提高月感电伤害 2.5%，至多 50%')),
  unlock('c2',toggle('edict','二命 · 惩戒敕谕触发','爆发命中后额外造成 300% 攻击力的月感电伤害',
    lunarStrike('burst.edict','二命 · 惩戒敕谕','burst','lunarCharged',3))),
  active(s=>!!s.get('current')&&!!s.get('cloud'),unlock('c6',toggle('thunder','六命 · 雷暴云雷击且追击已就绪','计一次 135% 攻击力的月感电，每 3.5 秒至多一次',
    lunarStrike('skill.current','六命 · 载流复合追击','skill','lunarCharged',1.35)))),
  passive('象拟中继',atkBlessing(robot),when(s=>!!s.get('current'),display(benefit(robot,scale('atk',.00025,.5)),'月感电增伤',.5,'current'))),
]

const sanctuary:Target[] = ['skill.dew','skill.forest','normal.hymn']
export const lauma:Condition[] = [
  active(s=>!!s.get('dew'),passive('永眠的祷歌',
    lunarStrike('skill.dew','长按二段','skill','lunarBloom',s=>s.param('skill',3)*s.get('dew'),'em'))),
  unlock('c6',toggle('forestActive','六命 · 圣域追击生效','前 8 次额外造成月绽放伤害，每次补充 2 层苍色祷歌',
    lunarStrike('skill.forest','六命 · 霜林圣域追击','skill','lunarBloom',1.85,'em'))),
  active(s=>!!s.get('prayer'),gated('c6','苍色祷歌 · 转化普攻',hide('normal'),
    lunarStrike('normal.hymn','六命 · 苍色祷歌普攻','normal','lunarBloom',1.5,'em'))),
  passive('千籁恩宠',emBlessing(sanctuary),
    when(s=>!!s.get('prayer'),display(flat(['skill.dew','normal.hymn'],s=>s.panel.em*(s.param('burst',4)+(s.c>=2?4:0))),'月绽放附加值',undefined,'prayer')),
    when(s=>!!s.get('prayer'),note(s=>'爆发获得 18 层苍色祷歌，本次月咏额外转化 '+6*s.get('dew')+' 层。'))),
  active(fullMoon,unlock('a1',toggle('gleam','满辉 · 战技后 20 秒内','月绽放暴击率提高 10%，暴击伤害提高 20%',
    display(mod(sanctuary,'cr',.1),'月绽放暴击率'),display(mod(sanctuary,'cd',.2),'月绽放暴击伤害')))),
  active(fullMoon,gated('c2','满辉 · 苍色祷歌',benefit(sanctuary,.4))),
  active(fullMoon,gated('c6','满辉 · 月绽放',elevation(sanctuary,.25))),
]

const lantern:Target[] = ['burst.middle','burst.last','burst.symphony','burst.thunder','skill.lance']
export const flins:Condition[] = [
  active(fullMoon,toggle('cloud','满辉 · 附近有雷暴云','雷霆交响额外造成一次月感电伤害')),
  active(s=>!charged(s),passive('旧仪·夜客致访',
    lunarStrike('burst.middle','中间段月感电','burst','lunarCharged',talent('burst',2)),
    lunarStrike('burst.last','最终段月感电','burst','lunarCharged',talent('burst',3)))),
  active(charged,passive('雷霆交响',lunarStrike('burst.symphony','雷霆交响','burst','lunarCharged',talent('burst',6)),
    when(swift,lunarStrike('burst.thunder','雷霆交响 · 额外攻击','burst','lunarCharged',talent('burst',7))))),
  active(charged,unlock('c2',toggle('lance','二命 · 北国枪阵后首次普攻命中','额外造成 50% 攻击力的月感电伤害',
    lunarStrike('skill.lance','二命 · 北国枪阵追击','skill','lunarCharged',.5)))),
  passive('旧世潜藏',atkBlessing(lantern)),
  active(fullMoon,gated('a1','寒冬的交响',benefit(lantern,.2))),
  gated('c6','月感电伤害擢升',elevation(lantern,s=>fullMoon(s)?.45:.35)),
]

const phantasms:Target[] = ['skill.shadow1','skill.shadow2','skill.shadow3','skill.real2','skill.finish']
const veil = (s:State) => s.get('veil')||s.get('veilC2')
// https://library.keqingmains.com/characters/dendro/nefer — Veil of Falsehood
export const nefer:Condition[] = [
  active(s=>s.c<2&&fullMoon(s),unlock('a1',stacks('veil','伪秘之帷','每层强化幻戏与爆发，三层提高 100 点精通',3))),
  active(s=>s.a>=1,unlock('c2',stacks('veilC2','二命 · 伪秘之帷','上限提高至五层，满层提高 200 点精通',5))),
  active(shade,passive('幻戏',
    ...[1,2,3].map(i=>lunarStrike('skill.shadow'+i,'幻戏 · 虚影第 '+i+' 段','skill','lunarBloom',
      s=>s.param('skill',8+i)+(s.c>=1?.6:0),'em')),
    gate('c6',lunarStrike('skill.real2','六命 · 幻戏自身第二段','skill','lunarBloom',.85+.6,'em')),
    gate('c6',lunarStrike('skill.finish','六命 · 幻戏结束','skill','lunarBloom',1.2+.6,'em')),
    emBlessing(phantasms),gate('c6',elevation(phantasms,.15)))),
  gated('a1','月下的豪赌',
    display(bonus('Q',s=>s.param('burst',5)*veil(s)),'爆发增伤',s=>s.param('burst',5)*(s.c>=2?5:3),['veil','veilC2']),
    display(multi([E(5),E(7),...phantasms],s=>1+veil(s)*.08),'幻戏增伤',s=>s.c>=2?.4:.24,['veil','veilC2']),
    display(stat('em',s=>veil(s)===(s.c>=2?5:3)?s.c>=2?200:100:0),'精通',undefined,['veil','veilC2'])),
]

const gravity = (s:State) => s.get('gravity')
const receivesHalo = (s:State) => fullMoon(s) && !s.scene.values.backstage
const tides:Target[] = ['normal.dew','skill.charge','skill.bloom','skill.crystal']
// C3 and C5 grant 1.5% party elevation each in addition to talent levels.
export function columbinaElevation(c:number) {
  return [0,.015,.085,.10,.115,.13,.20][c]!
}
export const columbina:Condition[] = [
  toggle('dew','重击时至少有一枚草露','消耗一枚草露，以三次月绽放代替水元素重击',
    hide('normal.4'),chargedAction(lunarStrike('normal.dew','月露涤荡','normal','lunarBloom',talent('normal',6),'hp'))),
  choice('gravity','引力干涉 · 贡献最多的反应',c=>c>=2?'决定二命的面板转化，三种引力干涉分列，每次只触发一种':'引力值达到 60 点'+(c>=1?'或一命触发':'')+'时只触发一种反应',
    ['未触发','月感电','月绽放','月结晶'],1,
    when(s=>!s.n,note('引力干涉·月感电、月绽放和月结晶每次只触发一种，涟漪持续水伤单列。')),
    when(s=>s.n===1,lunarStrike('skill.charge','引力干涉·月感电','skill','lunarCharged',talent('skill',3),'hp')),
    when(s=>s.n===2,lunarStrike('skill.bloom','引力干涉·月绽放','skill','lunarBloom',talent('skill',4),'hp')),
    when(s=>s.n===3,lunarStrike('skill.crystal','引力干涉·月结晶','skill','lunarCrystallize',talent('skill',5),'hp'))),
  toggle('domain','处于月之领域','按爆发等级提升本人造成的月曜反应伤害',display(benefit(tides,talent('burst',2)),'月曜反应增伤')),
  active(s=>!!gravity(s),unlock('c2',toggle('halo','二命 · 触发引力干涉后 8 秒内','生命上限提高 40%。满辉且在场时，月感电、月绽放、月结晶分别按生命转为攻击力、精通、防御力',
    stat('hpPct',.4),when(s=>receivesHalo(s)&&gravity(s)===1,stat('atk',scale('hp',.01))),
    when(s=>receivesHalo(s)&&gravity(s)===2,stat('em',scale('hp',.0035),'late')),when(s=>receivesHalo(s)&&gravity(s)===3,stat('def',scale('hp',.01)))))),
  active(s=>!!gravity(s),unlock('c4',toggle('tide','四命 · 引力干涉强化已就绪','每 15 秒至多一次，按生命上限增加伤害',
    display(flat(['skill.charge','skill.crystal'],scale('hp',.125)),'月感电与月结晶附加值'),display(flat('skill.bloom',scale('hp',.025)),'月绽放附加值')))),
  unlock('c6',toggle('moonlit','六命 · 在月之领域触发月曜反应','对应元素暴击伤害提高 80%，持续 8 秒，同元素不叠加',
    mod('hydro','cd',.8),when(s=>gravity(s)===1,mod('electro','cd',.8)),
    when(s=>gravity(s)===2,mod('dendro','cd',.8)),when(s=>gravity(s)===3,mod('geo','cd',.8)))),
  passive('借汝月光',base(tides,scale('hp',.000002,.07)),
    elevation(tides,s=>columbinaElevation(s.c))),
]

const horse:Target[] = ['skill.stride','skill.fourth','burst.crystal']
const shift = (s:State) => !!s.get('moonShift')
const mounted = (s:State) => s.get('radiance')>=70
// https://library.keqingmains.com/characters/geo/zibai — Phase Shift Radiance
export const zibai:Condition[] = [
  active(shift,points('radiance','时隙浮光',c=>'至少 70 点可施放灵驹飞踏'+(c>=6?'，六命消耗全部浮光':''),100,100,
    when(s=>!mounted(s),hide(E(1))))),
  active(mounted,passive('灵驹飞踏',lunarStrike('skill.stride','灵驹飞踏 · 第二段','skill','lunarCrystallize',talent('skill',2),'def'))),
  active(s=>shift(s)&&fullMoon(s),passive('满辉 · 月转时隙',
    lunarStrike('skill.fourth','月转时隙 · 第四段额外攻击','skill','lunarCrystallize',talent('skill',3),'def'))),
  passive('旧日权能',lunarStrike('burst.crystal','技能第二段','burst','lunarCrystallize',talent('burst',2),'def'),defBlessing(horse)),
  active(mounted,unlock('a1',toggle('moonfall','太阴降生效',c=>'灵驹飞踏第二段追加防御力的 60%'+(c>=2?'，二命满辉时再追加 550%':''),
    display(flat('skill.stride',s=>s.panel.def*(.6+(s.c>=2&&fullMoon(s)?5.5:0))),'灵驹飞踏第二段附加值')))),
  active(mounted,unlock('c1',toggle('first','一命 · 本次为首次灵驹飞踏','月转时隙中仅首次飞踏的第二段月结晶伤害提高 220%',display(benefit('skill.stride',2.2),'灵驹飞踏第二段月结晶增伤')))),
  active(shift,gated('c2','二命 · 月转时隙',display(benefit(horse,.3),'月结晶增伤',undefined,'moonShift'))),
  active(s=>shift(s)&&fullMoon(s),unlock('c4',toggle('fourth','四命 · 月涣华生效','飞踏命中后下一轮普攻第四段额外伤害提高至原本的 250%',multi('skill.fourth',2.5)))),
  active(mounted,gated('c6','六命 · 过量浮光',
    display(elevation(horse,s=>(s.get('radiance')-70)*.016),'月结晶伤害擢升',.48,'radiance'))),
]

const lumi:Target[] = ['skill.hammer','skill.megaton']
export const linnea:Condition[] = [
  active(s=>s.get('lumi')===1,toggle('cageNearby','露米附近有月笼','捶捶乱打后另计一次月结晶伤害',
    lunarStrike('skill.hammer','露米加力重锤','skill','lunarCrystallize',talent('skill',2),'def'))),
  active(s=>s.get('lumi')===2,passive('究极厉害形态',
    lunarStrike('skill.megaton','露米百万吨重锤','skill','lunarCrystallize',talent('skill',3),'def'))),
  active(s=>s.get('lumi')===2||!!s.get('cageNearby'),unlock('c1',stacks('record','一命 · 历览编录剩余层数',c=>'月结晶消耗一层，百万吨重锤可额外消耗至多五层'+(c>=6?'，六命双倍消耗':''),18,
    display(flat(lumi,s=>s.n>0?s.panel.def*.75*(s.c>=6?1.5:1):0),'月结晶附加值'),
    display(flat('skill.megaton',s=>s.panel.def*1.5*Math.min(5,Math.floor(Math.max(0,s.n-1)/(s.c>=6?2:1)))*(s.c>=6?1.5:1)),'百万吨重锤额外附加值')))),
  passive('栖地考察',defBlessing(lumi),when(s=>!!s.get('cage'),display(mod('skill.megaton','cd',1.5),'百万吨重锤暴击伤害',undefined,'cage')),
    when(s=>s.c>=6&&fullMoon(s),elevation(lumi,.25))),
]

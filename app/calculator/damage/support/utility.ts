import { columbinaElevation } from '../config/characters/lunar.ts'
import { colors, elements } from '../config/characters/modern-common.ts'
import type { SupportContext, SupportRow } from './types.ts'
import { energyRows } from './utility-energy.ts'
import { resolvedGains } from './utility-gains.ts'
import { coefficients } from './sustain-math.ts'

const E='skill', Q='burst', N='normal'
type Slot=SupportRow['group']
const decimal=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2}).format

// Non-damage effects never enter the hit list. A party bonus is presented
// once per eligible recipient. It must not be applied again to the actor.
export function utility(ctx:SupportContext):SupportRow[] {
  const rows:SupportRow[]=[]
  const {build,base,panel,scene,key,param}=ctx
  const c=build.constellation, a=build.ascension
  const id=Number(key.slice(5,8))
  const control=(key:string)=>ctx.controls.find(row=>row.key==='actor.'+key)
  const on=(key:string)=>control(key)?.value??0
  const e=(n:number)=>param(E,n), q=(n:number)=>param(Q,n)
  const team=scene.teamEnabled===false?[]:(scene.partyElements??[]).filter(Boolean)
  const moon=scene.teamEnabled!==false && (scene.values['party.moon']??scene.partyTraits?.moon??0)>=2
  const shareEm=Math.max(0,panel.em-(ctx.convertedEm??0))
  function add(key:string,group:Slot,label:string,value:number,note:string,main=false,unit?:SupportRow['unit'],kind:SupportRow['kind']='buff') {
    rows.push({id:'utility.'+key,group,label,value,note,main,unit,kind,action:group===N?'charged':undefined})
  }
  function pct(key:string,group:Slot,label:string,amount:number,note:string,main=false){
    add(key,group,label,100*amount,note,main,'%')
  }
  function reduce(key:string,group:Slot,label:string,amount:number,note:string,main=false){
    add(key,group,label,100*amount,note,main,'%','reduction')
  }
  function inheritHp(group:typeof E | typeof N,label:string,index:number) {
    const ratio=param(group,index)
    add('summon',group,label,panel.hp*ratio,'按生命上限 '+decimal(panel.hp)+' × '+decimal(ratio*100)+'% 计算，仅为召唤物自身耐久。')
  }

  // The reaction blessing improves the party's base damage, independently of
  // ordinary elemental damage, reaction bonus and the final elevation multiplier.
  if(id===116||id===120)pct('blessing',E,'月感电基础伤害提升',Math.min(.14,panel.atk*.00007),'每 100 点攻击力提高 0.7%，上限 14%。')
  if(id===119||id===122)pct('blessing',E,'月绽放基础伤害提升',Math.min(.14,panel.em*.000175),'每点元素精通提高 0.0175%，上限 14%。')
  if(id===126||id===130)pct('blessing',E,'月结晶基础伤害提升',Math.min(.14,panel.def*.00007),'每 100 点防御力提高 0.7%，上限 14%。')
  if(id===125)pct('blessing',E,'月曜反应基础伤害提升',Math.min(.07,panel.hp*.000002),'每 1,000 点生命上限提高 0.2%，上限 7%。')
  if(id===136)pct('blessing',E,'星超导基础伤害提升',Math.min(.14,panel.em*.00028),'每点元素精通提高 0.028%，上限 14%。')
  if(key.endsWith('-冰'))pct('blessing',E,'星烁反应基础伤害提升',Math.min(.07,panel.atk*.000035),'每 100 点攻击力提高 0.35%，上限 7%。')
  if([133,143,147,149,150].includes(id)){
    const name=id===143?'星扩散':id===147?'星超导':'星烁反应'
    pct('blessing',E,name+'基础伤害提升',Math.min(.14,panel.atk*.00007),'每 100 点攻击力提高 0.7%，上限 14%。')
  }
  resolvedGains(ctx,rows,id)
  switch(id){
    case 3:
      if(c>=2)pct('wind',Q,'二命 · 全队攻速提升',.15,'琴获得元素微粒或晶球后，队伍角色的攻击速度与移动速度各提升 15%，持续 15 秒。')
      if(c>=6)reduce('breeze',Q,'六命 · 领域内减伤',.35,'离开蒲公英领域后承受 3 次攻击或 10 秒后失效。')
      break
    case 16:
      if(c>=2)pct('embers',E,'二命 · 攻击速度提升',on('embers')*.05,'炙热余烬当前 '+on('embers')+' 层。每层提高 5% 攻击速度，持续 10 秒。')
      if(c>=6&&on('blade'))pct('blade',E,'六命 · 普攻速度提升',.3,'施放逆焰之刃后 6 秒内，仅强化接下来的两次普攻。')
      break
    case 20:
      if(on('wolf')){
        pct('speed',Q,'雷狼 · 普攻速度提升',q(3),'雷牙持续期间，仅对雷泽自己的普通攻击生效。')
        pct('resistance',Q,'雷狼 · 雷抗提升',q(4),'雷牙持续期间雷泽自身的雷元素抗性提升。')
      }
      pct('sigil',E,'单枚雷之印充能效率提升',e(3),'至多同时持有三枚雷之印。')
      break
    case 21: inheritHp(E,'兔兔伯爵生命上限',1); break
    case 23: if(c>=6&&on('pyronado'))pct('pyronado',Q,'六命 · 全队火伤加成',.15,'旋火轮持续期间对队伍中所有角色生效。');break
    case 24: reduce('targe',Q,'雷兽之盾 · 伤害减免',q(3),'取斫雷 Lv.'+build.talents.burst+' 的减免比例，作用于受到的伤害。',true); break
    case 25: {
      const extra=Math.min(.24,.2*panel.hydro)
      reduce('rainSword',E,'雨帘剑 · 伤害减免',e(3)+extra,'战技 Lv.'+build.talents.skill+' 基础减伤 '+decimal(e(3)*100)+'%，水伤加成 '+decimal(panel.hydro*100)+'% 的 20% 转为额外减伤，额外部分最多 24%。',true)
      break
    }
    case 27:
      inheritHp(E,'璇玑屏耐久度',3)
      if(c>=4)pct('screen',E,'四命 · 全元素抗性提升',.10,'璇玑屏附近角色获得全元素抗性提升。')
      break
    case 29: if(c>=6&&on('delight'))pct('delight',Q,'六命 · 队友火伤加成',.1,'施放爆发后的 25 秒内生效，不包含可莉自身。');break
    case 32:{
      const ratio=q(4)+(c>=1?.2:0)
      const active=on('inspire') && (c>=1 || !control('above70') || on('above70'))
      const trigger=c>=1?'已计入一命额外 20% 基础攻击力。':'零命仅在受益角色生命值高于 70% 时生效。'
      add('inspiration',Q,'鼓舞领域 · 攻击力提升',active?base.atk*ratio:0,
        '基础攻击力 '+decimal(base.atk)+' × '+decimal(ratio*100)+'%，爆发 Lv.'+build.talents.burst+'。'+trigger+(!on('inspire')?'当前未处于领域内。':''),true)
      if(c>=6&&on('inspire'))pct('fire',Q,'六命 · 火伤加成',.15,'领域内的单手剑、双手剑、长柄武器角色获得火元素伤害加成。')
      break
    }
    case 35:
      if(on('herald'))pct('herald',E,'超导与星超导增伤',.5,'辉映·星超导状态下，寒病鬼差持续期间生效。')
      if(on('radiance')===2)pct('swirl',E,'冰扩散与星扩散增伤',.5,'辉映·星扩散状态下，寒病鬼差持续期间生效。')
      if(c>=6)add('insight',Q,'六命 · 队友星烁附加值',panel.atk*6,'其他场上角色通过天赋与技能直接造成星超导或星扩散时，消耗一层洞玄，附加七七攻击力的 600%。')
      break
    case 36:
      if(a>=1&&on('frostField'))pct('frost',E,'领域内普攻速度提升',.08,'领域内的单手剑、双手剑和长柄武器角色生效。')
      if(c>=2&&on('frostField'))pct('frostCd',E,'二命 · 战技与爆发冷却缩减',.15,'领域中施放战技或爆发时生效。')
      break
    case 37:
      inheritHp(E,'冰莲生命上限',1)
      if(a>=4&&ctx.value('a4'))pct('snow',Q,'天地交泰 · 冰伤加成',.2,'降众天华领域内的当前场上角色获得。')
      if(c>=1&&(ctx.value('c1')||ctx.value('arrowHits')))pct('shard',N,'一命 · 冰抗降低',.15,'霜华矢或霜华绽发命中目标后，持续 6 秒。')
      if(c>=4&&ctx.value('c4'))pct('west',Q,'四命 · 目标受到伤害提升',ctx.value('c4')*.05,'领域内每层使目标受到的伤害提高 5%，最多 5 层。')
      break
    case 39:
      if(c>=6&&!on('mix'))pct('mixHeal',Q,'六命 · 受治疗加成',.3,'领域内角色生命值不高于 50% 时生效。')
      if(c>=6&&on('radiance'))pct('mixPolar',Q,'六命 · 超导与星超导增伤',.4,'极星辉域内，处于最烈特调领域时生效。')
      break
    case 41: {
      if(control('mercury')){
        const stacks=on('mercury')
        const bonus=coefficients(ctx).gain('mercury','队友蒸发增伤',stacks*5/100,.15)
        rows.push({id:'utility.mercury',group:N,action:'normal',kind:'buff',label:'水星天的辉光 · 队友蒸发增伤',
          value:bonus*100,unit:'%',note:'魔导·秘仪生效时，普攻或重击命中后获得。当前 '+stacks+' 层，每层 5%，只提高其他队员下一次蒸发伤害，不包含莫娜自身。'})
      }
      break
    }
    case 43:
      if(a>=1)add('catalyst',E,'触发扩散 · 对应元素队友精通',50,'触发扩散或星扩散后，队伍中与扩散元素对应的其他角色获得，持续 8 秒。')
      if(a>=4)add('sharing',E,'小风灵 · 队友精通提升',shareEm*.2,'战技或爆发命中后，其他队员获得砂糖可转化精通 '+decimal(shareEm)+' 的 20%，持续 8 秒。',true)
      if(c>=6&&on('absorb')){
        const name=colors[on('absorb')-1]
        pct('absorb',Q,'六命 · '+name+'伤加成',.2,'大型风灵发生元素转化后，全队获得对应元素伤害加成。')
        pct('witch',Q,'六命 · 魔导角色'+name+'伤加成',.2857142,'已合并六命的基础 20% 与魔导角色额外 8.57142%。')
      }
      break
    case 45: if(a>=4)pct('sharing',Q,'队友暴击率提升',Math.min(.15,Math.max(0,panel.cr)*.15),'施放终命的圣礼时自身暴击率 '+decimal(panel.cr*100)+'% 的 15%，上限 15%，不包含罗莎莉亚。',true); break
    case 46:
      if(a>=1)pct('butterfly',E,'蝶舞结束 · 队友暴击率提升',.12,'彼岸蝶舞结束后 8 秒内生效，不包含胡桃。')
      if(c>=4)pct('blood',E,'四命 · 队友暴击率提升',.12,'带有血梅香的敌人被击败后的 15 秒内，不包含胡桃。')
      break
    case 47:
      if(c>=2&&on('field'))add('field',Q,'二命 · 领域精通提升',200,'流风秋野内场上角色获得，万叶自身两项精通加成不叠加。')
      if(a>=4){
      let recorded=false
      for(const [i,element] of elements.entries()){
        const gain=control('swirl.'+element)?.gains?.find(g=>g.stat===element)
        if(!gain)continue
        recorded=true
        const slot=on('skillElement')===i+1?E:Q
        pct('swirl.'+element,slot,'风物之诗咏 · '+colors[i]+'伤加成',gain.value,
          (gain.basis??[]).join('，')+'，每点精通提供 0.04% 对应元素增伤，持续 8 秒。',true)
      }
      if(!recorded)pct('swirl',E,'触发扩散后 · 对应元素增伤',shareEm*.0004,
        '预计扩散时可转化精通 '+decimal(shareEm)+' × 0.04%。未指定扩散元素时仅显示可提供的增伤，未加到当前攻击。',true)
    }break
    case 49: if(a>=4)pct('blaze',Q,'队友攻击力提升',.10+.01*on('tricks'),'施放爆发时提高 10%，每层袖火百景图再增加 1%，不包括宵宫。'); break
    case 52:
      pct('eyeCost',E,'恶曜之眼 · 每点能量增伤',e(4),'按受益角色爆发能量乘此倍率计算，所需能量与实际恢复的能量无关。')
      if(c>=4)pct('musouAtk',Q,'四命 · 队友攻击力提升',.3,'梦想一心结束后持续 10 秒，不包括雷电将军。')
      break
    case 57: inheritHp(E,'阿丑生命上限',2); break
    case 59: if(a>=4)add('wind',E,'队友精通提升',80,'勠心拳命中敌人后的 10 秒内生效，不包括鹿野院平藏。'); break
    case 62:
      pct('debuff',E,'目标攻击力降低',e(3),'冰尘雪野命中后降低目标攻击力。')
      if(a>=1&&on('hunter'))pct('hunter',E,'队友攻击力提升',.08,'获得线圈后队伍中其他角色的攻击力提升。')
      break
    case 63: if(a>=4&&on('quill'))pct('quill',E,on('quill')===1?'点按 · 战技与爆发增伤':'长按 · 普攻、重击与下落增伤',.15,'依当前冰翎施放方式决定生效攻击类型。'); break
    case 64: if(c>=6&&on('formation'))pct('speed',Q,'六命 · 普攻速度提升',.12,'飞云旗阵状态下生效。');break
    case 66: if(c>=4&&on('garden'))pct('speed',Q,'四命 · 普攻速度提升',.15,'施放神里流·水囿后为队友提高普通攻击速度。');break
    case 67: if(c>=4)add('kitten',Q,'四命 · 队友精通提升',60,'施放猫猫秘宝后 12 秒内生效，不包括柯莱。');break
    case 68: if(c>=4){
      pct('lampHeal',Q,'四命 · 低生命受治疗加成',.5,'连接角色生命值低于 50% 时生效。')
      pct('lampEr',Q,'四命 · 低能量充能效率提升',.3,'连接角色能量低于 50% 时生效。')
    }break
    case 72: if(on('crown'))pct('prayer',Q,'元素普攻增伤',q(3)+(a>=4?panel.hp*.000005:0),'爆发基础增伤 '+decimal(q(3)*100)+'%'+(a>=4?'，每 1,000 点生命上限额外增加 0.5%。':'。'),true);break
    case 73: if(c>=2){
      pct('quicken',E,'二命 · 激化后防御力降低',.3,'蕴种印标记的敌人受原激化、超激化或蔓激化反应影响后的 8 秒内生效。')
      pct('critical',E,'二命 · 燃烧与绽放类暴击率',.2,'作用于蕴种印标记目标，燃烧、绽放、超绽放、烈绽放的暴伤为 100%。')
      pct('lunarCrit',E,'二命 · 月绽放暴击率提升',.1,'对蕴种印标记目标造成的月绽放伤害同时提升 20% 暴伤。')
    }break
    case 78: if(c>=4)add('mirror',Q,'四命 · 队友精通提升',30*on('consumed'),'施放爆发时每消耗一枚琢光镜使附近其他角色精通提升 30 点，持续 15 秒。');break
    case 79:
      reduce('mitigation',E,'净焰剑狱 · 伤害消解',e(5),'领域内当前角色受到的这部分伤害转入赤鬃之血，由迪希雅在 10 秒内承担。',true)
      if(a>=1)reduce('redmaneReduction',E,'回收剑狱 · 赤鬃之血减伤',.6,'战技或爆发回收净焰剑狱后的 6 秒内，仅降低迪希雅承担的赤鬃之血伤害。')
      add('redmane',E,'赤鬃之血上限',panel.hp*e(6),'生命上限 '+decimal(panel.hp)+' × '+decimal(e(6)*100)+'%。')
      break
    case 80: if(!control('wind')||on('wind'))pct('speed',E,'灵风 · 攻击速度提升',e(4),'按战技等级提高处于灵风状态的场上角色攻击速度。',true);break
    case 84: inheritHp(N,'怪笑猫猫帽生命上限',13);break
    case 86: if(c>=4){
      const polar=on('radiance')||on('polarField')
      if(polar)reduce('self',E,'四命 · 自身减伤',.25,'辉映·星超导期间莱欧斯利自身受到的伤害降低。')
      if(polar||scene.values.backstage)pct('speed',E,'四命 · 队友攻击速度提升',.1,'辉映·星超导期间，或位于后台受到溢出治疗后的 6 秒内生效。')
      if(polar||!scene.values.backstage)pct('selfSpeed',E,'四命 · 自身攻击速度提升',.2,'辉映·星超导期间，或位于场上受到溢出治疗后的 4 秒内生效。')
    }break
    case 89:{
      const n=Math.min(on('fanfare'),q(4)+(c>=1?100:0))
      pct('care',Q,'气氛值 · 全队受治疗加成',n*q(6),'当前有效气氛值 '+n+' 点，每点提高 '+decimal(q(6)*100)+'% 受治疗加成。')
      break
    }
    case 90:
      if(a>=4&&on('tactics'))pct('support',E,'火雷角色攻击力提升',Math.min(.4,panel.hp*.00001),'发射超量装药弹头后，生命上限每 1,000 点提升攻击力 1%，最多 40%。',true)
      break
    case 95: if(a>=1){
      const rate=c>=1?.1:.08, cap=c>=1?3500:2800
      add('rest',E,'后台队友战技附加值',Math.min(cap,Math.max(0,panel.hp-30000)*rate),'每消耗一层静养计数，生命上限超过 30,000 的部分每千点增加 '+rate*1000+' 点，最多 '+cap+' 点。',true)
    }break
    case 96: if(a>=4)pct('ashes',E,'全元素与物理抗性提升',Math.min(.2,Math.max(0,panel.atk-1000)*.0001),'攻击力超过 1,000 的部分每 100 点提高抗性 1%，最高 20%。');break
    case 99: if(control('case'))pct('burning',E,'全队燃烧火抗提升',.85,'柔灯之匣存在期间，仅对燃烧伤害生效。');break
    case 103: {
      const samples=team.filter(el=>colors.includes(el))
      const active=new Set(samples.length>=2&&a>=1?samples:[])
      if(c>=2||samples.length<3&&(on('skates')||active.size>0))active.add('岩')
      if(active.size)pct('sampler',E,[...active].join('、')+'抗降低',e(2),'岩采样按夜魂加持和命座判定。转换至少两枚且解锁突破天赋时，按蓄满夜魂并激活采样计算，同元素不重复叠加。',true)
      if(c>=2){
        pct('geo',E,'二命 · 岩角色增伤',.5,'岩元素源音采样始终激活。')
        if(active.has('火'))pct('pyro',E,'二命 · 火角色攻击力提升',.45,'火元素源音采样激活时生效。')
        if(active.has('水'))pct('hydro',E,'二命 · 水角色生命上限提升',.45,'水元素源音采样激活时生效。')
        if(active.has('冰'))pct('cryo',E,'二命 · 冰角色暴伤提升',.6,'冰元素源音采样激活时生效。')
        if(active.has('雷'))add('energy.electro',E,'二命 · 雷元素队员回能',25,'雷元素源音采样激活时生效。',false,undefined,'energy')
        if(active.has('雷'))add('electro',E,'二命 · 雷角色爆发冷却缩减',6,'雷元素源音采样激活时生效。',false,'秒')
      }
      break
    }
    case 107:
      if(a>=1)pct('frost',E,'冻结或融化后 · 火抗与水抗降低',c>=2?.4:.2,'伊兹帕帕存在时触发冻结或融化，对受影响敌人生效 12 秒。',true)
      if(c>=1)add('star',E,'一命 · 星刃附加值',shareEm*2,'当前场上其他角色每消耗一层星刃，提高茜特菈莉元素精通 200% 的伤害。')
      if(c>=2)add('shield',E,'二命 · 队友精通提升',250,'受白曜护盾庇护或伊兹帕帕跟随的其他角色生效。')
      if(c>=6)pct('mystery',E,'六命 · 火水伤害提升',.015*on('mystery'),'每点秘律之数提高 1.5% 火、水伤害，最多 40 点。')
      break
    case 109: if(on('dream')){
      pct('dreamStar',E,'梦浮 · 星扩散增伤',panel.em*e(6)/100,'按命中时每 100 点元素精通提高星扩散伤害。')
      if(c>=2)pct('dreamTeam',E,'二命 · 队友火水冰雷增伤',shareEm*.0004,'每点可转化精通提高其他队员对应元素伤害 0.04%，梦浮结束后失效。')
    }break
    case 110: if(c>=2&&a>=1&&on('standard')&&scene.values.backstage)pct('standard',Q,'二命 · 场上角色攻击力提升',.3,'标准动作生效且伊安珊位于后台时生效。'); break
    case 112: if(c>=2)add('dish',E,'二命 · 冷煮冰伤附加值',2.4*panel.atk,'低温冷藏模式下，其他场上角色每消耗一层冷煮，附加爱可菲攻击力 240% 的冰伤。');break
    case 114:
      if(c>=6&&on('seven'))reduce('slash',E,'六命 · 极恶技·斩受击减伤',.8,'七相一闪模式下受击时消耗一层极恶技·斩，仅降低此次承受的伤害。')
      break
    case 115: if(a>=4||c>=6)pct('favor',Q,'西风之眷 · 攻击速度提升',(a>=4?Math.min(.2,panel.hp*.000005):0)+(c>=6?.1:0),
      '当前场上角色受西风之眷影响时，每 1,000 点生命上限提升 0.5%，最多 20%。'+(c>=6?'六命额外提高 10%。':''),true);break
    case 119:
      if(on('gleam')){
        pct('moonCr',E,'满辉 · 月绽放暴击率提升',.1,'战技施放后的 20 秒内生效。')
        pct('moonCd',E,'满辉 · 月绽放暴伤提升',.2,'战技施放后的 20 秒内生效。')
      }else if(on('light')){
        pct('lightCr',E,'初辉 · 绽放类暴击率',.15,'战技施放后 20 秒内，绽放、超绽放及烈绽放可以暴击，暴伤固定为 100%。')
      }
      if(c>=2&&moon)pct('moonBloom',Q,'二命 · 满辉月绽放增伤',.4,'满辉时为所有队员提供。')
      break
    case 123:
      if(c>=1&&on('aspect')!==2)add('cycleTeam',Q,'一命 · 轮变启迪附加值',panel.atk*.6,'白化法后其他角色各获得 20 层，场上消耗一层时追加杜林攻击力的 60%。')
      break
    case 124:
      if(on('fluff')){
        pct('moonCr',E,'六命 · 月兆角色暴击率提升',.05,'满辉且秘藏瓶装满后 20 秒内生效。')
        pct('moonCd',E,'六命 · 月兆角色暴伤提升',.4,'满辉且秘藏瓶装满后 20 秒内生效。')
      }
      break
    case 125:
      if(c>=1)pct('moonElevation',E,'全队月曜反应伤害擢升',columbinaElevation(c),'合并当前已解锁命座的擢升，独立于月曜基础伤害与增伤。')
      if(c>=6&&on('moonlit'))pct('moonCd',Q,'六命 · 反应元素暴伤提升',.8,'月之领域中触发月曜反应后，参与反应的对应元素暴伤提高 80%，同元素不叠加。')
      break
    case 127:
      if(on('song')){
        const count=Math.min(3,1+team.filter(e=>e==='水'||e==='岩').length)
        const extra=a>=4?[0,.48,.96,1.6][count]!:0
        add('lunarSong',Q,'夜莺之歌 · 月结晶附加值',panel.em*(q(4)+extra),'按元素精通 '+decimal(panel.em)+' × '+decimal(100*(q(4)+extra))+'% 计算，已计入适用的水岩队员加成。',true)
      }
      if(a>=1){
        const enhanced=c>=6
        const note=(enhanced?'六命强化执灯之誓。':'')+'施放战技或爆发后 20 秒内，仅对其他队员生效。'
        pct('vowCr',E,'执灯之誓 · 队友岩伤暴击率',enhanced?.1:.05,note)
        pct('vowCd',E,'执灯之誓 · 队友岩伤暴伤',enhanced?.3:.1,note)
        if(moon)add('vowEm',E,'满辉 · 队友精通提升',enhanced?80:50,'满辉时，处于执灯之誓的队员额外获得精通。'+note)
      }
      break
    case 128:
      if(c>=4&&on('gale'))pct('gale',E,'四命 · 风伤与'+colors[on('gale')-1]+'伤提升',.2,'触发对应元素的扩散反应后持续 10 秒。')
      break
    case 130: if(a>=4)add('gift',E,'元素精通提升',panel.def*.05,'提升值为莉奈娅防御力的 5%。在场角色为月兆角色时提供给该角色，否则提供给莉奈娅。',true);break
    case 131: {
      const gift=control('gift')?.gains?.find(g=>g.stat==='atk')
      const extra=control('blessing')?.gains?.find(g=>g.stat==='atk')
      if(gift)add('guidance',E,extra?'圣祝之引 · 攻击力提升':'虚己之赐 · 攻击力提升',gift.value+(extra?.value??0),
        [...gift.basis??[],'基础加成 '+decimal(gift.value)+' 点',...(extra?['升变额外提升 '+extra.value+' 点']:[])].join('，'),true)
      break
    }
    case 132: if(a>=4)pct('encourage',E,'振铃鼓舞 · 队友增伤',Math.min(.5,Math.max(0,panel.atk-2000)*.00025),'转化后的狩灾誓锤命中时，攻击力高于 2,000 的部分每点提高队友伤害 0.025%，上限 50%。',true);break
    case 133:
      if(c>=1&&on('power')<100&&!on('overheated'))pct('beam',E,'一命 · 全队星烁伤害提升',.3,'处于解算模式期间生效。')
      break
    case 136:
      if(c>=6)pct('superconduct',E,'六命 · 全队星超导伤害擢升',.2,'队伍中附近所有角色生效。')
      break
    case 137: if(c>=6&&on('shell')){
      pct('shellCr',Q,'六命 · 雷伤暴击率提升',.1,'抵近轰击或雷霰重弹命中目标后的 7 秒内生效。')
      pct('shellCd',Q,'六命 · 星超导雷伤暴伤提升',.4,'对标记目标造成的雷元素星超导反应伤害生效。')
    }break
    case 140:
      if(a>=1)pct('wind',E,'流荡风旋 · 风抗降低',.35,'创造或引爆流荡风旋时，对附近敌人生效 6 秒。')
      if(c>=2&&on('duet')===2)pct('windCd',E,'二命 · 星扩散暴伤提升',.6,'唤春角笛攻击后 5 秒内，风旋生效时替代水冰暴伤。')
      if(c>=6&&on('song')){
        pct('elements',Q,'六命 · 水冰伤害提升',.6,'遥久之歌持续期间对附近队伍角色生效。')
        pct('star',Q,'六命 · 星扩散伤害擢升',.25,'遥久之歌持续期间对附近队伍角色生效。')
      }
      break
    case 147:
      if(c>=6&&on('anchor'))pct('anchorTeam',E,'六命 · 全队星超导伤害擢升',.15,'准雷定锚存在期间生效。')
      break
    case 149:
      if(a>=4)pct('swirlBase',E,'星扩散基础反应系数提升',.1,'星扩散的基础反应系数提高 10%，与星烁基础伤害提升分别结算。')
      if(c>=2){
        if(!on('grace'))pct('starCd',E,'二命 · 全队星烁暴伤提升',.5,'慈爱加护下施放极星圣裁后的 30 秒内生效。')
        pct('starElevation',E,'全队星烁伤害擢升',c>=6&&!on('grace')?.15:.05,'二命提供 5% 全队星烁反应伤害擢升。'+(c>=6?'六命慈爱加护下再提高 10%。':''))
      }
      break
    case 150:
      if(c>=4&&on('dream'))pct('dreamTeam',Q,'四命 · 队友星烁伤害提升',q(3)*.5,'队友获得雪鹄之梦效果的 50%，不包括奥黛塔自身。')
      break
  }
  if(c>=6&&moon){
    if(id===119)pct('elevation',Q,'六命 · 全队月绽放伤害擢升',.25,'满辉时为附近全队提供。')
    if(id===120)pct('elevation',Q,'六命 · 全队月感电伤害擢升',.10,'满辉时为附近全队提供，不含菲林斯个人擢升。')
    if(id===130)pct('elevation',E,'六命 · 全队月结晶伤害擢升',.25,'满辉时为附近全队提供。')
  }
  energyRows(ctx,rows,id)
  return rows
}

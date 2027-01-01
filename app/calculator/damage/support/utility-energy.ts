import type { SupportContext, SupportRow } from './types.ts'

type Slot = SupportRow['group']
type Unlock = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 'a1' | 'a4'
type Event = [group:Slot, unlock:Unlock, label:string, energy:number, note:string, action?:SupportRow['action']]

// Flat refunds are per successful event. They are independent of particles and
// energy recharge, unless an explicit talent below scales the amount with ER.
const refunds:Partial<Record<number, Event[]>> = {
  6: [['skill',1,'长按苍雷 · 每名敌人',2,'每次施放最多恢复 10 点。']],
  14: [['skill',1,'每 10 秒',1,'芭芭拉自身每 10 秒恢复一次，不要求歌声之环存在。'],['normal',4,'重击 · 每名敌人',1,'一次重击至多恢复 5 点。','charged']],
  15: [['burst',6,'施放爆发',15,'施放凛冽轮舞时返还。']],
  20: [['burst',0,'提前退场回能上限',10,'雷狼提前消失时，按剩余持续时间返还，数值为上限。']],
  22: [['burst','a4','暴风之眼结束',15,'效果结束时温迪自身恢复，发生元素转化时对应元素的队员也各恢复相同数值。']],
  25: [['burst',6,'强化剑雨命中',3,'每两次剑雨攻击后的下一次强化剑雨命中时恢复一次。']],
  29: [['normal','a4','重击暴击 · 全队',2,'重击造成暴击后为全队各恢复一次。','charged'],['burst',6,'其他队员每 3 秒',3,'轰轰火花持续期间，不包括可莉自身。']],
  33: [['skill',2,'击败断流目标',4,'带有断流标记的敌人被击败时为达达利亚恢复。']],
  35: [['skill',1,'鬼差命中标记目标',2,'寒病鬼差命中度厄真符标记的敌人时恢复。']],
  36: [['skill',4,'命中冰附着目标',1,'任意攻击命中受冰元素影响的敌人时恢复，每 2 秒至多一次。']],
  37: [['normal',1,'霜华矢命中',2,'每次二段蓄力射击只返还一次，箭与绽发同时命中不叠加。','charged']],
  38: [['skill',1,'刹那之花绽放',1.2,'每次刹那之花绽放时为阿贝多恢复。']],
  39: [['burst',1,'最烈特调结束',15,'效果结束时为迪奥娜恢复。']],
  45: [['skill',4,'战技暴击',5,'噬罪的告解造成暴击时恢复，一次施放只触发一次。']],
  47: [['skill',4,'点按千早振',3,'能量低于 45 点时触发。'],['skill',4,'长按千早振',4,'能量低于 45 点时触发。'],['skill',4,'滑翔每秒',2,'能量低于 45 点时滑翔，每秒恢复一次。']],
  50: [['burst',4,'施放爆发',15,'施放真红炽火之大铠后恢复。']],
  53: [['skill',4,'在场扩散',1.2,'早柚在场上触发扩散或星扩散时恢复。']],
  54: [['burst',4,'羽衣普攻命中',.8,'仪来羽衣状态下的普通攻击命中敌人时触发。']],
  58: [['skill',4,'杀生樱落雷',8,'落雷命中敌人后恢复，每 5 秒至多一次。']],
  59: [['burst',4,'首次聚风真眼',9,'首次爆发恢复 9 点，此后每次再恢复 1.5 点，一次聚风蹴最多恢复 13.5 点。']],
  66: [['burst','a4','后台每秒',2,'神里绫人在后台且能量低于 40 点时，每秒恢复一次。']],
  70: [['skill',4,'第三段舞步命中',15,'翩转状态下的第三段舞步命中敌人时恢复。']],
  71: [['burst',4,'雷反应 · 其他队员',3,'启途誓使状态下触发命座指定反应后，为其他队员各恢复一次。'],['burst',4,'偕日共升 · 赛诺',20,'偕日共升下其他角色触发指定反应时恢复，每 18 秒至多一次。']],
  74: [['skill',2,'单枚飞星命中',1,'每枚飞星命中敌人后最多恢复一次。']],
  75: [['skill','a1','接触雷 · 每次命中',.8,'拾玉得花接触雷元素后，普攻与重击命中时恢复，每 0.2 秒至多一次。']],
  76: [['skill',4,'风涡首次命中',2,'风压坍陷的风涡命中一名敌人恢复 2 点，每多一名再恢复 0.5 点，上限 4 点。']],
  77: [['burst',2,'白玉萝卜命中',3,'桂子仙机状态下，萝卜炸裂命中敌人时恢复，每 0.8 秒至多一次。']],
  79: [['burst',4,'炽鬃拳或焚落踢',1.5,'炽鬃拳与焚落踢命中敌人时为迪希雅恢复。']],
  80: [['burst',4,'鹰翎治疗',3,'每次鹰翎治疗时为米卡恢复，一次爆发最多触发 5 次。']],
  84: [['normal','a1','猫猫帽命中',3,'通过消耗生命值时发射的隐具魔术箭召唤的怪笑猫猫帽命中敌人。','charged']],
  88: [['burst',4,'命中带印记敌人',2,'命中带有瞬时剪影或聚焦印象的敌人时恢复，每 20 秒至多 5 次。']],
  89: [['skill',4,'孤心沙龙触发',4,'沙龙成员命中或众水的歌者治疗时恢复，每 5 秒至多一次。']],
  90: [['skill',1,'超载 · 在场队友',6,'处于协同战法的在场队友触发超载时恢复，不包括夏沃蕾。']],
  92: [['skill',4,'踏云献瑞命中',2,'踏云献瑞的坠地冲击命中敌人时恢复。']],
  96: [['burst',4,'回收血偿勒令',15,'成功回收时恢复，每 10 秒至多一次。']],
  100: [['skill',1,'晶片或月结晶',3,'队伍角色获得晶片或触发月结晶时为卡齐娜恢复，每 5 秒至多一次。']],
  101: [['skill',4,'环绕射击或贯鳞炮',5,'夜魂加持下进行环绕射击或施放迴猎贯鳞炮，每 2.8 秒至多一次。']],
  102: [['skill',4,'获得豚豚球',8,'需解锁耐热型淡水豚豚。']],
  104: [['burst',4,'溢光索魂弹命中',1.5,'单颗溢光索魂弹命中时为恰斯卡恢复。']],
  105: [['skill','a4','在场角色命中',3,'灵相的触媒生效时，场上角色普攻、重击或下落攻击命中，欧洛伦在后台时也恢复相同能量。'],['burst',4,'施放黯声回响',8,'施放元素爆发后为欧洛伦自己恢复。']],
  107: [['skill',4,'黑星爆炸',8,'霜陨风暴额外召唤的宿灵之髑·黑星爆炸时恢复，每 8 秒至多一次。']],
  109: [['burst',4,'拾取点心',5,'每次拾取梦见风名物点心时恢复，一次爆发至多触发 4 次。']],
  110: [['burst',1,'消耗 6 点夜魂',15,'战斗中夜魂加持状态下，每 18 秒至多恢复一次。']],
  111: [['normal',2,'坠地冲击命中',11.5,'下落攻击的坠地冲击命中敌人时恢复。','plunge'],['burst',6,'进入极限驱动',30,'进入极限驱动状态时为瓦雷莎恢复。']],
  112: [['burst',4,'康复食疗触发',2,'触发额外治疗时恢复，几率等于爱可菲的暴击率。']],
  113: [['skill',1,'援护射击命中',6,'命中敌人时恢复，每 8 秒至多一次。']],
  115: [['burst',1,'每层祝颂',2.5,'每获得一层祝颂为塔利雅恢复一次。']],
  116: [['skill',4,'触发月感电',5,'队伍中自己的角色触发月感电反应时恢复，每 4 秒至多一次。']],
  119: [['skill',4,'霜林圣域命中',4,'霜林圣域的攻击命中敌人时恢复，每 5 秒至多一次。']],
  120: [['skill',1,'触发月感电',8,'队伍中的角色触发月感电时恢复，每 5.5 秒至多一次。']],
  121: [['skill',4,'妙思捕手命中',10,'战技命中敌人后恢复，每 10 秒至多一次。']],
  124: [['skill',0,'软绒绒猫猫球命中',2,'每 3.5 秒至多恢复一次。'],['burst',4,'协调器元素转化',4,'爆发中的猫型家用互助协调器发生元素转化时恢复。']],
  125: [['skill',4,'引力干涉触发',4,'触发引力干涉时为哥伦比娅恢复。']],
  126: [['skill',0,'夜间脱战每 2 秒',1,'仅夜间 18 时至 6 时且脱离战斗时生效。']],
  127: [['skill',1,'触发岩元素反应',12,'叶洛亚在场上触发岩元素相关反应后恢复，每 15 秒至多一次。']],
  129: [['skill',4,'切换奇谋状态',15,'若能量已满，改为接下来 15 秒内施放裁罚遂成后恢复，二者只计一次。']],
  132: [['skill',1,'转化后誓锤命中',2,'元素转化后的狩灾誓锤命中时恢复，每 1.8 秒至多一次。']],
  136: [['skill',1,'创造递变信标',10,'创造递变信标时为米提亚恢复，每 8 秒至多一次。']],
  147: [['skill',1,'施放特殊战技',20,'施放荡除之志或护持之志时恢复，每 14 秒至多一次。'],['burst',4,'星超导 · 其他角色',3,'御卫护盾庇护下的在场角色造成星超导伤害时触发，每 3.5 秒至多一次。']],
  148: [['skill',1,'队伍雷反应',15,'队伍附近角色触发雷元素相关反应时恢复，每 18 秒至多一次。']],
}

export function energyRows(ctx:SupportContext, rows:SupportRow[], id:number) {
  const { build, param, panel, scene } = ctx
  const c=build.constellation, a=build.ascension
  const get=(key:string)=>ctx.controls.find(o=>o.key==='actor.'+key)?.value??0
  const skill=(i:number)=>param('skill',i), burst=(i:number)=>param('burst',i)
  function energy(name:string, group:Slot, label:string, value:number, note:string, main=false, action?:SupportRow['action']) {
    rows.push({id:'utility.energy.'+name, group, label:label.endsWith('上限')?label:label+'回能', value, kind:'energy', note, main, action})
  }
  refunds[id]?.forEach(([group,gate,label,amount,note,action],i)=>{
    if (typeof gate==='number' ? c<gate : a<Number(gate[1])) return
    if (id===102 && a<1 || id===125 && !get('gravity')) return
    // The bottle's converted shot and the coordinator's infusion both
    // require Ascendant Gleam. Fire is choice 0 for the bottle, not "off".
    if (id===124 && (group==='skill' ? !ctx.controls.some(c=>c.key==='actor.ball') : !get('coordinator'))) return
    const prefix = typeof gate==='number' && gate ? '〇一二三四五六'[gate]+'命 · ' : ''
    energy('refund'+i,group,prefix+label,amount,note,false,action)
  })
  switch(id) {
    case 3: if(a>=4) energy('breeze','burst','听凭风引',burst(8)*.2,'按爆发能量消耗的 20% 返还。'); break
    case 20: {
      energy('sigil','skill','每枚雷之印',skill(4),'长按战技或施放爆发清除雷之印时，每枚独立计算，至多 3 枚。')
      if(get('overflow')) energy('overflow','burst','雷之印溢出',7,'魔导·秘仪期间雷之印溢出引发落雷时恢复。')
      break
    }
    case 24: {
      const stacks=get('perfect')?2:get('counter')
      energy('tide','skill','长按捉浪命中',8*stacks,'每层积攒的力量恢复 8 点，当前 '+stacks+' 层，每 15 秒至多一次。')
      break
    }
    case 33: energy('arrow','burst','远程爆发',burst(4),'仅限远程状态下施放魔弹一闪。'); break
    case 35: if(c>=1&&(get('radiance')||get('polarField')))energy('radiant','skill','一命 · 辉映额外',6,'辉映·星烁下寒病鬼差的攻击或协同攻击命中，每 6 秒至多一次。'); break
    case 52: {
      const extra = a>=4 ? .6*Math.max(0,panel.er-1) : 0
      const once = burst(17)*(1+extra)
      const description='爆发 Lv.'+build.talents.burst+' 每次基础恢复 '+burst(17)+' 点'+(a>=4?'，充能效率 '+ +(panel.er*100).toFixed(2)+'%，额外恢复 '+ +(extra*100).toFixed(2)+'%':'')+'。'
      energy('musou','burst','梦想一心 · 每人单次',once,description+'每秒至多一次。')
      energy('musouTotal','burst','梦想一心 · 每人 5 次',once*5,description+'按每名队员触发满 5 次计算。',true)
      break
    }
    case 56: if(a>=4)energy('tengu','skill','御公仪 · 全队单次',panel.er*1.2,'天狗咒雷·伏命中时，每 100% 元素充能效率为每名队员恢复 1.2 点能量。'); break
    case 57: if(c>=2) {
      const n = Math.min(3,1+(scene.teamEnabled===false ? 0 : scene.partyElements?.filter(e=>e==='岩').length??0))
      energy('oni','burst','二命 · 施放爆发',6*n,'含自身共计 '+n+' 名有效岩元素角色，每人恢复 6 点，最多 18 点。')
      break
    }
    break
    case 58: if(c>=1)energy('sakura','burst','一命 · 天狐霆雷',8*get('sakura'),'每引发一次天狐霆雷恢复 8 点，按当前杀生樱数量计算。'); break
    case 68:
      if(a>=4) energy('interest','skill','利上加利 · 自身',Math.min(15,panel.er*5),'断除烦恼炮或售后服务弹命中时，每 100% 充能效率恢复 5 点，每次施放最多一次，上限 15 点。')
      energy('lamp','burst','连接角色每次',burst(4),'按卡萨扎莱宫的无微不至的天赋等级计算，连接角色每次获得的能量。',true)
      break
    case 85: if(c>=2)energy('pressure','skill','二命 · 高压粉碎',get('pressure')===4?3:2,'通常恢复 2 点，四阶压力时改为恢复 3 点。'); break
    case 91: if(c>=1)energy('shell','skill','一命 · 消耗裂晶弹片',Math.min(3,get('shrapnel'))*3,'每消耗一枚恢复 3 点，一次施放最多恢复 9 点。'); break
    case 95: energy('bond','skill','清除生命之契回能上限',5,'每清除 2,000 点生命之契恢复 1 点，清除 10,000 点时达到上限。'); break
    case 97:
      energy('reaction','skill','触发指定反应',skill(2),'战技触发天赋所列的雷元素相关反应时恢复。')
      if(c>=6&&a>=1) energy('bolt','normal','六命 · 贯影箭回能上限',20,'命中后返还本次瞄准射击消耗的能量，最多 20 点，每 15 秒至多一次。',false,'charged')
      break
    case 123: energy('alchemy','skill','进入转变状态',skill(5),'战斗中进入白化之是或黑度之否时恢复，每 6 秒至多一次。'); break
    case 125: if(c>=1 && get('gravity')===1&&scene.teamEnabled!==false&&(scene.values['party.moon']??scene.partyTraits?.moon??0)>=2)energy('charged','skill','一命 · 月感电在场角色',6,'触发月感电对应的引力干涉时恢复。'); break
    case 137: if(c>=1) {
      const spent=get(c>=4?'impactC4':'impact')
      energy('mortar','normal','一命 · 抵近轰击',spent<40?0:Math.min(15,6+1.5*Math.floor((spent-40)/10)),'消耗 '+spent+' 点冲击势能，达到 40 点后恢复 6 点，超过的部分每 10 点额外恢复 1.5 点，最多 15 点。',false,'charged')
      break
    }
    break
    case 5: case 7:
      switch(ctx.key.split('-')[1]) {
        case '冰': if(c>=1) energy('star','skill','一命 · 星烁命中',5,'造成星烁反应伤害时恢复，每 0.5 秒至多一次。');break
        case '草': if(c>=1) energy('grass','skill','一命 · 战技命中',3.5,'草缘剑命中敌人后恢复。');break
        case '岩': if(c>=4) energy('rock','burst','四命 · 每名敌人',5,'震荡波每命中一名敌人恢复 5 点，一次至多恢复 25 点。');break
        case '水': if(c>=1) energy('drop','skill','一命 · 拾取源水之滴',2,'每拾取一枚源水之滴恢复一次。');break
        case '火': if(a>=4) {
          energy('flame','skill','触发火反应',5,'处于焰烈之槛或灼火之槛的在场角色触发火元素相关反应时恢复，每 12 秒至多一次。')
          energy('night','skill','夜魂迸发',4,'队伍中附近角色触发夜魂迸发时恢复。')
        } break
        case '雷': {
          energy('amulet','skill','丰穰勾玉 · 单枚',skill(2),'拾取丰穰勾玉时恢复。',true)
          if(c>=4)energy('lowAmulet','skill','四命 · 低能量单枚',2*skill(2),'拾取前能量低于 35% 时，恢复量提高 100%。')
          energy('bolts','burst','威光落雷 · 单次',burst(3),'每次命中恢复场上角色的元素能量。',true)
          if(c>=6)energy('strongBolt','burst','六命 · 强化威光落雷',burst(3)+1,'每第三次命中额外恢复 1 点。')
          break
        }
      }
      break
  }
}

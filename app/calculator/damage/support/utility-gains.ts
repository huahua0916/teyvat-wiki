import type { SupportContext, SupportRow } from './types.ts'

// These effects already have a resolved contribution in the character rules.
// Bind by control and stat, so conversions use the combat-time snapshot instead
// of reapplying their formula to a panel that already includes the effect.
type Binding = [field:string, stat:string, label:string, main?:boolean, sourceLabel?:string]
type Slots = Partial<Record<SupportRow['group'], Binding[]>>
const effects: Partial<Record<number,Slots>> = {
  14:{skill:[['ring','hydro','二命 · 场上水伤加成']]},
  21:{burst:[['rain','atkPct','六命 · 攻击力提升']]},
  22:{burst:[['eyeSwirl','bonus','扩散后 · 场上增伤'],['liberty','anemo','四命 · 风伤加成']]},
  23:{skill:[['chili','atkPct','绝云椒椒 · 攻击力提升']]},
  24:{burst:[['stellar','em','辉映 · 场上精通提升']]},
  26:{burst:[['mask','bonus','靖妖傩舞 · 普攻、重击及下落增伤'],['evil','bonus','降魔 · 伤害提升']]},
  27:{skill:[['passScreen','geo','穿屏岩伤加成']]},
  31:{skill:[['ozOverload','atkPct','超载 · 攻击力提升'],['ozHex','em','感电 · 精通提升']]},
  34:{burst:[['sweeping','atk','大扫除 · 攻击力提升']]},
  38:{skill:[['flower','bonus','阳华 · 全队增伤'],['silver','bonus','瑰银 · 魔导增伤'],['domain','bonus','四命 · 下落攻击增伤'],['crystal','bonus','六命 · 领域增伤']],burst:[['wisdom','em','队伍精通提升',true]]},
  39:{burst:[['mix','em','六命 · 场上精通提升']]},
  41:{burst:[['omen','bonus','星异 · 目标受到伤害提升',true],['omen','cr','四命 · 暴击率提升'],['omen','cd','四命 · 魔导角色暴伤提升'],['omenHit','reactionBonus','一命 · 蒸发、感电增伤']]},
  42:{burst:[['starward','cr','天街巡游 · 暴击率提升'],['starward','er','天街巡游 · 充能效率提升']]},
  43:{skill:[['smallWind','bonus','小型风灵 · 全队增伤']],burst:[['largeWind','bonus','大型风灵 · 魔导增伤']]},
  44:{skill:[['riff','physical','护盾庇护 · 物伤加成']]},
  46:{skill:[['paramita','atk','彼岸蝶舞 · 攻击力提升']]},
  50:{burst:[['refresh','bonus','六命 · 普攻、重击与下落增伤']]},
  52:{skill:[['eye','bonus','恶曜之眼 · 自身爆发增伤']]},
  55:{skill:[['banner','def','大将旗指物 · 防御力提升',true],['banner','geo','岩伤加成'],['banner','cd','六命 · 岩伤暴伤提升']],burst:[['rally','defPct','全队防御力提升']]},
  56:{skill:[['tengu','atk','天狗咒雷 · 攻击力提升',true],['tengu','cd','六命 · 雷伤暴伤提升']]},
  57:{burst:[['king','atk','怒目鬼王 · 攻击力提升']]},
  58:{skill:[['fox','electro','一命 · 雷伤与星超导增伤'],['sakuraHit','electro','四命 · 雷伤加成']]},
  60:{burst:[['diceTime','bonus','妙转随心 · 场上增伤',true]]},
  61:{skill:[['scenery','dendro','六命 · 全元素增伤']]},
  63:{skill:[['quillActive','flat','冰翎 · 单次冰伤附加值',true]],burst:[['divine','cryo','领域 · 冰伤加成'],['divine','cd','二命 · 冰伤暴伤提升']]},
  64:{burst:[['formation','flat','飞云旗阵 · 普攻附加值',true],['formation','bonus','二命 · 普攻增伤']]},
  66:{burst:[['garden','bonus','水囿 · 普攻增伤']]},
  69:{burst:[['teach','em','四命 · 队伍精通提升']]},
  70:{skill:[['seed','em','金杯的丰馈 · 精通提升'],['chalice','reactionBonus','丰穰之核增伤',true]]},
  73:{burst:[['palace','em','领域 · 场上精通提升',true]]},
  74:{skill:[['dawn','flat','四命 · 普攻与重击附加值']]},
  76:{burst:[['prayer','anemo','祈风之赐 · 风伤加成',true],['prayer','cd','六命 · 风伤暴伤提升'],['wisdom','flat','烈风护持 · 风伤附加值']]},
  77:{skill:[['dew','dendro','一命 · 草伤加成']]},
  80:{skill:[['detect','physical','侦明 · 物伤加成',true],['wind','cd','六命 · 物伤暴伤提升']]},
  81:{burst:[['dome','reactionBonus','草原核迸发增伤']]},
  82:{burst:[['wood','reactionBonus','燃烧与绽放类增伤',true,'燃烧与绽放增伤'],['wood','reactionBonus','激化增伤',true,'激化增伤'],['pulse','em','四命 · 全队精通提升']]},
  83:{burst:[['cooperate','atkPct','全队攻击力提升']]},
  94:{skill:[['construct','geo','岩造物 · 岩元素伤害提升']]},
  89:{burst:[['fanfare','bonus','气氛值 · 全队增伤',true]]},
  90:{skill:[['heal','pyro','六命 · 火雷伤害加成']]},
  93:{skill:[['feather','cr','风翎 · 下落攻击暴击率']],burst:[['aid','flat','仙力助推 · 坠地附加值',true]]},
  100:{burst:[['drill','defPct','四命 · 领域防御力提升']]},
  103:{skill:[['bloom','flat','四命 · 普攻、重击与下落附加值']]},
  105:{skill:[['sense','atkPct','六命 · 攻击力提升']]},
  106:{burst:[['sun','bonus','基扬戈兹 · 场上增伤',true]]},
  108:{burst:[['fan','em','四命 · 队伍精通提升']]},
  109:{skill:[['dream','reactionBonus','梦浮 · 扩散增伤',true,'扩散增伤']]},
  110:{burst:[['soul','atk','动能标示 · 攻击力提升',true],['overflow','bonus','六命 · 场上增伤']]},
  112:{skill:[['frost','cd','一命 · 冰伤暴伤提升']]},
  113:{skill:[['rescue','reactionBonus','扩散与感电增伤',true]]},
  116:{skill:[['current','reactionBonus','月感电反应增伤']],burst:[['reconstruct','em','参数重构 · 场上精通提升',true]]},
  119:{burst:[['prayer','flat','绽放类伤害附加值',true,'绽放类附加值'],['prayer','flat','月绽放伤害附加值',true,'月绽放附加值']]},
  121:{burst:[['device','em','一命 · 元素精通提升'],['cool','reactionBonus','六命 · 反应增伤']]},
  123:{burst:[['fire','bonus','二命 · 火伤加成']]},
  124:{burst:[['berry','em','治疗后精通提升']]},
  125:{skill:[['halo','atk','二命 · 场上攻击力提升'],['halo','def','二命 · 场上防御力提升'],['halo','em','二命 · 场上精通提升']],burst:[['domain','reactionBonus','领域 · 月曜反应增伤',true]]},
  128:{skill:[['fang','bonus','苍牙之誓 · 普攻、重击与四风将起增伤'],['fang','cd','六命 · 暴击伤害提升']]},
  126:{skill:[['moonShift','reactionBonus','二命 · 全队月结晶增伤']]},
  127:{burst:[['song','flat','夜莺之歌 · 岩伤附加值',true],['song','def','防御力提升']]},
  130:{skill:[['cage','cd','二命 · 水岩角色暴伤提升'],['record','flat','一命 · 月结晶附加值']]},
  131:{skill:[['pioneer','flat','四命 · 先导之佑附加值']]},
  136:{skill:[['core','cd','一命 · 场上角色暴伤提升']]},
  140:{skill:[['chorus','flat','水冰伤害附加值',true],['duet','cd','水冰伤害暴伤提升']],burst:[['healed','atk','一命 · 全队攻击力提升']]},
  147:{skill:[['attendant','reactionBonus','御前护卫 · 星超导增伤',false,'御前护卫星超导增伤'],['prayer','flat','二命 · 祝歌星超导附加值']],burst:[['oath','atk','护卫 · 攻击力提升',true]]},
  148:{skill:[['prey','atkPct','猎者之准 · 攻击力提升',true],['preyC6','atkPct','猎者之准 · 攻击力提升',true],['preyC6','em','六命 · 场上精通提升']]},
  149:{burst:[['domain','reactionBonus','致新世界 · 星烁增伤',true]],skill:[['medal','cd','荣勋 · 暴伤提升'],['medal','atkPct','一命 · 冰元素角色攻击力提升']]},
}
const travelers:Record<string,Slots>={
  岩:{burst:[['walls','cr','岩嶂内暴击率提升']]},
  雷:{skill:[['amulet','er','丰穰勾玉 · 充能效率提升',true]]},
  草:{burst:[['lotusLight','em','莲光遍照 · 精通提升',true],['lotusLight','dendro','六命 · 草伤加成']]},
  冰:{skill:[['iceHit','em','二命 · 精通提升']]},
}
// Resistance and defence debuffs are reported as a positive amount removed.
const debuffs:Partial<Record<number,Record<string,SupportRow['group']>>> = {
  2:{ebb:'burst'},3:{dandelion:'burst'},6:{static:'burst'},20:{bite:'skill'},22:{breeze:'skill',windHit:'burst'},
  23:{guoba:'skill'},24:{breaker:'burst'},25:{rainHit:'burst'},29:{mines:'skill'},30:{jadeShield:'skill'},
  36:{bladeEnd:'skill'},44:{rhythm:'skill'},45:{lastRites:'burst'},51:{grimheart:'skill'},63:{divine:'burst'},
  70:{moon:'skill',bloom:'skill'},76:{storm:'burst'},84:{trick:'normal'},90:{overload:'skill'},91:{salute:'burst'},
  95:{bubble:'skill'},99:{scent:'skill'},101:{shred:'skill'},106:{armament:'skill'},109:{dream:'skill'},
  112:{frost:'skill'},119:{forest:'skill'},120:{lamp:'skill'},122:{dance:'skill'},123:{white:'burst',alchemy:'burst'},
  130:{near:'skill'},131:{blessing:'skill'},136:{radiance:'burst'},140:{horn:'skill'},147:{near:'skill'},150:{reflection:'skill'},
}
const featuredDebuffs = new Set([76,90,112,119,123,130,140])
const variant:Record<string,string>={'燃烧与绽放增伤':'bloom','激化增伤':'quicken','扩散增伤':'swirl','绽放类附加值':'bloom','月绽放附加值':'lunarBloom','御前护卫星超导增伤':'starSuperconduct'}
const flat=new Set(['atk','def','em','hp','flat'])
export function resolvedGains(ctx:SupportContext,rows:SupportRow[],id:number) {
  const element=ctx.key.split('-')[1]
  const entries=element?travelers[element]:effects[id]
  const targets=element?{gust:'burst',lightning:'burst'} as const:debuffs[id]
  if(!entries&&!targets)return
  const controls=new Map(ctx.controls.map(o=>[o.key,o]))
  for (const group of ['normal','skill','burst'] as const) {
    for(const [field,stat,label,main,source] of entries?.[group]??[]){
      const owner=controls.get('actor.'+field)
      if(!owner) continue
      const gain=owner.gains?.find(g=>g.stat===stat && (!source||g.label===source))
      if(!gain)continue
      const points=flat.has(stat)
      const note=[owner.label,owner.hint,...gain.basis??[],gain.gap].filter(Boolean).join('。')
      rows.push({id:'utility.'+field+'.'+stat+(source?'.'+variant[source]:''), group,label,kind:'buff',unit:points?undefined:'%',
        value:gain.value*(points?1:100),note,main})
    }
  }
  for(const [field, group] of Object.entries(targets??{})){
    const owner=controls.get('actor.'+field)
    if (!owner)continue
    for(const gain of owner.gains??[]){
      if((gain.stat!=='shred'&&gain.stat!=='defDown')||!gain.value)continue
      const stat=gain.stat==='defDown'?'目标防御力':id===30?'全元素与物理抗性':gain.label?.replace(/降低$/,'')??'目标抗性'
      rows.push({id:'utility.debuff.'+field+'.'+gain.stat,group,label:stat+'降低',kind:'buff',unit:'%',
        action:group==='normal'?'charged':undefined,
        value:gain.value*100,note:[owner.label,owner.hint,...gain.basis??[]].filter(Boolean).join('。'),main:featuredDebuffs.has(id)})
    }
  }
}

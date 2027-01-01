import { form, type FormTable } from './types.ts'

const normalSteps = (n: number) => Array.from({length:n}, (_,i) => 'normal.' + (i+1))
const conversions = (key: string, rows: string[]) => ['火','水','雷','冰'].map((element,i) =>
  form(element + '转化', { [key]: i+1 }, rows))

// Keep buffs and elemental conversions that also affect other
// attacks selectable. Only the listed hits receive the assumed cast or proc.
export const earlyForms: FormTable = {
  20: { // 雷泽
    hide: ['wolf','overflow','bolt'],
    forms: [
      form('常态', {wolf:0}, ['normal.5','normal.6'], {hideTag:true}),
      form('雷牙', {wolf:1}, ['burst.wolf*'], {hideTag:true}),
      form('魔导·秘仪', {wolf:1,overflow:1}, ['skill.overflow']),
      form('六命', {bolt:1}, ['normal.bolt'], {minC:6}),
    ],
  },
  21: { // 安柏
    hide: ['twin'],
    forms: [form('一命', {twin:1}, ['normal.twin','normal.twinFire'], {minC:1})],
  },
  22: { // 温迪。未组成魔导队伍时不生成飓风箭。
    forms: [
      form('常态', {hurricane:0}, normalSteps(6), {hideTag:true}),
      form('飓风箭', {hurricane:1}, [...normalSteps(6),'normal.hurricane.*'], {requires:'hurricane'}),
    ],
  },
  23: { // 香菱
    hide: ['implode'],
    forms: [form('二命末段', {implode:1}, ['normal.implode'], {minC:2})],
  },
  24: { // 北斗
    hide: ['revenge'],
    forms: [form('四命受击后', {revenge:1}, ['normal.revenge'], {minC:4})],
  },
  27: { // 凝光
    hide: ['screen'],
    forms: [form('附近有屏', {screen:1}, ['burst.screen'], {hideTag:true})],
  },
  29: { // 可莉。火花轰击仍可独立控制后续的攻击力加成。
    hide: ['third','ending'],
    forms: [
      form('魔导·秘仪', {spark:1,third:1}, ['normal.third'], {minA:1}),
      form('前两段触发', {spark:1}, ['normal.moreSparks'], {minA:1,minC:6}),
      form('一命触发', {chain:1}, ['burst.chain'], {minC:1}),
      form('提前退场', {ending:1}, ['burst.end'], {minC:4}),
      form('在场到期', {ending:2}, ['burst.end'], {minC:4}),
    ],
  },
  31: { // 菲谢尔。保留奥兹开关以控制魔导队伍的精通和攻击力加成。
    hide: ['aimOz','ozReaction'],
    forms: [
      form('奥兹离场', {oz:0}, ['normal.raven'], {minC:1}),
      form('命中奥兹', {oz:1,aimOz:1}, ['normal.sky'], {minA:1}),
      form('雷元素反应', {oz:1,ozReaction:1}, ['skill.smite'], {minA:4}),
      form('奥兹在场', {oz:1}, ['skill.oz'], {minC:6,hideTag:true}),
    ],
  },
  32: { // 班尼特
    hide: ['follow'],
    forms: [form('一段蓄力', {follow:1}, ['skill.follow'], {minC:4})],
  },
  33: { // 达达利亚。状态激发伤害只列一次，断流的两种四命攻击分别取对应姿态。
    hide: ['stance','riptide','autoMark'],
    forms: [
      form('远程', {stance:0}, [...normalSteps(8),'normal.11','normal.12','normal.13','burst.3'], {hideTag:true}),
      form('远程断流', {stance:0,riptide:1,autoMark:1}, ['normal.9','normal.flash'], {hideTag:true}),
      form('断流', {riptide:1}, ['normal.10']),
      form('近战', {stance:1}, ['skill.2','skill.3','skill.4','skill.5','skill.6','skill.7','skill.8','skill.9','skill.10','burst.1'], {hideTag:true}),
      form('近战断流', {stance:1,riptide:1,autoMark:1}, ['skill.11','skill.slash','burst.2'], {hideTag:true}),
    ],
  },
  34: { // 诺艾尔
    hide: ['shieldEnd'],
    forms: [form('护盾结束', {shieldEnd:1}, ['skill.break'], {minC:4,hideTag:true})],
  },
  35: { // 七七
    hide: ['radiance'],
    defaults: {polarField:1},
    forms: [form('辉映', {radiance:1}, ['burst.star'], {hideTag:true})],
  },
  36: { // 重云
    forms: [form('领域消失', {bladeEnd:1}, ['skill.end'], {minA:4})],
  },
  38: { // 阿贝多
    forms: [form('满 4 层', {backstage:1,reckoning:4}, ['burst.extraFlowers'], {minC:2})],
  },
  39: { // 猫爪的单次倍率相同，点按和长按护盾仍各自结算。
    hide: ['morePaws'],
    forms: [form('超导后', {morePaws:1}, ['skill.extraPaws'])],
  },
  41: { // 莫娜
    hide: ['phantom','automatic'],
    forms: [
      form('潜行 2 秒', {phantom:1}, ['skill.phantom'], {minA:1}),
      form('普攻触发', {automatic:1}, ['normal.auto'], {minC:2}),
    ],
  },
  42: { // 刻晴。后续攻击选择还决定普攻的附魔和武器层数。
    forms: [
      form('再次施放', {stiletto:0}, ['skill.2','skill.blink']),
      form('重击引爆', {stiletto:1}, ['skill.3']),
    ],
  },
  44: { // 辛焱。命中三名敌人即可达到三级护盾，低突破也不依赖二命。
    hide: ['targets','shieldBurst'],
    forms: [form('三级护盾', {targets:3,shieldBurst:0}, ['skill.8'])],
  },
  46: { // 生命状态保留给其余攻击，爆发的两档各用对应的倍率及条件。
    forms: [
      form('生命值高于 50%', {low:0}, ['burst.1']),
      form('生命值不高于 50%', {low:1}, ['burst.1'], {label:'安神秘法'}),
    ],
  },
  47: { // 枫原万叶。千早振按各自冷却时间计算装备效果，坠地伤害按高度独立结算。
    hide: ['hold','height'],
    forms: [
      form('点按', {hold:0}, ['skill.1']),
      form('长按', {hold:1}, ['skill.3']),
      form('低空', {height:0}, ['skill.midare']),
      form('高空', {height:1}, ['skill.midare']),
    ],
  },
  48: { // 烟绯
    hide: ['sealCrit'],
    forms: [
      ...[0,1,2,3,4].map(seals=>form('丹火印', {seals}, ['normal.'+(4+seals)], {minC:seals===4?6:0, hideTag:true})),
      form('重击暴击', {sealCrit:1}, ['normal.eye'], {minA:4}),
    ],
  },
  49: { // 宵宫
    hide: ['fireDance','blaze','extraArrow'],
    forms: [
      form('常态', {fireDance:0}, [...normalSteps(5),'normal.8'], {hideTag:true}),
      form('庭火舞', {fireDance:1}, normalSteps(5)),
      form('庭火舞', {fireDance:1,extraArrow:1}, ['normal.extra.*'], {minC:6,hideTag:true}),
      form('队友引爆', {blaze:1}, ['burst.2']),
    ],
  },
  51: { // 优菈
    forms: [form('消耗两层', {grimheart:2}, ['burst.partial'], {minA:1})],
  },
  53: { // 早柚
    hide: ['rollElement','daruma'],
    forms: [
      ...conversions('rollElement', ['skill.rollElement','skill.kick']),
      form('攻击模式', {daruma:1}, ['burst.4'], {hideTag:true}),
    ],
  },
  54: { // 珊瑚宫心海
    forms: [form('仪来羽衣', {garment:1}, ['burst.fish'], {minC:1})],
  },
  58: { // 八重神子。普通雷击与辉映下的星超导互斥。
    hide: ['radiance'],
    hideBelow: {sakura:1},
    defaults: {polarField:1},
    forms: [
      ...[1,2,3].map(sakura=>form('杀生樱', {sakura}, ['skill.'+sakura], {maxC:1, hideTag:true})),
      ...[1,2,3].map(sakura=>form('杀生樱', {sakura}, ['skill.'+(sakura+1)], {minC:2, hideTag:true})),
      form('三株', {sakura:3,radiance:0}, ['skill.bolt'], {minA:1}),
      form('三株', {sakura:3,radiance:1}, ['skill.starBolt'], {minA:1}),
      form('超导后', {radiance:1,rite:1}, ['skill.rite']),
    ],
  },
  59: { // 鹿野院平藏
    hide: ['windEye'],
    forms: conversions('windEye', ['burst.windEye']),
  },
  61: { // 绮良良
    hide: ['parcel','parcelHit'],
    forms: [
      form('点按', {parcel:0}, ['skill.1']),
      form('长按', {parcel:1}, ['skill.7','skill.9']),
      form('护盾协同', {parcelHit:1}, ['burst.nutmeg'], {minC:4}),
    ],
  },
  64: { // 云堇
    hide: ['opening'],
    forms: [
      form('点按', {opening:0}, ['skill.3']),
      form('一段蓄力', {opening:1}, ['skill.4']),
      form('二段蓄力', {opening:2}, ['skill.5']),
    ],
  },
  65: { // 久岐忍
    hide: ['mark'],
    forms: [form('四命触发', {mark:1}, ['skill.mark'], {minC:4})],
  },
  66: { // 神里绫人
    hide: ['reflection'],
    forms: [form('首次命中', {reflection:1}, ['skill.twin'], {minC:6})],
  },
}

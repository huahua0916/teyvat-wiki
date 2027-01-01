import { earlyForms } from './early.ts'
import { middleForms } from './middle.ts'
import { lateForms } from './late.ts'
import { form, type FormPlan, type FormTable } from './types.ts'

const charge = ['normal.6','normal.7']
function blade(tag:string, hits:string[] = []):FormPlan {
  return {
    hide:['blade'],
    forms:[
      form('',{blade:0},charge),
      form(tag,{blade:1},[...charge,...hits],{requires:'blade'}),
    ],
  }
}
const travelers:FormTable = {
  风: { defaults:{windBlades:1}, minimum:{windBlades:1}, forms:[
    form('',{windBlades:0},charge),
    form('风旋',{},[...charge,'normal.wind.*'],{requires:'windBlades'}),
  ] },
  岩: {hide:['blade','destroyed'],forms:[
    ...blade('岩坠').forms, form('荒星摧毁',{destroyed:1},['skill.explosion'],{minC:2,hideTag:true}),
  ]},
  雷: blade('雷岚',['normal.thunder']),
  草: {hide:['blade'],forms:[
    ...blade('草惠',['normal.lotus']).forms,
    form('火幻变',{lotus:3},['burst.2']),
  ]},
  水: {hide:['blade','torrent'],forms:[
    ...blade('水狱').forms,
    form('点按',{torrent:0},['skill.2']),
    form('长按',{torrent:1},['skill.1','skill.2']),
  ]},
  火: blade('火噬'),
  冰: {hide:['radiance'],defaults:{polarField:1},forms:[
    form('',{blade:0},charge),
    form('冰凝',{blade:1,radiance:0},charge,{requires:'blade'}),
    form('冰凝',{blade:1,radiance:1},['normal.starSuperconduct*'],{requires:'blade'}),
    form('冰凝',{blade:1,radiance:2},['normal.starSwirl*'],{requires:'blade'}),
    form('常态',{radiance:0},['burst.1'],{hideTag:true}),
    form('辉映',{radiance:1},['burst.starSuperconduct'],{hideTag:true}),
    form('辉映',{radiance:2},['burst.starSwirl'],{hideTag:true}),
  ]},
}
const plans: FormTable = {
  ...earlyForms, ...middleForms, ...lateForms, ...travelers,
  123: { hide:['aspect'], forms:[
    form('白化',{aspect:1},['skill.1','burst.1','burst.2','burst.3','burst.7']),
    form('黑度',{aspect:2},['skill.2','skill.3','skill.4','burst.4','burst.5','burst.6','burst.8']),
  ]},
  136: { hide:['cast','fifth'], forms:[
    form('',{core:0},['normal.4'],{fallback:true}),
    form('过载',{core:2},['normal.9','normal.detonate'],{minimum:{beacons:1,beaconsC1:1},quantityUnit:'枚'}),
    form('短按',{cast:0},['skill.1']),
    form('长按',{cast:1},['skill.2']),
    form('稳态',{core:1},['skill.3']),
    form('稳态',{core:1},['skill.detonate'],{minimum:{beacons:1,beaconsC1:1},quantityUnit:'枚'}),
    form('稳态满额',{core:1,beacons:4,beaconsC1:5},['skill.overflow']),
    form('累计消耗 5 枚',{fifth:1},['skill.fifth'],{minC:4,minimum:{core:1}}),
  ]},
}
export function formPlan(key:string) {
  const [id, traveler] = key.split('-')
  return plans[traveler ?? Number(id) - 10000000]
}

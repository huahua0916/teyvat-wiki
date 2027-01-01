import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { evaluate } from '../app/calculator/damage/evaluate.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import { weaponLayout } from '../app/calculator/damage/weapon-view.ts'
import { weaponConfigs } from '../app/calculator/damage/config/weapons/index.ts'
import { damageSetup } from '../app/calculator/ganyu/damage-report.ts'
import { createConfig, evaluate as evaluateGanyu } from '../app/calculator/ganyu/single-report.js'
import { passiveLayout } from '../app/calculator/ganyu/damage-weapon.js'
import { weaponById } from '../app/calculator/ganyu/combat.js'

function layout(key, weaponId, values = {}, refinement = 1) {
  const profile = loadoutProfile(key, 'calculator')
  const a = { ...newLoadout(profile), weaponId, refinement }
  const scene = createScene({ a })
  const weapon = profile.weaponById.get(weaponId)
  const report = evaluate(profile, a, { ...scene, values })
  const result = weaponLayout(weapon, report)
  return { ...result, field: name => result.fields.find(f => f.key === 'weapon.' + weaponId + '.' + name) }
}

test('Black Eclipse assigns the base bonus to Daylight and only the increase to Hexerei', () => {
  for (let rank = 1; rank <= 5; rank++) {
    const normal = layout('10000123', 11518, { 'party.witch':1 }, rank)
    const enhanced = layout('10000123', 11518, { 'weapon.11518.hex':1 }, rank)
    const inactive = layout('10000123', 11518, { 'weapon.11518.blade':0, 'weapon.11518.hex':1 }, rank)
    const attack = 15 + 5 * rank
    assert.deepEqual(normal.fixed, [['爆发暴伤', '+' + (12 + 4 * rank) + '%']])
    assert.deepEqual(inactive.fixed, normal.fixed)
    assert.deepEqual(normal.field('blade').benefits, [['攻击力', '+' + attack + '%']])
    assert.deepEqual(enhanced.field('blade').benefits, normal.field('blade').benefits)
    assert.deepEqual(normal.field('hex').benefits, [])
    assert.deepEqual(enhanced.field('hex').benefits, [['额外攻击力', '+' + attack * .75 + '%']])
    assert.deepEqual(inactive.field('blade').benefits, [])
    assert.equal(inactive.field('hex'), undefined)
    assert.deepEqual([normal.totals, enhanced.totals, inactive.totals], [[],[],[]])
  }
})

test('灾悔 keeps each base effect independent and gives only the increase to Hexerei', () => {
  for (let rank = 1; rank <= 5; rank++) {
    const amount = 30 + 10 * rank
    for (const normal of [0, 1]) for (const skill of [0, 1]) {
      const values = { 'weapon.13517.normal': normal, 'weapon.13517.skill': skill }
      const basic = layout('10000046', 13517, { ...values, 'party.witch': 1, 'party.witchAlly': 1 }, rank)
      const enhanced = layout('10000046', 13517, { ...values, 'weapon.13517.hex': 1 }, rank)
      for (const result of [basic, enhanced]) {
        assert.deepEqual(result.field('normal').benefits, normal ? [['普攻、重击增伤', '+' + amount + '%']] : [])
        assert.deepEqual(result.field('skill').benefits, skill ? [['战技、爆发增伤', '+' + amount + '%']] : [])
        assert.deepEqual([result.fixed, result.totals], [[], []])
      }
      if (!normal && !skill) {
        assert.equal(enhanced.field('hex'), undefined)
        continue
      }
      const label = normal && skill ? '普攻、重击、战技、爆发增伤' : normal ? '额外普攻、重击增伤' : '额外战技、爆发增伤'
      assert.deepEqual(basic.field('hex').benefits, [])
      assert.deepEqual(enhanced.field('hex').benefits, [[label, '+' + amount * .75 + '%']])
    }
  }
})

test('星锋剑分开显示当前元素和额外共鸣，黎明破晓之史分开显示原档、命中与秘仪收益', () => {
  const sword = layout('10000005-冰', 11521, { 'weapon.11521.visited': 2 }, 2)
  assert.deepEqual(sword.fixed, [['暴击伤害', '+6%']])
  assert.deepEqual(sword.field('visited').benefits, [['额外暴击伤害', '+12%']])
  assert.equal(layout('10000005-冰', 11521).field('visited'), undefined)
  const bow = layout('10000022', 15515, {
    'weapon.15515.normal': 2, 'weapon.15515.skill': 0, 'weapon.15515.burst': 5,
    'weapon.15515.dayHit': 1, 'weapon.15515.hex': 1,
  })
  assert.deepEqual(bow.field('dayHit').benefits, [['额外普攻增伤', '+10%']])
  assert.deepEqual(bow.field('hex').benefits, [['额外普攻增伤', '+10%'], ['战技增伤', '+20%'], ['额外爆发增伤', '+10%']])
})

test('region passives assign the wearer to fixed benefits and only allies to the counter', () => {
  for (const [actor, id] of [['10000024', 12410], ['10000046', 13406]]) {
    const solo = layout(actor, id)
    const group = layout(actor, id, { ['weapon.' + id + '.liyue']: 2 })
    assert.deepEqual(solo.fixed, [['攻击力', '+7%'], ['暴击率', '+3%']])
    assert.deepEqual(solo.field('liyue').benefits, [])
    assert.deepEqual(group.fixed, solo.fixed)
    assert.deepEqual(group.field('liyue').benefits, [['额外攻击力', '+14%'], ['额外暴击率', '+6%']])
  }
  const chain = layout('10000104', 15431, { 'weapon.15431.chain': 2 })
  assert.deepEqual(chain.fixed, [['攻击力', '+4.8%']])
  assert.deepEqual(chain.field('chain').benefits, [['额外攻击力', '+9.6%'], ['元素精通', '+24']])
  assert.deepEqual(layout('10000060', 15431).fixed, [])
  assert.deepEqual(layout('10000052', 13406).fixed, [])
})

test('凝雪沉心 switches the wearer and teammate bonuses without assigning stats to a disabled switch', () => {
  const team = { 'weapon.14437.cryo': 1, 'weapon.14437.electro': 2 }
  const basic = layout('10000086', 14437, { ...team, 'weapon.14437.starlight': 0 })
  const enhanced = layout('10000086', 14437, { ...team, 'weapon.14437.starlight': 1 })
  assert.deepEqual(basic.field('starlight').benefits, [])
  assert.deepEqual(basic.totals, [['装备者自身元素精通', '+24']])
  assert.deepEqual(basic.field('cryo').benefits, [['元素精通', '+24']])
  assert.deepEqual(basic.field('electro').benefits, [['攻击力', '+9.6%']])
  assert.deepEqual(enhanced.totals, [['装备者自身元素精通', '+20'], ['装备者自身星烁增伤', '+6%']])
  assert.deepEqual(enhanced.field('cryo').benefits, [['元素精通', '+20'], ['星烁增伤', '+6%']])
  assert.deepEqual(enhanced.field('electro').benefits, [['额外元素精通', '+40'], ['额外星烁增伤', '+12%']])
  assert.deepEqual(layout('10000058', 14437, { 'weapon.14437.starlight': 0 }).totals, [['装备者自身攻击力', '+4.8%']])
  assert.deepEqual(layout('10000073', 14437, team).totals, [])
})

test('新枝 replaces the per-stack benefits without attributing another stack to the mode', () => {
  const basic = layout('10000005-冰', 11437, { 'weapon.11437.starlight': 0 })
  const enhanced = layout('10000005-冰', 11437, { 'weapon.11437.starlight': 1 })
  assert.deepEqual(basic.field('layers').benefits, [['攻击力', '+12%'], ['元素精通', '+60']])
  assert.deepEqual(enhanced.field('layers').benefits, [['攻击力', '+18%'], ['星烁增伤', '+24%']])
  assert.deepEqual(enhanced.field('starlight').benefits, [])
})

test('equal attack bonuses stay with the corresponding switches, including caps and interactions', () => {
  const pearl = layout('10000073', 14405)
  assert.deepEqual(pearl.field('normal').benefits, [['战技增伤','+20%']])
  assert.deepEqual(pearl.field('cast').benefits, [['普攻增伤','+20%']])
  const tulay = layout('10000075', 14512)
  assert.deepEqual(tulay.field('seconds').benefits, [['普攻增伤','+9.6%']])
  assert.deepEqual(tulay.field('hits').benefits, [['额外普攻增伤','+38.4%']])
  const truth = layout('10000122', 14521)
  assert.deepEqual(truth.field('skill').benefits, [['元素精通','+120']])
  assert.deepEqual(truth.field('lunar').benefits, [['暴击伤害','+36%']])
  assert.deepEqual(layout('10000016',12511).totals, [['无护盾时生命值','+32%']])
  const spear = layout('10000112',13514,{ backstage:1,'weapon.13514.heal':0 })
  assert.deepEqual(spear.field('heal').benefits, [])
  assert.deepEqual(spear.totals, [['后台攻击力','+12%']])
})

test('signature weapon presets respect actor stance, physical attacks and explicit trial inputs', () => {
  for (const [actor, weapon, key, value] of [
    ['10000002',11509,'layers',3], ['10000078',11512,'leaf',1], ['10000089',11513,'self',3],
    ['10000098',11515,'layers',3], ['10000091',12512,'layers',2], ['10000096',13512,'bond',2],
    ['10000087',14514,'layers',3], ['10000086',14513,'layers',3], ['10000095',15513,'layers',3],
  ]) {
    assert.equal(layout(actor,weapon).field(key).value,value)
    assert.equal(layout(actor,weapon,{ ['weapon.' + weapon + '.' + key]:0 }).field(key).value,0)
  }
  assert.equal(layout('10000002',11509,{'actor.sprint':0}).field('layers').value,2)
  assert.equal(layout('10000078',11512,{'actor.mirrors':0}).field('leaf').value,0)
  assert.equal(layout('10000096',13512,{'actor.bond':20}).field('bond').value,1)
  assert.equal(layout('10000089',11513,{'actor.members':0}).field('self').value,0)
})

test('every compatible weapon field, including selectors and manual party counts, has a hint', () => {
  const ids = new Set()
  for (const key of ['10000123','10000016','10000046','10000073','10000060','10000125','10000120','10000133','10000149']) {
    const profile = loadoutProfile(key,'calculator')
    for (const w of profile.weapons) {
      ids.add(w.id)
      const a = { ...newLoadout(profile), weaponId:w.id, weaponAscension:w.maxAscension,
        weaponLevel:w.rarity < 3 ? 70 : 90, refinement:w.maxRefinement }
      const scene = createScene({a})
      for (let i = 0; i < 2; i++) {
        const { fields } = weaponLayout(w, evaluate(profile,a,scene))
        for (const f of fields) {
          assert.ok(f.hint && f.label !== f.hint, f.key)
          scene.values[f.key] = f.max
        }
      }
    }
  }
  assert.equal(ids.size, Object.keys(weaponConfigs).length)
})

function bow(id, equipment) {
  const a = { ...newLoadout(loadoutProfile('10000037','calculator')), weaponId:id, equipmentBuffs:equipment }
  const now = createConfig(a, damageSetup({ a }))
  const result = passiveLayout(weaponById.get(id),1,now.stacks,evaluateGanyu(now,a))
  assert.deepEqual(result.totals, [])
  return Object.fromEntries(result.fields.map(f=>[f.key,f.benefits]))
}

test('Ganyu assigns individual triggers, Moon Sign and independent hit timings to their actual controls', () => {
  const snare = bow(15433, { snare:1, netMoon:2 })
  assert.deepEqual(snare.snare, [['元素精通','+60']])
  assert.deepEqual(snare.netMoon, [['额外元素精通','+60']])
  assert.equal(bow(15433, { snare:0, netMoon:2 }).netMoon, undefined)
  const heart = bow(15513, { heartSkill:1, heartBond:1 })
  assert.deepEqual(heart.heartSkill, [['生命值上限','+12%']])
  assert.deepEqual(heart.heartBond, [['生命值上限','+12%']])
  assert.deepEqual(heart.heartHeal, [])
  const day = bow(15515, { dayNormal:3, daySkill:6, dayBurst:0, ptHex:1, ptDayHit:1 })
  assert.deepEqual(day.dayNormal, [['普攻增伤','+30%']])
  assert.deepEqual(day.ptDayHit, [['普攻增伤','+10%']])
  assert.deepEqual(day.ptHex, [['普攻增伤','+10%'],['爆发增伤','+20%']])
  const slingshot = bow(15304, { slingshot:2, slingshotBloom:0 })
  assert.deepEqual(slingshot.slingshot, [['普攻与箭矢','+36%']])
  assert.deepEqual(slingshot.slingshotBloom, [['绽发','−10%']])
})

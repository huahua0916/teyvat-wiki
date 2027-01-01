import test from 'node:test'
import assert from 'node:assert/strict'
import { loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { evaluateForms } from '../app/calculator/damage/forms.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import { gainsFor } from '../app/calculator/damage/trial.ts'
import { trialRolls } from '../app/calculator/ganyu/damage-trial.ts'

function crystal(key='10000030') {
  const profile = loadoutProfile(key,'calculator')
  const build = newLoadout(profile)
  const scene = createScene({a:build})
  function run(aura:string) { return evaluateForms(profile,build,{ ...scene,aura }) }
  return { build,scene,run }
}
test('结晶盾按触发者等级、精通和持盾者强效计算，战技多次命中不累计', () => {
  const {build,run} = crystal()
  for (const piece of build.artifacts.slice(0,2)) piece.set = '15015'
  const report = run('pyro')
  const rows = report.support.filter(r => r.group==='skill' && r.id.startsWith('crystal.'))
  assert.equal(rows.length,1)
  const shard = rows[0]!
  const em = report.panel.em
  assert.equal(build.level,90)
  assert.equal(report.shieldBonus,.35)
  assert.ok(Math.abs(shard.value - 1851.0603 * (1 + 40/9 * em / (1400+em)) * 1.35) < .001)
  assert.match(shard.note,/对火伤/)
  const rolls=trialRolls(build.artifacts,{})
  const change=gainsFor(report,rolls,shard,'crit')[rolls.findIndex(r=>r.k==='em')]
  assert.ok(change && typeof change==='object' && change.delta>0)
  assert.ok(run('electro_charged').support.some(r=>r.label.includes('雷结晶盾')))
})
test('碎冰后由底层附着决定晶片元素，仅普通结晶产生护盾', () => {
  const {run,scene} = crystal()
  for (const [aura,element] of [['frozen_cryo','冰'],['frozen_hydro','水'],['burning','火'],['electro_charged','雷']] as const) {
    const report = run(aura)
    const shields = report.support.filter(row => row.id.startsWith('crystal.skill.'))
    assert.deepEqual(shields.map(row => row.id), ['crystal.skill.' + element])
    assert.ok(shields[0]!.note.includes('对' + element + '伤'))
    if (aura.startsWith('frozen_')) assert.ok(report.rows.some(row => row.split && row.element === 'physical'))
  }
  assert.equal(crystal('10000126').run('frozen_hydro').support.some(row => row.id.startsWith('crystal.')), false)
  const hit = run('none').rows.find(row => row.details && row.group === 'skill' && row.element === 'geo')!
  scene.auras = { [hit.id]:'frozen_cryo' }
  assert.ok(run('none').support.some(row => row.id === 'crystal.skill.冰'))
  scene.reactions[hit.id] = 0
  assert.ok(!run('none').support.some(row => row.id.startsWith('crystal.')))
})

test('冻结碎冰、月结晶、未命中均不能生成普通晶片，按单段附着识别来源', () => {
  const {run,scene} = crystal()
  const crystals=(aura:string)=>run(aura).support.filter(r=>r.id.startsWith('crystal.'))
  assert.equal(crystals('frozen').length,0)
  assert.equal(crystals('none').length,0)
  assert.equal(crystal('10000126').run('hydro').support.some(r=>r.id.startsWith('crystal.')),false)
  const id = run('none').rows.find(r=>r.details && r.group==='skill' && r.element==='geo')!.id
  scene.auras = {[id]:'hydro'}
  assert.deepEqual(crystals('none').map(r=>r.group),['skill'])
  scene.counts[id]=0
  assert.equal(crystals('none').length,0)
})

test('凝光普攻、重击与下落攻击共用普通攻击页的一条同元素结晶盾', () => {
  const report = crystal('10000027').run('pyro')
  const attacks = report.rows.filter(r=>r.group==='normal' && r.details?.reactions.some(p=>p.id==='crystallize'))
  assert.deepEqual(new Set(attacks.map(r=>r.kind)),new Set(['normal','charged','plunge']))
  assert.deepEqual(report.support.filter(r=>r.id.startsWith('crystal.normal.')).map(r=>r.id),['crystal.normal.火'])
})

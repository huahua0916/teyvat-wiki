import assert from 'node:assert/strict'
import test from 'node:test'
import { loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import { evaluateForms } from '../app/calculator/damage/forms.ts'
import { talentConfigs } from '../app/calculator/damage/config/talents/index.ts'
import type { Panel } from '../app/calculator/damage/contract.ts'

function setup(id: number | string, constellation = 0, set?: string) {
  const key = typeof id === 'number' ? String(10000000 + id) : id
  const profile = loadoutProfile(key, 'calculator')
  const build = { ...newLoadout(profile), constellation }
  if (set) for (const piece of build.artifacts.slice(0, 4)) piece.set = set
  const scene = createScene({ a: build })
  function run(values: Record<string, number> = {}, substats?: Partial<Panel>) {
    const result = evaluateForms(profile, build, { ...scene, values }, substats)
    const rows = result.support.filter(s=>s.id.startsWith('sustain.'))
    function row(id: string) {
      const output = rows.find(s=>s.id === 'sustain.' + id)
      assert.ok(output, 'missing ' + key + ' ' + id)
      return output
    }
    return { ...result, sustain:rows, row, value:(id:string) => row(id).value }
  }
  return { scene, build, run }
}

function close(value: number, expected: number) {
  assert.ok(Math.abs(value - expected) < 1e-6, value + ' vs ' + expected)
}

test('全角色天赋中标明的治疗、回复、吸收量按原技能分组，检查满命和零命的输入及结果', () => {
  const missing: string[] = []
  let matched = 0
  for (const [key, spec] of Object.entries(talentConfigs)) {
    if (key === '10000037') continue
    const {scene,build,run} = setup(key)
    scene.partyElements = ['火','水','岩']
    scene.partyTraits = { moon:2 }
    for (const rank of key === '10000062' ? [0] : [0, 6]) {
      build.constellation = rank
      const {sustain,controls} = run()
      assert.equal(new Set(sustain.map(s=>s.id)).size, sustain.length, spec.name)
      for (const s of sustain) {
        assert.ok(Number.isFinite(s.value) && s.value >= 0, s.id)
        assert.ok(s.note && !/NaN|undefined|Infinity/.test(s.note), s.id)
        if (!rank) assert.doesNotMatch(s.label + s.note, /[一二三四五六]命/)
      }
      for (const c of controls) assert.ok(c.value >= (c.min ?? 0) && c.value <= c.max, spec.name + ' ' + c.key)
      if (rank) continue
      for (const [slot, rows] of Object.entries(spec.rows)) for (const {label} of rows) {
        if (!/治疗量|持续治疗$|恢复生命值|回复生命值|^回复量$|吸收量/.test(label)) continue
        matched++
        const kind = label.includes('吸收量') ? 'shield' : 'heal'
        if (!sustain.some(s=>s.kind === kind && s.group === slot)) missing.push(spec.name + ' ' + slot + ' ' + label)
      }
    }
  }
  assert.deepEqual(missing, [])
  assert.ok(matched >= 72)
})

test('心海治疗使用实际生命与治疗加成，二命低血量分行，少女四件仅影响受治疗量', () => {
  const {scene,run} = setup(54, 2, '14004')
  const first = run()
  const jelly = first.panel.hp * .0792 + 932.22455
  close(first.panel.healing, .4)
  close(first.value('jellyfish'), jelly * 1.6)
  close(first.value('jellyfishLow'), (jelly + first.panel.hp * .045) * 1.6)
  assert.equal(first.row('jellyfish').group, 'skill')
  assert.equal(first.row('jellyfish').main, true)
  assert.equal(first.row('garment').group, 'burst')
  const off = run({'artifact.14004.cast':0})
  close(off.value('jellyfish'), jelly * 1.4)
  assert.deepEqual(off.rows.map(r=>r.expected),first.rows.map(r=>r.expected))
  scene.level = 200
  scene.immune.hydro = true
  scene.aura = 'pyro'
  close(run({}, {cd:2,cr:.75}).value('jellyfish'), first.value('jellyfish'))
  assert.ok(run({}, {hpPct:.1}).value('jellyfish') > first.value('jellyfish'))
})

test('芭芭拉的纯治疗爆发保留，命中治疗与持续治疗分开，升级战技不改变爆发', () => {
  const {build,run} = setup(14)
  const r = run()
  assert.equal(r.row('miracle').group,'burst')
  assert.equal(r.rows.some(row=>row.group==='burst'),false)
  close(r.value('melodyCharge'), 4 * r.value('melody'))
  build.talents.skill = 1
  const lower = run()
  close(lower.value('miracle'),r.value('miracle'))
  assert.ok(lower.value('melody') < r.value('melody'))
})

test('钟离区分基础和实际盾量，千岩、双岩和坚璧相加，受击治疗只看承伤与生命上限', () => {
  const {scene,run} = setup(30, 2, '15017')
  scene.partyElements = ['岩','风','火']
  const first = run()
  const raw = first.panel.hp * .2304 + 2711.5093
  close(first.value('jade.base'),raw)
  close(first.value('jade'),raw * 1.5 * 1.7)
  close(first.value('jadeBurst'),raw * 1.5 * 1.45)
  const off = run({'actor.fortify':0,'artifact.15017.active':0})
  close(off.value('jade'),raw * 1.5 * 1.15)
  close(off.value('jade.base'),raw)
  const c6 = setup(30,6)
  close(c6.run({'actor.jadeDamage':1000}).value('jadeHeal'), 400)
  const cap = c6.run({'actor.jadeDamage':100000})
  close(cap.value('jadeHeal'),cap.panel.hp * .08)
})

test('诺艾尔用战技防御倍率分别计算盾和治疗，切换大扫除不改变两项', () => {
  const {run} = setup(34,1)
  const r = run()
  close(r.value('breastplate.base'),r.panel.def * 2.88 + 1693.6555)
  close(r.value('breastplate'),r.value('breastplate.base') * 1.5)
  close(r.value('breastplateHeal'),r.panel.def * .38304 + 225.99677)
  assert.match(r.row('breastplateHeal').note,/100%/)
  const off = run({'actor.sweeping':0})
  close(off.value('breastplateHeal'),r.value('breastplateHeal'))
  assert.match(off.row('breastplateHeal').note,/59%/)
})

test('迪奥娜点按与长按并列，六命按当前生命开关计算受治疗加成', () => {
  const {run} = setup(39,6)
  const r = run({'actor.mix':1})
  close(r.value('pawHold'),r.value('pawTap') * 1.75)
  close(r.value('pawHold.element'),r.value('pawHold') * 2.5)
  close(run({'actor.mix':0}).value('mix'),r.value('mix') * 1.3)
  const shield = setup(50).run()
  assert.ok(shield.value('barrierCap') > shield.value('barrier'))
  close(shield.value('barrierTick'), (shield.panel.hp * .020592 + 242.09312) * 1.25)
})

test('芙宁娜受治疗加成随有效气氛值，四命闲云与希格雯列全不同档位的治疗量', () => {
  const first = setup(89)
  close(first.run({'actor.fanfare':300}).value('singer'), first.run({'actor.fanfare':0}).value('singer') * 1.3)
  const cloud = setup(93,4).run()
  close(cloud.value('skyladder.2'), cloud.value('skyladder.0') * 3)
  const water = setup(95,0,'14004').run({'actor.partyBond':10000})
  close(water.value('bounce.0'),(water.panel.hp * .0504 + 593.2341) * 1.65)
  close(water.value('bounce.2'),water.value('bounce.0') * 1.1)
  const doctor = setup(95,0,'10013').run({'actor.partyBond':0})
  close(doctor.value('bounce.0'),doctor.panel.hp * .0504 + 593.2341)
  close(doctor.value('bounceEnd'),doctor.panel.hp * .5 * 1.2)
})

test('治疗读取队伍限制、命中时生命、生命之契和天赋倍率的反序参数', () => {
  const dancer = setup(103)
  assert.equal(dancer.run().sustain.length,0)
  dancer.scene.partyElements = ['火','水','岩']
  const q = dancer.run()
  close(q.value('revelry'),q.panel.def * 1.872 + 1101.7063)
  dancer.scene.teamEnabled = false
  assert.equal(dancer.run().sustain.length,0)
  const hu = setup(46)
  close(hu.run({'actor.low':0}).value('spirit'),hu.run({'actor.low':1}).value('spirit') * .75)
  const clorinde = setup(98)
  close(clorinde.run({'actor.bond':0}).value('impale.net'), 0)
  const debt = clorinde.run({'actor.bond':100})
  close(debt.value('impale.net'),debt.panel.hp * .1)
  const song = setup(140).run()
  close(song.value('song'),(song.panel.hp * .0504 + 593.2278) * (1 + song.panel.healing))
})

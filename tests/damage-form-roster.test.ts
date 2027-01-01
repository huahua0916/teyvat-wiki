import assert from 'node:assert/strict'
import { test } from 'node:test'
import { calculate, defaultEnemy, type Build } from '../app/calculator/engine.ts'
import { loadoutCharacters, loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { damageGroups } from '../app/calculator/ganyu/damage-report.ts'
import { formPlan } from '../app/calculator/damage/config/forms/index.ts'
import { fieldKey, includesHit, type AttackForm } from '../app/calculator/damage/config/forms/types.ts'
import { highlightConfigs, highlightIds } from '../app/calculator/damage/config/highlights.ts'
import { evaluate, type Report } from '../app/calculator/damage/evaluate.ts'
import { evaluateForms } from '../app/calculator/damage/forms.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import { actorBenefitLines } from '../app/calculator/damage/actor-hints.ts'
import { rosterSession } from '../app/calculator/damage/single.js'

const metrics = ['expected', 'crit', 'nonCrit'] as const

function scenes(build: Build) {
  const team = createScene({
    a: build, partyElements: ['冰', '水', '雷'], partyTraits: { moon: 2, witchAlly: 1 },
  })
  team.aura = 'electro_charged'
  team.values.doubleSwirl = 1
  // Exercise Kazuha's converted hit and Mitia's ordinary charged attack fallback.
  if (build.avatarKey === '10000047') team.values['actor.skillElement'] = 2
  if (build.avatarKey === '10000136') team.values['actor.core'] = 2
  return [createScene({ a: build }), team]
}

function checkRank(text: string, rank: number, title: string) {
  for (const [, digit] of text.matchAll(/([一二三四五六])命/g)) {
    assert.ok('零一二三四五六'.indexOf(digit!) <= rank, title + ' 提前展示 ' + text)
  }
}

function checkRows(report: Report, coverage: Map<AttackForm, Set<string>>) {
  const { profile, build, rows, controls, scene, formReports } = report
  const key = profile.character.key
  const rank = build.constellation
  const title = key + ' ' + rank + '命 ' + scene.aura
  const ids = new Map(rows.map(row => [row.id, row]))
  const originals = new Set(rows.map(row => row.originalId ?? row.id))
  const main = highlightIds([report])
  const labels = new Set<string>()
  assert.equal(ids.size, rows.length, title + ' 伤害 ID 重复')
  const fields = new Set(controls.map(c => c.key))
  assert.equal(fields.size, controls.length, title + ' 条件重复')
  const plan = formPlan(key)
  for (const field of plan?.hide ?? []) assert.ok(!fields.has(fieldKey(field)), title + ' 多余条件 ' + field)
  for (const [field, min] of Object.entries(plan?.hideBelow ?? {})) {
    if (rank < min) assert.ok(!fields.has(fieldKey(field)), title + ' 提前解锁条件 ' + field)
  }
  assert.ok(rows.some(r => main.has(r.id) && !r.split && r.group !== 'extra' && r.expected > 0), title)
  for (const c of controls) checkRank(c.label + ' ' + (c.hint ?? ''), rank, title)
  for (const hit of evaluate(profile, build, scene).rows) {
    if (!hit.split) assert.ok(originals.has(hit.id), title + ' 遗漏原有攻击 ' + hit.id)
  }

  for (const row of rows) {
    const label = title + ' ' + row.id
    const branch = formReports?.get(row.id)
    const display = [row.group, row.formTag, row.label].join(' ')
    checkRank(display, rank, label)
    assert.ok(metrics.every(k => Number.isFinite(row[k]) && row[k] >= 0), label)
    if (!row.split) {
      assert.equal(row.count,1,label+' 应按一次命中结算')
      assert.ok(!('members' in row),label+' 不应出现拼装合计')
      assert.ok(!labels.has(display), label + ' 重复展示 ' + display)
      labels.add(display)
    }
    if (row.originalId) {
      const raw = branch?.rows.find(r => r.id === row.originalId)
      assert.ok(raw && branch, label + ' 找不到形态原始结算')
      for (const k of [...metrics, 'element', 'count', 'kind'] as const) assert.equal(row[k], raw[k], label)
    }
    if (row.split) {
      assert.ok(row.sourceId && ids.has(row.sourceId) && !main.has(row.id), label)
      assert.ok(formReports?.get(row.sourceId) === branch, label + ' 额外反应跨形态')
    } else if (branch) {
      const form = [...coverage.keys()].find(f =>
        rank >= (f.minC ?? 0) && rank <= (f.maxC ?? 6) && build.ascension >= (f.minA ?? 0) &&
        (!f.requires || branch.controls.some(c => c.key === fieldKey(f.requires!))) &&
        (!row.formTag || f.tag === row.formTag) && includesHit(f, row.originalId!) &&
        Object.entries(f.values).every(([name, value]) => branch.scene.values[fieldKey(name)] === value))
      assert.ok(form, label + ' 未找到已解锁的对应形态')
      coverage.get(form)!.add(row.originalId!)
    }
  }
}

function checkViews(report: Report, session: ReturnType<typeof rosterSession>) {
  const title = report.profile.character.key + ' ' + report.build.constellation + '命'
  const details: string[] = []
  for (const {value:view} of session.options(report, report)) {
    const visible = session.reportHits(report, report, view)
    const ids = visible.filter(hit => hit.support || !hit.raw.split).map(hit => hit.id)
    assert.ok(ids.length, title + ' 空白页签 ' + view)
    assert.equal(visible.length, new Set(visible.map(hit => hit.id)).size, title + ' ' + view)
    if (view === 'main') assert.deepEqual(new Set(ids), new Set([...highlightIds([report]), ...report.support.filter(r=>r.main).map(r=>r.id)]), title)
    else details.push(...ids)
  }
  const talents = report.support.filter(r => r.group !== 'extra')
  assert.deepEqual(details.sort(), [...report.rows.filter(r => !r.split), ...talents].map(r => r.id).sort(), title)
}

test('全角色 0 至 6 命的主攻与各天赋覆盖所有已配置形态，单次命中、额外反应和命座不串用', () => {
  for (const { key } of loadoutCharacters) {
    const profile = loadoutProfile(key, 'calculator')
    if (profile.avatarKey === 'ganyu') continue
    const session = rosterSession(profile)
    const coverage = new Map((formPlan(key)?.forms ?? []).map(form => [form, new Set<string>()]))
    for (let constellation = 0; constellation <= 6; constellation++) {
      const build = { ...newLoadout(profile), constellation }
      for (const scene of scenes(build)) {
        const report = evaluateForms(profile, build, scene)
        checkRows(report, coverage)
        checkViews(report, session)
      }
    }
    for (const [form, ids] of coverage) for (const pattern of form.rows) {
      assert.ok([...ids].some(id => includesHit({ ...form, rows: [pattern] }, id)),
        [key, form.tag, pattern, '未覆盖'].join(' '))
    }
  }
})

test('极星辉域两行收益按实际附着次数封顶，所有形态与星超导结算一致', () => {
  const actors = ['10000005-冰','10000007-冰',24,35,39,58,71,86,133,136,137,147,148,149,150]
  for (const id of actors) {
    const key = typeof id === 'string' ? id : String(10000000+id)
    const profile = loadoutProfile(key, 'calculator')
    const build = {...newLoadout(profile),constellation:id===24 ? 6 : 0}
    const toggle = id===24 ? 'actor.stellar' : id===39 || id===136 ? 'actor.radiance' : 'actor.polarField'
    for (const n of [null,0,1,4,10,11,12]) {
      const scene = createScene({a:build})
      scene.values = {[toggle]:Number(n!==null),'actor.polestar':n??12}
      const report = evaluateForms(profile,build,scene)
      const field = report.controls.find(c=>c.key==='actor.polestar')
      const title = key + ' 附着 ' + n
      const count = n===null ? 0 : Math.min(12,n+Number(id===149))
      const factor = count===0 ? 1 : (140+count*5)/100
      assert.equal(!!field,n!==null,title)
      if (field) {
        const bonus = count===0 ? 20 : 28+count
        assert.deepEqual(actorBenefitLines(field,report),[
          '冰伤 +'+bonus+'% · 雷伤 +'+bonus+'%',
          '星超导基础反应系数 ×'+factor.toFixed(2)+(count===12?'（已满）':''),
        ],title)
      }
      for (const row of report.rows) {
        const stellar = row.details?.stellar
        if (!stellar) continue
        assert.equal(stellar.coefficient,stellar.reaction==='starSuperconduct'?factor:1,title+' '+row.id)
        assert.equal(row.details!.bonus,0,title+' '+row.id)
      }
    }
  }
})

test('并列星烁保留独立的极星辉域和冰雷附着，不读取旧辉映选择', () => {
  for (const [id, source] of [[133,'skill.prism'],[149,'skill.spear3'],[150,'skill.finale']] as const) {
    const profile = loadoutProfile(String(10000000 + id), 'calculator')
    const build = { ...newLoadout(profile), constellation: 0 }
    function check(field: number, count: number, oldState: number) {
      const scene = createScene({ a: build })
      scene.values = { 'actor.radiance':oldState,'actor.polarField':field,'actor.polestar':count }
      const r = evaluateForms(profile,build,scene)
      const fields = r.controls.map(c=>c.key)
      assert.ok(fields.includes('actor.polarField') && !fields.includes('actor.radiance'))
      assert.equal(fields.includes('actor.polestar'), Boolean(field))
      const pair = r.rows.filter(h=>h.originalId===source)
      assert.deepEqual(pair.map(h=>h.stellar),['starSuperconduct','starSwirl'])
      assert.ok(pair.every(h=>!h.formTag))
      assert.notEqual(pair[0]!.label,pair[1]!.label)
      return pair.map(h=>h.crit)
    }
    const full = check(1,12,0)
    assert.deepEqual(check(1,12,2),full)
    const partial = check(1,4,1)
    const off = check(0,12,1)
    assert.ok(full[0]! > partial[0]! && partial[0]! > off[0]!)
    assert.equal(full[1],partial[1])
    assert.equal(full[1],off[1])
  }
})

test('共用同一倍率的不同形态可独立调整命中次数、附着和反应次数', () => {
  let checkedReactions = 0
  for (const { key } of loadoutCharacters) {
    if (!formPlan(key)) continue
    const profile = loadoutProfile(key, 'calculator')
    const build = { ...newLoadout(profile), constellation: 6 }
    const scene = scenes(build)[1]!
    const original = evaluateForms(profile, build, scene)
    for (const hit of original.rows) {
      if ('members' in hit || hit.split || !hit.originalId || hit.id === hit.originalId) continue
      const sibling = original.rows.find(r => r.id === hit.originalId)
      if (!sibling) continue
      const edited = evaluateForms(profile, build, {
        ...scene, counts: { [hit.id]: 0 }, auras: { [hit.id]: 'pyro' },
      })
      const changed = edited.rows.find(r => r.id === hit.id)!
      const same = edited.rows.find(r => r.id === sibling.id)!
      const title = key + ' ' + hit.id
      assert.equal(changed.count, 0, title)
      assert.equal(changed.details?.aura, 'pyro', title)
      assert.equal(changed.details?.reacted, 0, title)
      assert.ok(!edited.rows.some(r => r.sourceId === changed.id), title)
      assert.equal(same.details?.aura, sibling.details?.aura, title)
      assert.equal(same.count, sibling.count, title)
      for (const k of metrics) assert.equal(same[k], sibling[k], title)
      if (!hit.details.reacted) continue
      const noReaction = evaluateForms(profile, build, { ...scene, reactions: { [hit.id]: 0 } })
      const target = noReaction.rows.find(r => r.id === hit.id)!
      assert.equal(target.count, hit.count, title)
      assert.equal(target.details?.reacted, 0, title)
      assert.ok(!noReaction.rows.some(r => r.sourceId === hit.id), title)
      assert.equal(noReaction.rows.find(r => r.id === sibling.id)?.details?.reacted, sibling.details?.reacted, title)
      checkedReactions++
    }
  }
  assert.ok(checkedReactions)
})

test('甘雨专用计算入口 0 至 6 命保留主要攻击及独立霜华矢、绽发两段', () => {
  const profile = loadoutProfile('10000037', 'calculator')
  for (let constellation = 0; constellation <= 6; constellation++) {
    const result = calculate({ ...newLoadout(profile), constellation }, defaultEnemy())
    assert.deepEqual(result.errors, [])
    const groups = damageGroups(result, true)
    const rows = groups.flatMap(g => g.rows)
    const ids = new Set(rows.map(row => row.id))
    assert.equal(rows.length, ids.size)
    for (const id of highlightConfigs[profile.character.key]!.keys()) assert.ok(ids.has(id), id)
    for (const metric of metrics) {
      assert.ok(rows.every(r => Number.isFinite(r[metric]) && r[metric] >= 0))
      const charged = groups.find(g => g.key === 'charged')!.rows
      assert.deepEqual(charged.map(r=>r.id), ['arrow', 'bloom'])
      assert.ok(charged.every(r=>r[metric]>0))
    }
  }
})

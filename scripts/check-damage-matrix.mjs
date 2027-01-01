// Generate a test roster first with create-test-roster.mjs, then pass its file
// as the first argument. Optional character keys limit a rerun to those actors.
import { readFile } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { parseCharacterBackup, showcaseRosters } from '../app/domain/my-characters.ts'
import { artifactCatalog, artifactLevelCap } from '../app/domain/my-artifacts.ts'
import { artifactMainValue, possibleUpgrades } from '../app/domain/artifact-rolls.ts'
import values from '../app/domain/artifact-values.json' with { type: 'json' }
import { loadoutMembers, loadoutShowcases } from '../app/calculator/loadout-roster.ts'
import { loadoutCharacters, loadoutProfile } from '../app/calculator/loadout.ts'
import { defaultEnemy } from '../app/calculator/engine.ts'
import { damageBuild } from '../app/calculator/ganyu/damage-report.ts'
import { createConfig, evaluate as bowReport } from '../app/calculator/ganyu/single-report.js'
import { damageSetup } from '../app/calculator/ganyu/damage-report.ts'
import { auras } from '../app/calculator/ganyu/combat.js'
import { evaluate } from '../app/calculator/damage/evaluate.ts'
import { auraNames, createScene } from '../app/calculator/damage/scene.ts'
import { weaponLayout } from '../app/calculator/damage/weapon-view.ts'

const sets = artifactCatalog.filter(s => s.slots.length === 5)
const crowns = artifactCatalog.filter(s => s.slots.length === 1 && s.slots[0] === 4)
const pairs = sets.flatMap((set, i) => sets.slice(i + 1).map(other => [set, other]))

function piecesFor(build, set) {
  const rarity = Math.max(...set.rarities)
  const level = artifactLevelCap(rarity)
  const upgrades = Math.max(...possibleUpgrades(rarity, level, 4))
  return build.artifacts.map(piece => {
    if (rarity === piece.rarity) return { ...piece, set: set.id }
    const stat = piece.main.stat
    const subs = piece.subs.map(({stat}, i) => ({
      stat, value: values.sub[rarity][stat][2] * (i < upgrades ? 2 : 1) / 100,
    }))
    return { set: set.id, rarity, level, main: { stat, value: artifactMainValue(rarity, level, stat) }, subs }
  })
}

function audit(key, source) {
  const profile = loadoutProfile(key, 'calculator')
  const base = damageBuild(source, profile)
  const ganyu = profile.avatarKey === 'ganyu'
  const names = Object.keys(ganyu ? auras : auraNames)
  const scene = createScene({ a: base })
  const enemy = defaultEnemy()
  const equipment = new Map(artifactCatalog.map(set => [set, piecesFor(base, set)]))
  const builds = profile.weapons.map(w => ({
    ...base, weaponId: w.id, weaponAscension: w.maxAscension, weaponLevel: w.maxAscension < 6 ? 70 : 90,
  }))
  const issues = new Map()
  const counts = { four: 0, pairs: 0, auras: 0, original: 0, rows: 0, support: 0, errors: 0 }
  function run(index, pieces, c, rotation, aura, mode) {
    const b = builds[index]
    b.artifacts = pieces
    b.constellation = c
    b.refinement = mode === 'original' ? source.refinement : 1 + rotation % profile.weapons[index].maxRefinement
    scene.aura = enemy.aura = aura
    counts[mode]++
    try {
      const bow = ganyu && bowReport(createConfig(b, damageSetup({a:b,enemy})), b, undefined, false)
      const r = bow ? bow.r : evaluate(profile, b, scene)
      if (!r.rows.length || r.errors?.length) throw Error(r.errors?.join(' ') || '伤害表为空')
      let main = false
      const keys = new Set()
      for (const row of r.rows) {
        counts.rows++
        if (keys.has(row.id)) throw Error('重复伤害项 ' + row.id)
        keys.add(row.id)
        if (!(Number.isFinite(row.crit) && row.nonCrit >= 0 && row.nonCrit <= row.expected + 1e-6 &&
            row.expected <= row.crit + 1e-6)) throw Error('非有限伤害或期望越界 ' + row.id)
        if (ganyu ? row.id === 'bloom' : row.main && !row.split) main = true
        const d = row.details
        if (d && !row.split && (row.nonCrit !== d.direct || row.expected !== d.direct * (1 + d.cr * d.cd) ||
            d.reacted > row.count)) throw Error('直伤与反应拆分不符 ' + row.id)
        if (row.members || row.id.includes('.total.') || row.count > 1)
          throw Error('不应累计多次伤害 ' + row.id)
      }
      if (!main) throw Error('缺少主要攻击')
      for (const effect of (bow || r).support) {
        if (keys.has(effect.id)) throw Error('重复计算项 ' + effect.id)
        keys.add(effect.id)
        if (!Number.isFinite(effect.value) || effect.value < 0 || !effect.label.trim() || !effect.note.trim()
            || /NaN|Infinity|undefined/.test(effect.label + effect.id + effect.note))
          throw Error('辅助效果、数值或描述异常 ' + effect.id)
        counts.support++
      }
      if (!ganyu) {
        const fields = new Set()
        for (const f of r.controls) {
          if (fields.has(f.key) || !(f.value >= (f.min ?? 0) && f.value <= (f.limit ?? f.max)))
            throw Error('条件重复或越界 ' + f.key)
          fields.add(f.key)
        }
        if (!Object.values(r.panel).every(Number.isFinite)) throw Error('面板异常')
        if (mode === 'auras') {
          const layout = weaponLayout(profile.weapons[index], r)
          for (const f of layout.fields) {
            if (!f.label.trim() || !f.numeric && !f.options.some(o => o.n === f.value && !o.disabled))
              throw Error('武器选项不可选 ' + f.key)
          }
          for (const [name, value] of [...layout.fixed, ...layout.totals, ...layout.fields.flatMap(f => f.benefits)]) {
            if (!name || !value || /NaN|Infinity|undefined/.test(value)) throw Error('武器收益异常 ' + name)
          }
        }
      }
    } catch (e) {
      counts.errors++
      if (!issues.has(e.message)) issues.set(e.message, {
        weapon: b.weaponId, refine: b.refinement, sets: pieces.map(p => p.set), c, aura, mode,
      })
    }
  }
  const original = builds.findIndex(w => w.weaponId === base.weaponId)
  const maxConstellation = key === '10000062' ? 0 : 6
  for (let c = 0; c <= maxConstellation; c++) {
    for (const aura of names) run(original, base.artifacts, c, 0, aura, 'original')
    for (const i of builds.keys()) {
      for (const [j, aura] of names.entries()) run(i, base.artifacts, c, j + c, aura, 'auras')
      for (const [j, set] of sets.entries()) {
        const seed = i + j + c
        const pieces = equipment.get(set).slice(0, 4)
        pieces.push(equipment.get(crowns[seed % crowns.length])[4])
        run(i, pieces, c, seed, names[seed % names.length], 'four')
      }
    }
    for (const [i, [first, second]] of pairs.entries()) {
      const a = equipment.get(first), b = equipment.get(second)
      const seed = i + c
      const pieces = [a[0], a[1], b[2], b[3], equipment.get(crowns[seed % crowns.length])[4]]
      run(seed % builds.length, pieces, c, seed, names[(seed + Math.floor(i / builds.length)) % names.length], 'pairs')
    }
  }
  return { key, name: profile.character.name, constellations: maxConstellation + 1, weapons: builds.length, ...counts, issues: Object.fromEntries(issues) }
}

if (isMainThread) {
  const [file, ...keys] = process.argv.slice(2)
  const items = parseCharacterBackup(await readFile(file, 'utf8'))
  const roster = showcaseRosters(items).get('100000000')
  const editions = loadoutShowcases(loadoutMembers(roster, items))
  const queue = keys.length ? keys : loadoutCharacters.map(c => c.key)
  const jobs = queue.map(key => {
    const sets = editions.get(key)
    if (sets?.length !== 1) throw Error('缺少唯一测试配装 ' + key)
    return { key, source: sets[0].snapshot.a }
  })
  const workers = Math.min(jobs.length, Math.max(1, availableParallelism() - 2), 6)
  const totals = { characters: 0, four: 0, pairs: 0, auras: 0, original: 0, rows: 0, support: 0, errors: 0 }
  await Promise.all(Array.from({ length: workers }, (_, i) => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), {workerData: jobs.filter((_, n) => n % workers === i)})
    worker.on('message', row => {
      console.log(JSON.stringify(row))
      for (const field in totals) totals[field] += field === 'characters' ? 1 : row[field]
    })
    worker.on('error', reject)
    worker.on('exit', code => code ? reject(Error('Worker exited ' + code)) : resolve())
  })))
  console.log(JSON.stringify(totals))
  if (totals.errors || totals.characters !== jobs.length) process.exitCode = 1
} else {
  for (const { key, source } of workerData) parentPort.postMessage(audit(key, source))
}

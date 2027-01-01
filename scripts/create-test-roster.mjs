// node scripts/create-test-roster.mjs [output.json]
// Builds a standard local character backup without querying a real player's UID.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { bladeSamples } from './lib/test-build-blades.mjs'
import { rangedSamples } from './lib/test-build-ranged.mjs'
import { polearmSamples } from './lib/test-build-polearms.mjs'
import values from '../app/domain/artifact-values.json' with { type: 'json' }
import { artifactMainValue, flatStat, planRolls, renderedNumber, resolveRoll } from '../app/domain/artifact-rolls.ts'
import { parseCharacterBackup, showcaseRosters } from '../app/domain/my-characters.ts'
import { defaultEnemy, isStoredBuild, statLabels } from '../app/calculator/engine.ts'
import { loadoutCharacters, loadoutPanel, loadoutProfile, loadoutWeaponStats, newLoadout } from '../app/calculator/loadout.ts'
import { loadoutMembers, loadoutShowcases } from '../app/calculator/loadout-roster.ts'
import { damageBuild, damageSetup } from '../app/calculator/ganyu/damage-report.ts'
import * as ganyu from '../app/calculator/ganyu/single-report.js'
import { createScene } from '../app/calculator/damage/scene.ts'
import { evaluate } from '../app/calculator/damage/evaluate.ts'

const uid = '100000000'
const now = new Date()
const samples = { ...bladeSamples, ...rangedSamples, ...polearmSamples }
assert.deepEqual(Object.keys(samples).sort(), loadoutCharacters.map(c => c.key).sort())

// Each row represents one five-star piece starting with three or four substats.
const rolls = [[3, 2, 2, 1], [2, 3, 2, 2], [3, 3, 1, 2], [2, 3, 2, 1], [3, 2, 3, 1]]
function substat(stat, count, seed) {
  const tiers = values.sub[5][stat]
  let total = 0, game = 0
  for (let i = 0; i < count; i++) {
    const tier = tiers[(seed + i * 3) % tiers.length]
    total += tier
    game = Math.fround(game + (flatStat(stat) ? tier / 100 : Math.fround(Math.fround(tier / 10000) * 100)))
  }
  return { stat, value: total / 100, shown: renderedNumber(stat, game), precision: 'uid', upgrades: count - 1 }
}

function equipment(actor, rosterPosition) {
  const [weaponId, set, sands, goblet, circlet, first, second] = samples[actor.key]
  const profile = loadoutProfile(actor.key, 'calculator')
  assert.equal(profile.weaponById.get(weaponId)?.rarity, 5, actor.name)
  const build = newLoadout(profile)
  build.weaponId = weaponId
  const [a, b] = Array.isArray(set) ? set : [set, set]
  const off = ['gladiator', 'wanderer', 'noblesse'].find(id => id !== a && id !== b)
  const pieces = [a, a, b, off, b]
  build.artifacts = ['hp', 'atk', sands, goblet, circlet].map((stat, slot) => ({
    set: pieces[slot], rarity: 5, level: 20, main: { stat, value: artifactMainValue(5, 20, stat) }, subs: [],
  }))
  const panel = () => loadoutPanel(profile, build, { teamEnabled: false }).panel
  // Reserve crit rate for common four-piece and character buffs before rolling substats.
  const setCrit = { '15041': .30, '15038': .40, '15031': .36, blizzard: .40, '15044': .20, '15047': .16, '15049': .20 }
  const actorCrit = { '10000037': .20, '10000075': .20, '10000125': .15, '10000098': .20, '10000042': .15, '10000136': .20 }
  const extra = (a === b ? setCrit[a] ?? 0 : 0) + (actorCrit[actor.id] ?? 0)
  const damage = ['cr', 'cd'].includes(circlet)
  let critRolls = Math.max(0, Math.round((.84 - extra - panel().cr) / .033))
  const preferred = actor.id === '10000054' ? ['hpPct', 'er', 'hp', 'em', 'atkPct', 'atk']
    : damage ? ['cr', 'cd', first, second, 'er', 'atkPct', 'em', 'atk']
    : [first, second, 'er', 'em', 'cr', 'cd', 'hp', 'atk']
  for (const [slot, piece] of build.artifacts.entries()) {
    const stats = [...new Set(preferred)].filter(stat => stat !== piece.main.stat && (stat !== 'cr' || critRolls > 0)).slice(0, 4)
    const counts = [...rolls[slot]]
    const critIndex = stats.indexOf('cr')
    if (damage && critIndex >= 0) {
      const available = build.artifacts.slice(slot).filter(p => p.main.stat !== 'cr').length
      const count = Math.min(3, Math.ceil(critRolls / available))
      counts[1] += counts[critIndex] - count
      counts[critIndex] = count
      critRolls -= count
    }
    piece.subs = stats.map((stat, i) => substat(stat, counts[i], Number(actor.id) + slot * 3 + i))
    const options = piece.subs.map(s => resolveRoll(5, 20, s.stat, s.shown)?.counts ?? [])
    assert.ok(planRolls(5, 20, options).valid, actor.name + ' · ' + slot)
  }
  const { attack, secondary } = loadoutWeaponStats(build)
  const weaponStats = [{ stat: 'atk', value: attack }]
  if (secondary) weaponStats.push({ stat: secondary.stat, value: secondary.value * (statLabels[secondary.stat].includes('%') ? 100 : 1) })
  return {
    uid, nickname: '全角色测试', at: now.toISOString(), uidAddedAt: now.getTime(), rosterPosition,
    level: 90, ascension: 6, con: 0, talents: [10, 10, 10], travelerElement: actor.variantElement,
    weaponId, weaponLevel: 90, weaponAscension: 6, refine: 1, weaponStats, artifacts: build.artifacts, panel: panel(),
  }
}

// Only one current showcase per traveler ID. The app indexes the other elements
// by their own key in the same UID's equipment history.
const records = new Map()
for (const actor of loadoutCharacters) {
  const previous = records.get(actor.id)
  const gear = equipment(actor, previous?.showcase.rosterPosition ?? records.size)
  if (previous) {
    assert.ok(actor.variantElement)
    previous.loadoutHistory ??= []
    previous.loadoutHistory.push(gear)
  } else {
    records.set(actor.id, { id: actor.id, plans: [], showcase: gear })
  }
}
const backup = { format: 'teyvat-my-characters', version: 1, items: [...records.values()] }
backup.items = parseCharacterBackup(JSON.stringify(backup))
const members = showcaseRosters(backup.items).get(uid)
const editions = loadoutShowcases(loadoutMembers(members, backup.items))
assert.equal(editions.size, loadoutCharacters.length)
for (const { key } of loadoutCharacters) {
  const saved = editions.get(key)
  assert.equal(saved?.length, 1, key)
  const profile = loadoutProfile(key, 'calculator')
  const build = saved[0].snapshot.a
  assert.ok(isStoredBuild(build, profile), key)
  assert.deepEqual([build.level, build.constellation, build.weaponId, build.weaponLevel, build.refinement], [90, 0, samples[key][0], 90, 1])
  assert.ok(build.artifacts.length === 5 && build.artifacts.every(p => p.rarity === 5 && p.level === 20 && p.subs.length === 4), key)
  const a = damageBuild(build, profile)
  const rows = profile.avatarKey === 'ganyu'
    ? ganyu.evaluate(ganyu.createConfig(a, damageSetup({ a, enemy: defaultEnemy() })), a).r.rows
    : evaluate(profile, a, createScene({ a })).rows
  assert.ok(rows.some(row => Number.isFinite(row.expected) && row.expected > 0), key)
}
if (process.argv[2]) await writeFile(process.argv[2], JSON.stringify(backup) + '\n')
console.log(`UID ${uid} · ${members.length} 位角色 · ${editions.size} 套配装 · ${editions.size * 5} 件圣遗物，逐项试算通过`)

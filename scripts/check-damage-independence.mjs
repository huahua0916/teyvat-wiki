// Run with node scripts/check-damage-independence.mjs.
// Only change party composition and progress. Shields, active character,
// enemy aura and other combat conditions are shared by both trials.
import assert from 'node:assert/strict'
import { defaultBuild, sets, weapons } from '../app/calculator/engine.ts'
import { equipmentParty, partyElementTypes } from '../app/calculator/equipment-party.ts'
import { loadoutCharacters, loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { weaponPassive } from '../app/calculator/weapon-passive.ts'
import { artifactConfigs, weaponConfigs } from '../app/calculator/damage/config/index.ts'
import { equipmentRules } from '../app/calculator/damage/equipment.ts'
import { weaponPartyFor } from '../app/calculator/damage/equipment/weapon-party.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import { comparisonBuffControls, fullBuffDamage, restoreEnemy } from '../app/calculator/ganyu/combat.js'

const presets = ['默认', '手动']
const visited = n => Object.fromEntries(partyElementTypes.map(el => ['visited' + el, n]))
const alone = {
  partyElements: [],
  partyTraits: { moon: 0, witch: 0, witchAlly: 0, travelerUnlocked: 0, ...visited(0) },
}
const joined = {
  partyElements: ['冰', '火', '雷'],
  partyTraits: {
    moon: 2, witch: 1, witchAlly: 1, travelerUnlocked: 1, ...visited(1),
    liyue: 3, natlan: 3, fontaine: 3, energy: 300,
  },
}

function equipWeapon(build, weapon) {
  build.weaponId = weapon.id
  build.weaponLevel = weapon.maxAscension === 6 ? 90 : 70
  build.weaponAscension = weapon.maxAscension
  build.refinement = weapon.maxRefinement
}

function equipSet(build, set) {
  // Include the four circlet-only sets, as well as complete five-piece sets.
  build.artifacts.forEach((piece, i) => { piece.set = set.slots.includes(i) ? set.id : 'none' })
}

function equipmentFields(gear) {
  return gear.rules.controls.filter(c => c.group === 'artifact' || c.group === 'weapon')
}

// Team buffs and talents can legitimately change the stats used by a
// conversion. Replay both weapons against the same pre-conversion panel.
function weaponContribution(profile, build, gear, scene, reference) {
  const values = gear.weaponSource.conditions
  const trial = { ...build, weaponConditions: values, weaponTriggers: { enabled: true, values } }
  const { counts } = weaponPartyFor({ profile, build: trial })
  const { bonuses, damage } = weaponPassive(profile.character, trial, scene, reference.base,
    reference.weaponSource.input, 'static', counts)
  return { counts, bonuses, damage }
}

function setContribution(gear, set) {
  // Exclude defensive-only effects such as the wearer's elemental resistance.
  return gear.effects.filter(e => e.name === set.name || e.name === set.name + ' 4件')
    .filter(e => Object.keys(e.bonuses).length).map(e => e.bonuses)
}

function checkRosterGear(profile, build, set) {
  const solo = createScene({ a: build, ...alone })
  const full = createScene({ a: build, ...joined })
  for (const preset of presets) {
    const label = [profile.avatarKey, weaponConfigs[build.weaponId].name, set?.name ?? '散件', preset].join(' / ')
    const a = equipmentRules(profile, build, solo)
    const b = equipmentRules(profile, build, full)
    const fields = equipmentFields(a)
    assert.deepEqual(equipmentFields(b), fields, '队伍改变了装备条件 ' + label)
    assert.deepEqual(b.rules.reactionBonus, a.rules.reactionBonus, '队伍改变了装备反应加成 ' + label)
    assert.deepEqual(b.rules.shred, a.rules.shred, '队伍改变了装备减抗 ' + label)
    if (set) {
      assert.deepEqual(setContribution(b, set), setContribution(a, set), '队伍改变了套装加成 ' + label)
    } else {
      assert.deepEqual(weaponContribution(profile, build, b, full, a), weaponContribution(profile, build, a, solo, a),
        '队伍改变了武器加成 ' + label)
    }
    if (preset === presets[0]) {
      for (const field of fields) solo.values[field.key] = full.values[field.key] = field.max
    }
  }
}

let wearers = 0, weaponPairs = 0, setPairs = 0
const weaponIds = new Set()
for (const { key } of loadoutCharacters) {
  const profile = loadoutProfile(key, 'calculator')
  if (profile.avatarKey === 'ganyu') continue
  wearers++
  const build = newLoadout(profile)
  build.constellation = 6
  for (const weapon of profile.weapons) {
    equipWeapon(build, weapon)
    checkRosterGear(profile, build)
    weaponIds.add(weapon.id)
    weaponPairs++
  }
  for (const set of Object.values(artifactConfigs)) {
    equipSet(build, set)
    checkRosterGear(profile, build, set)
    setPairs++
  }
}
assert.deepEqual(weaponIds, new Set(Object.values(weaponConfigs).map(w => w.id)))
console.log({ wearers, weapons: weaponIds.size, sets: Object.keys(artifactConfigs).length,
  weaponPairs, setPairs, rosterChecks: (weaponPairs + setPairs) * presets.length })

// Ganyu has a dedicated damage path. Hold resonance fixed so a change in
// any hit or stat comes from an unintended dependence on the other slots.
const enemy = restoreEnemy({ aura: 'pyro' })
const solo = equipmentParty(alone)
const full = { ...equipmentParty(joined), resonance: solo.resonance }
assert.deepEqual(new Set(sets.map(s => s.id)), new Set(['none', ...Object.keys(artifactConfigs)]))
let ganyuChecks = 0
for (const bow of weapons) for (const set of sets) {
  const build = defaultBuild()
  equipWeapon(build, bow)
  equipSet(build, set)
  for (const preset of presets) {
    const label = ['甘雨', bow.name, set.name, preset].join(' / ')
    const fields = comparisonBuffControls(build, solo)
    assert.deepEqual(comparisonBuffControls(build, full), fields, '队伍改变了装备条件 ' + label)
    const a = fullBuffDamage(build, enemy, build, solo)
    const b = fullBuffDamage(build, enemy, build, full)
    assert.deepEqual(a.errors, [], label)
    assert.deepEqual(b.errors, [], label)
    assert.deepEqual(b.panel, a.panel, '队伍改变了装备面板 ' + label)
    assert.deepEqual(b.rows, a.rows, '队伍改变了装备伤害 ' + label)
    if (preset === presets[0]) {
      build.equipmentBuffs = Object.fromEntries(fields.flatMap(g => g.items.map(c => [c.key, c.max])))
    }
    ganyuChecks++
  }
}
console.log({ bows: weapons.length, setsWithUnassigned: sets.length, ganyuChecks })

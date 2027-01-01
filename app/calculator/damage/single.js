import { isSkillEffect, supportHits, supportElement } from './support/view.ts'
import { equipmentParty, soloParty } from '../equipment-party.ts'
import { levelKey, trialActor } from '../ganyu/damage-trial.ts'
import { damageNames } from '../ganyu/damage-report.ts'
import { changedPieces, panelFields, panelRows, updateConfig } from '../ganyu/single-report.js'
import { levels } from './choices.js'
import { talentInfo } from './basic.ts'
import { highlightIds, hitCountSuffix } from './config/highlights.ts'
import { attackLabels, elementNames } from './scene.ts'
import { extraReactions, reactionTitle, reactionView } from './reaction-view.ts'
import { effectiveBuild } from './evaluate.ts'
import { evaluateForms } from './forms.ts'
import { activeSets, gainsFor, replaceWeapon, trialScene, unionRows } from './trial.ts'
import { actionControls, actionValue, copyActions } from './config/conditions.ts'

const gear = { actor: 'actor', weapon: 'bow', artifact: 'relics' }
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b)
const rank = key => levels.find(level => level.key === key)
const weaponSpec = b => ({
  id: b.weaponId, rank: levelKey(b.weaponLevel, b.weaponAscension), refinement: b.refinement,
})

function withEnvironment(actions, base, current) {
  const scene = trialScene(current.scene, base.scene, Object.keys(gear))
  return { ...base, scene: copyActions(scene, current.scene, actions) }
}
function restoreSection(actions, tab, now, reference, initial) {
  const key = gear[tab]
  const restored = trialScene(now.scene, (key ? reference : initial).scene, [tab])
  const scene = tab === 'actor' ? copyActions(restored, initial.scene, actions) : restored
  return key ? { ...now, [key]: reference[key], scene } : { ...now, scene }
}
function changes(actions, now, base, initial, result, baseline) {
  const pieces = changedPieces(now.relics, base.relics)
  // Automatic layers follow the character state. They are not separate
  // equipment edits, and resetting the equipment cannot undo that state.
  const previous = { ...baseline.ev }
  for (const { key, value } of result.controls) {
    if (now.scene.values[key] === base.scene.values[key]) previous[key] = value
  }
  const changed = group => result.controls.some(c =>
    (c.group || 'actor') === group && c.value !== previous[c.key])
  const actor = !same(now.actor, base.actor) || changed('actor')
  const action = [...actions.values()].some(c => actionValue(now.scene, c) !== actionValue(initial.scene, c))
  const weapon = !same(now.bow, base.bow) || changed('weapon')
  const artifact = pieces.some(Boolean) || changed('artifact')
  const edited = tab => !same(now.scene, trialScene(now.scene, initial.scene, [tab]))
  const party = edited('party'), enemy = edited('enemy'), reaction = edited('reaction')
  return { actor: actor || action, weapon, artifact, pieces, previous, party, enemy, reaction,
    gear: actor || weapon || artifact, environment: action || party || enemy || reaction }
}

// Sort by the input action, even when a stance changes its damage type.
function normalOrder(row) {
  const kind = row.actionKind ?? row.kind
  return kind === 'charged' ? 1 : kind === 'plunge' ? 2 : 0
}
function options(current, baseline) {
  const groups = new Set(unionRows([current, baseline]).filter(row => !row.split).map(row => row.group))
  const support = [...current.support, ...baseline.support]
  for (const row of support) if (isSkillEffect(row)) groups.add(row.group)
  return Object.entries(attackLabels)
    .filter(([key]) => key === 'main' || groups.has(key))
    .map(([value, label]) => ({ value, label }))
}
function present(row) {
  if (!row) return
  const label = row.group === 'extra' ? row.label.split(' · ')[0] : row.label
  const reaction = reactionView(row)
  const count = hitCountSuffix(row)
  return {
    id: row.id, label: label + count, formTag: row.split ? undefined : row.formTag, raw: row, element: row.element, kind: damageNames[row.element],
    missed: row.count === 0, noCrit: row.noCrit, unit: row.noCrit ? '不可暴击' : '',
    expected: row.expected, crit: row.crit, ...reaction,
    reactionTitle: reactionTitle(row) + count,
  }
}
function reportHits(current, baseline, view) {
  const rows = unionRows([current, baseline])
  const highlights = view === 'main' ? highlightIds([current, baseline]) : undefined
  const visible = rows.filter(row => highlights ? highlights.has(row.id) : !row.split && row.group === view)
  if (view === 'normal') visible.sort((a,b) => normalOrder(a) - normalOrder(b))
  const extras = extraReactions([current,baseline], new Set(visible.map(row=>row.id)))
  for (const row of rows) if (extras.has(row.id)) visible.push(row)
  const before = new Map(baseline.rows.map(r => [r.id, r]))
  const after = new Map(current.rows.map(r => [r.id, r]))
  const list = visible.map(row => {
    const hit = present(after.get(row.id))
    const previous = present(before.get(row.id))
    const display = hit || previous
    return { ...display, reactionTitle: extras.get(row.id) ?? display.reactionTitle,
      previous, vanished: !hit, separate: !hit || !previous }
  })
  return [...list, ...supportHits(current, baseline, view, supportElement(current.profile.character.element))]
}

// Only the input and report formats vary. Drafts, reference snapshots, resets,
// scrolling and dialogs are owned by the same session and view as Ganyu.
export function rosterSession(profile) {
  const { character } = profile
  const actions = actionControls(character.key)
  const element = Object.keys(elementNames).find(key => elementNames[key] === character.element)
  const fields = [...panelFields.slice(0, -1), [element, character.element + '元素伤害', true]]
  const talents = talentInfo(character.key)
  const buildFor = (initial, config) => {
    const { actor, bow, relics } = config
    const { normal, skill, burst, constellation } = actor
    const { level, ascension } = rank(actor.rank)
    const weapon = rank(bow.rank)
    return { ...replaceWeapon(profile, initial, bow.id), level, ascension, constellation,
      talents: { normal, skill, burst }, talentMode: 'effective', artifacts: relics,
      weaponLevel: weapon.level, weaponAscension: weapon.ascension, refinement: bow.refinement }
  }
  return {
    element, talents, options, reportHits, buildFor,
    withEnvironment: withEnvironment.bind(null, actions),
    restoreSection: restoreSection.bind(null, actions),
    changes: changes.bind(null, actions),
    createConfig(source, scene) {
      const b = effectiveBuild(profile, source)
      return { actor: trialActor(b), bow: weaponSpec(b), relics: b.artifacts, scene, stacks: {} }
    },
    updateConfig(config, scope, key, value, build) {
      if (scope === 'scene') return { ...config, scene: value }
      if (scope === 'equipment') {
        const values = { ...config.scene.values, [key]: value }
        return { ...config, scene: { ...config.scene, values } }
      }
      if (scope === 'bow' && key === 'id' && value !== config.bow.id) {
        const next = replaceWeapon(profile, build, value)
        return { ...config, bow: weaponSpec(next) }
      }
      return updateConfig(config, scope, key, value)
    },
    evaluate({ scene }, build, substats) {
      const report = evaluateForms(profile, build, scene, substats)
      const ev = Object.fromEntries(report.controls.map(c => [c.key, c.value]))
      const suits = activeSets(build).map(group => ({ ...group,
        items: report.controls.filter(c => c.key.startsWith('artifact.' + group.set.id + '.'))
          .map(c => ({ ...c, label: c.label.replace(group.title + ' · ', '') })),
      }))
      const p = equipmentParty(scene.teamEnabled === false ? soloParty(scene) : scene, character.element)
      return { ...report, ev, suits, p }
    },
    stats: (before, after) => panelRows(before.panel, after.panel, fields),
    gains: (result, rolls, row, metric) => gainsFor(result, rolls, row?.support ?? row?.raw, metric),
  }
}

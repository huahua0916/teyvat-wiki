import type { Build } from '../../engine.ts'
import type { PartyInput } from '../../equipment-party.ts'
import { loadoutPanel, loadoutProfile } from '../../loadout.ts'
import type { Panel } from '../contract.ts'
import { createScene } from '../scene.ts'
import { evaluateSupport } from './index.ts'

// Use the dedicated bow engine's combat panel for the same snapshot, including
// trial rolls. Only missing fields (notably healing) come from the shared sheet.
export function ganyuSupport(build: Build, party: PartyInput, values: Record<string, number>, combat: Partial<Panel>) {
  const profile = loadoutProfile()
  const { panel, base, effects } = loadoutPanel(profile, build, party)
  const scene = { ...createScene(party), values, fullBuffs: true }
  return evaluateSupport({ build, profile, scene, base, panel: { ...panel, ...combat } }, [], effects).support
}

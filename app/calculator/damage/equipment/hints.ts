import { artifactConfigs } from '../config/artifacts/index.ts'
import { weaponConfigs } from '../config/weapons/index.ts'

// A single condition key is used in the active build and in comparisons.
export function equipmentHint(key: string) {
  const [group, id, field] = key.split('.')
  if (!id || !field) return
  if (group === 'weapon') return weaponConfigs[Number(id)]?.hints?.[field]
  if (group === 'artifact') return artifactConfigs[id]?.hints?.[field]
}

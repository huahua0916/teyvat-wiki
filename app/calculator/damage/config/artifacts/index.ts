import data from '../../../data.json' with { type: 'json' }
import { setRules } from './ganyu.ts'
import { artifactRules } from './sets.ts'
import type { ArtifactRule } from './schema.ts'

export type ArtifactConfig = typeof data.sets[number] & ArtifactRule & {
  ganyu: typeof setRules[string]
}

// Preserve the existing build keys (including wanderer, emblem, etc.).
// catalogId is the stable link to the wiki catalog and imported artifacts.
export const artifactConfigs: Record<string, ArtifactConfig> = Object.fromEntries(
  data.sets.map(set => {
    const rule = artifactRules[set.id], ganyu = setRules[set.id]
    if (!rule || !ganyu) throw new Error('缺少圣遗物配置 ' + set.id)
    return [set.id, { ...set, ...rule, ganyu }]
  }),
)

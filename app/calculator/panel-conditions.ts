import { attributeConfigs } from './damage/config/attributes.ts';
import { artifactConfigs } from './damage/config/artifacts/index.ts';
import type { Build, Stat } from './engine.ts';
import type { PassiveControl } from './weapon-passive.ts';

export interface PanelCondition extends PassiveControl {
  name: string;
  set?: string;
  linked?: boolean;
  bonuses?: Partial<Record<Stat, number>>;
  special?: Record<string, number>;
  other?: Record<string, number>;
}

// Only expose effects whose requirements are met by this build. Values from
// old snapshots must not activate a talent or a set the wearer has lost.
export function panelConditions(id: string, build: Build, counts: Record<string, number>) {
  const result: PanelCondition[] = [];
  function field(key: string, label: string, name: string, options: Partial<PanelCondition>, max = 1) {
    const raw = options.linked
      ? (build.weaponTriggers?.enabled ? build.weaponTriggers.values?.low : 0)
      : build.panelConditions?.[key];
    const value = raw && Number.isInteger(raw) && raw > 0 && raw <= max ? raw : 0;
    const condition = { key, name, label, max, value, ...options };
    result.push(condition);
    return condition;
  }
  const control = attributeConfigs[id]?.condition;
  if (control && build.ascension >= (control.ascension ?? 0)) {
    field(control.key, control.label, control.name, control.options(build));
  }
  const set = Object.keys(counts).find(key => key !== 'none' && counts[key]! >= 4);
  if (!set) return result;
  const config = artifactConfigs[set];
  config?.panel?.({ set, name: config.name + ' 4件', field });
  return result;
}

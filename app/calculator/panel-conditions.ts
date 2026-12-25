import { sets, type Build, type Stat } from './engine.ts';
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
  if (id === '10000046' && build.ascension >= 4) {
    field('low', '生命值低于 50%', '血之灶火', { linked: build.weaponId === 13501, bonuses: { pyro: .33 } });
  }
  if (id === '10000037' && build.ascension >= 4) {
    field('field', '处于降众天华领域内', '天地交泰', { bonuses: { cryo: .2 } });
  }
  if (id === '10000052') {
    const rate = Math.min(30, 21 + build.talents.skill);
    field('eye', '雷罚恶曜之眼生效', '神变·恶曜开眼', { special: { 元素爆发伤害: rate * .9 } });
  }
  const set = Object.keys(counts).find(key => key !== 'none' && counts[key]! >= 4);
  if (!set) return result;
  const name = sets.find(s => s.id === set)?.name + ' 4件';
  switch (set) {
    case 'shimenawa':
      field(set, '施放战技并消耗能量', name, { set, special: { 普通攻击伤害: 50, 重击伤害: 50, 下落攻击伤害: 50 } });
      break;
    case '15032':
      field(set, '装备者处于后台', name, { set, special: { 元素战技伤害: 25 } });
      break;
    case 'noblesse':
      field(set, '已施放元素爆发', name, { set, bonuses: { atkPct: .2 } });
      break;
    case '15017':
      field(set, '元素战技命中敌人', name, { set, bonuses: { atkPct: .2 }, other: { 护盾强效: 30 } });
      break;
    case 'blizzard': {
      const status = field(set, '攻击目标状态', name, { set, choices: ['未触发', '冰附着', '冻结'] }, 2);
      // Target-dependent crit does not increase the character's general crit.
      status.special = { 对目标暴击率: status.value * 20 };
      break;
    }
    case '15006': {
      const skill = field(set, '施放元素战技层数', name, { set, unit: '层' }, 3);
      skill.bonuses = { pyro: .075 * skill.value };
      break;
    }
  }
  return result;
}

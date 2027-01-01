import stats from '../loadout-stats.json' with { type: 'json' };
import { visibleWeaponFields } from '../damage/config/weapons/groups.ts';
import { weaponBasis } from '../damage/config/weapons/basis.ts';
import { daybreakLevels } from './passive-tables.js';

const extraDefs = {
  15416: [{ key: 'totalEnergy', label: '队伍能量上限总和', min: 60, max: 360, hint: '含甘雨的 60 点' }],
  15433: [{ key: 'netMoon', label: '月兆状态', min: 0, max: 2, choices: ['无月兆', '初辉', '满辉'], hint: '仅在触发元素反应后计入精通' }],
};
const renamed = {
  elegy: ['别离之歌', '未生效', '已生效'],
  aqua: ['附近敌人', '无', '有'],
  heartSkill: ['元素战技', '未施放', '已施放'],
  heartBond: ['生命之契', '未增加', '已增加'],
  heartHeal: ['自身装备治疗', '未触发', '已触发'],
  heartGrace: ['满层疗护残留', '已结束', '4 秒内'],
  ptHex: ['魔导·秘仪', '未生效', '已生效'],
  silverDawn: ['白冕的遗礼', '未生效', '已生效'],
  crescent: ['命中要害增益', '未生效', '已生效'],
  waltzNormal: ['战技命中后', '未生效', '已生效'],
  waltzSkill: ['普攻命中后', '未生效', '已生效'],
  windblume: ['施放战技后的增益', '未生效', '已生效'],
  fullEnergy: ['元素能量', '未充满', '已充满'],
  playstation: ['PlayStation 平台', '否', '是'],
  squire: ['森林教诲', '未生效', '已生效'],
  sun: ['目标灼心', '未附加', '已附加'],
  stillness: ['受到治疗', '未触发', '已触发'],
  snare: ['元素反应', '未触发', '已触发'],
  ptRainbow: ['后台命中的攻击增益', '未生效', '已生效'],
  covenant: ['战技后精通增益', '未生效', '已生效'],
  venom: ['蛇信的死毒', '未生效', '已生效'],
  cage: ['霜妖精的报恩期间附近存在月笼', '否', '是'],
};
const units = { rangeGauge: '枚', dayNormal: '档', daySkill: '档', dayBurst: '档' };
const energyCommon = [60, 120, 160, 180, 200, 220, 240, 250, 260, 270, 280, 300, 320, 340, 360];
export function energyOptions(min, max, value) {
  const values = [...new Set([...energyCommon, min, max, value])]
    .filter(n => Number.isInteger(n) && n >= min && n <= max)
    .sort((a, b) => a - b);
  return [...values.map(n => ({ n, text: n + ' 点' })), { n: 'custom', text: '自定义…' }];
}
export function field(c, value, source, stacks) {
  const labels = renamed[c.key],
    choices = c.choices ?? labels?.slice(1);
  const label = labels?.[0] ?? c.label;
  const min = c.min ?? 0, max = c.max;
  const energy = c.key === 'totalEnergy';
  const other = c.key === 'stoneSame' ? stacks.stoneOther : c.key === 'stoneOther' ? stacks.stoneSame : 0;
  const options = energy ? energyOptions(min, max, value) : Array.from({ length: max - min + 1 }, (_, i) => {
    const n = min + i;
    return {
      n, text: choices?.[n] ?? (max === 1 && min === 0 ? (n ? '是' : '否') : n + ' ' + (units[c.key] ?? '层')),
      disabled: (c.key === 'stoneSame' || c.key === 'stoneOther') && n + other > 3,
    };
  });
  /** @type {[string, string][]} */
  const benefits = [];
  /** @type {string[]} */
  const basis = [];
  return { key: c.key, source, label, value, min, max, energy, options, locked: !!c.locked, hint: c.hint, benefits, basis };
}
const percent = (n) => '+' + Number(n.toFixed(2)) + '%';
const rankValues = (id, rank) => stats.equipment[id]?.ranks[rank - 1]?.values ?? [];

// Only the unconditional part of a damage passive belongs above the controls.
// Team size, energy and stack-dependent amounts stay with their selectors.
function fixedEffects(id, [a, b]) {
  switch (id) {
    case 15402:
    case 15507: return [['战技与爆发伤害', percent(a)]];
    case 15405: return [['普攻伤害', percent(a)], ['重击伤害', '−10%']];
    case 15414: return [['普攻伤害', percent(a)], ['重击伤害', percent(b)]];
    case 15437: return [['元素充能效率', percent(a)]];
    case 15501: return [['暴击伤害', percent(a)]];
    case 15502: return [['普攻与重击伤害', percent(a)]];
    case 15503: return [['元素精通', '+' + a]];
    case 15508: return [['生命值上限', percent(a)]];
    case 15509: return [['攻击力', percent(a)]];
    case 15511: return [['全元素伤害', percent(a)]];
    case 15512: return [['重击伤害', percent(a)]];
    case 15516: return [['防御力', percent(a)]];
    default: return [];
  }
}

// Simple toggles have no layer table.
function toggleEffects({ key, value }, [a, b, , geo, lunar]) {
  switch (key) {
    case 'venom': return [['全队星烁增伤', percent(value * b)]];
    case 'cage': return [['队友岩伤', percent(value * geo)], ['队友月结晶增伤', percent(value * lunar)]];
    case 'aqua': return [['伤害加成', percent(value * b)]];
    case 'crescent':
    case 'windblume': return [['攻击力', percent(value * a)]];
    case 'waltzNormal': return [['普攻伤害', percent(value * b)]];
    case 'waltzSkill': return [['战技伤害', percent(value * a)]];
    case 'squire':
    case 'covenant': return [['元素精通', '+' + value * a]];
    case 'sun': return [['重击伤害', percent(value * b)]];
    case 'stillness': return [['伤害加成', percent(value * a)]];
    default: return [];
  }
}

export function effectCells(weapon, rank, stacks, table) {
  const pct = rankValues(weapon.id, rank);
  switch (weapon.id) {
    case 15502:
    case 15414:
      // These tables show the combined bonus, including the fixed part above.
      return table.headers.map((name, i) => {
        const total = parseFloat(table.rows[table.current][i + 1]);
        const base = pct[weapon.id === 15502 ? 0 : i];
        const label = weapon.id === 15414 ? name.replace('伤害', '额外增伤') : name;
        return [label, percent(total - base)];
      });
    case 15416:
      return [['爆发伤害', percent(Math.min(stacks.totalEnergy * pct[0], pct[1]))]];
    case 15433:
      return [['元素精通', table.rows[table.current][1]]];
    default:
      return table.headers.map((name, i) => [name, table.rows[table.current][i + 1]]);
  }
}

// Manual bow passives are independent of resonance and artifact trials.
export const layerDefs = {
  ...extraDefs,
  15512: [{ key: 'magicHand', label: '手法层数', min: 1, max: 3, hint: '每名冰元素角色计 1 层，包括甘雨' }],
  15514: [{ key: 'vulture', label: '异元素增益', min: 0, max: 2, hint: '每名非冰元素队友计 1 层' }],
  15431: [{ key: 'chain', label: '碎链层数', min: 0, max: 3, hint: '纳塔或非冰元素队友每人计 1 层' }],
  15435: [
    { key: 'stoneSame', label: '同元素增益', min: 0, max: 3, hint: '仅计冰元素队友，不含甘雨' },
    { key: 'stoneOther', label: '异元素增益', min: 0, max: 3, hint: '每名非冰元素队友计 1 层' },
  ],
};
export function readStacks(d = {}) {
  const stacks = {};
  for (const { key, min, max } of Object.values(layerDefs).flat()) {
    const n = d?.[key];
    stacks[key] = Number.isInteger(n) && n >= min && n <= max ? n : min;
  }
  stacks.stoneOther = Math.min(stacks.stoneOther, 3 - stacks.stoneSame);
  return stacks;
}
export function weaponCounts(id, stacks) {
  const counts = { same: 0, other: 0, chain: 0, energy: 0, moon: 0 };

  switch (id) {
    case 15416:
      return { ...counts, energy: stacks.totalEnergy - 60 };
    case 15433:
      return { ...counts, moon: stacks.netMoon };
    case 15512:
      return { ...counts, same: stacks.magicHand - 1, other: 0 };
    case 15514:
      return { ...counts, other: stacks.vulture };
    case 15431:
      return { ...counts, chain: stacks.chain };
    case 15435:
      return { ...counts, same: stacks.stoneSame, other: stacks.stoneOther };
  }
}

// A missing trial is the bow's minimum, even when the real party is full.
export function weaponPartyFor({ weaponId, equipmentBuffs }) {
  if (layerDefs[weaponId]) return weaponCounts(weaponId, readStacks(equipmentBuffs));
}

// Comparison controls share the single-build keys. They live in equipment
// settings, separate from the party used by resonance and artifact sets.
export function weaponPartyControls({ weaponId, equipmentBuffs }) {
  if (!layerDefs[weaponId]) return [];
  const stacks = readStacks(equipmentBuffs);
  if (!weaponCounts(weaponId, stacks)) return [];
  return layerDefs[weaponId].map((c) => {
    const control = { ...c, base: c.min, manual: true };
    if (c.key !== 'stoneSame' && c.key !== 'stoneOther') return control;
    const row = field(c, stacks[c.key], 'stacks', stacks);
    const choices = row.options.filter(o => !o.disabled).map(o => o.text);
    return { ...control, choices, max: choices.length - 1 };
  });
}

// Multi-control bows use separate triggers for one cumulative effect. Put the
// incremental benefit on the trigger that contributes it, including caps.
function splitTriggers(id, fields, ev, stacks, values) {
  const assign = (key, label, value) => {
    const field = fields.find(f => f.key === key);
    if (field) field.benefits.push([label, value]);
  };
  switch (id) {
    case 15304:
      for (const field of fields) {
        const value = ['−10%', '0%', percent(values[0])][field.value];
        assign(field.key, field.key === 'slingshot' ? '普攻与箭矢' : '绽发', value);
      }
      return true;
    case 15433:
      if (ev.snare) {
        assign('snare', '元素精通', '+' + values[0]);
        if (stacks.netMoon === 2) assign('netMoon', '额外元素精通', '+' + values[1]);
      }
      return true;
    case 15513: {
      let layers = 0;
      for (const field of fields) {
        if (!field.value || field.locked || field.key === 'heartGrace') continue;
        const before = layers ? values[layers - 1] : 0;
        assign(field.key, '生命值上限', percent(values[layers++] - before));
        if (layers === 3) assign(field.key, '满层爆发暴击率', percent(values[3]));
      }
      if (layers < 3 && ev.heartGrace) assign('heartGrace', '爆发暴击率', percent(values[3]));
      return true;
    }
    case 15515: {
      const standard = daybreakLevels(ev, { ptDayHit: ev.ptDayHit });
      const final = daybreakLevels(ev, ev);
      for (const [key, label] of [['dayNormal','普攻'], ['daySkill','战技'], ['dayBurst','爆发']]) {
        const gain = levels => percent(levels * values[1]);
        assign(key, label + '增伤', gain(ev[key]));
        if (standard[key] > ev[key]) assign('ptDayHit', label + '增伤', gain(standard[key] - ev[key]));
        if (final[key] > standard[key]) assign('ptHex', label + '增伤', gain(final[key] - standard[key]));
      }
      return true;
    }
    default:
      return false;
  }
}

// A single trigger with multiple stats keeps the original two-column row.
export function passiveLayout(weapon, refinement, stacks, current) {
  const values = rankValues(weapon.id, refinement);
  const fixed = fixedEffects(weapon.id, values);
  const manual = layerDefs[weapon.id] ?? [];
  /** @type {ReturnType<typeof field>[]} */
  const fields = current.gear.items.map((c) => {
    const entry = field(c, current.ev[c.key], 'equipment', stacks);
    entry.benefits = toggleEffects(entry, values);
    return entry;
  });
  const totals = [];
  let note = current.gear.note || '';
  // Only associate a numeric effect with the condition that actually controls it.
  for (const [i, c] of manual.entries()) {
    const entry = field(c, stacks[c.key], 'stacks', stacks);
    fields.push(entry);
    if (weapon.id === 15433) continue;
    const effects = effectCells(weapon, refinement, stacks, current.layers[i]);
    if (effects.length === 1) entry.benefits = effects;
    else totals.push(...effects);
  }
  if (splitTriggers(weapon.id, fields, current.ev, stacks, values) || manual.length) note = '';
  else {
    for (const table of current.layers) {
      const row = table.rows[table.current];
      if (!row) continue;
      const effects = effectCells(weapon, refinement, stacks, table);
      if (weapon.id === 15511) {
        const hunt = fields.find(f => f.key === 'huntActive');
        if (hunt?.value) hunt.benefits = effects;
        continue;
      }
      const owner = fields.length === 1 ? fields[0] : fields.find((x) => x.key === 'predator');
      if (owner && owner.value < owner.max && /^\d+ 层$/.test(owner.options.at(-1)?.text) &&
          owner.options.length === table.rows.length && weapon.id !== 15502) {
        const cap = effectCells(weapon, refinement, stacks, { ...table, current: table.rows.length - 1 });
        owner.basis.push('满层可得' + cap.map(([name, value]) => name + ' ' + value).join('、'));
      }
      if (
        effects.length === 1 &&
        owner &&
        current.layers.length === 1 &&
        owner.options.length === table.rows.length
      ) {
        owner.benefits = effects;
        note = '';
      } else if (!note) totals.push(...effects);
    }
    if (note && fields.length === 1) {
      const single = note.match(/^(.+) (\+[\d.]+%?)$/);
      if (single) {
        fields[0].benefits = [single.slice(1)];
        note = '';
      }
    }
  }
  const visible = visibleWeaponFields(fields);
  const basis = weaponBasis({
    id: weapon.id, refinement, fields: visible, panel: current.r?.panel ?? {}, fixed, totals,
    bowProc: current.r?.rows?.find(hit => hit.id.startsWith('weapon-')),
  });
  if (weapon.id === 15301) basis.totalBasis.push('按各段命中前附着判定 · 水或火附着时增伤 ' + percent(values[0]));
  if (weapon.id === 15302) {
    const hit = [current.sv?.weakspot && '箭矢', current.sv?.bloomWeakspot && '绽发'].filter(Boolean);
    basis.totalBasis.push(hit.length ? hit.join('、') + '命中要害 · 增伤 ' + percent(values[0]) : '未命中要害，当前无加成');
  }
  return { fixed, fields: visible, totals, ...basis, note };
}

const extraDefs = {
  15416: [{ key: 'totalEnergy', label: '队伍能量上限总和', min: 60, max: 360 }],
  15433: [{ key: 'netMoon', label: '月兆状态', min: 0, max: 2, choices: ['无月兆', '初辉', '满辉'] }],
  15437: [{ key: 'venom', label: '蛇信的死毒', min: 0, max: 1, choices: ['未生效', '已生效'] }],
  15516: [{ key: 'fairy', label: '霜妖精效果', min: 0, max: 2, choices: ['未触发', '仅报恩', '报恩与恶戏'] }],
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
  waltzNormal: ['战技命中后的普攻增益', '未生效', '已生效'],
  waltzSkill: ['普攻命中后的战技增益', '未生效', '已生效'],
  windblume: ['施放战技后的增益', '未生效', '已生效'],
  fullEnergy: ['元素能量', '未充满', '已充满'],
  playstation: ['PlayStation 平台', '否', '是'],
  squire: ['森林教诲', '未生效', '已生效'],
  sun: ['目标灼心', '未附加', '已附加'],
  stillness: ['受到治疗', '未触发', '已触发'],
  snare: ['元素反应', '未触发', '已触发'],
  ptRainbow: ['后台命中的攻击增益', '未生效', '已生效'],
  covenant: ['战技后精通增益', '未生效', '已生效'],
};
const units = { rangeGauge: '枚', dayNormal: '档', daySkill: '档', dayBurst: '档' };
const energyCommon = [60, 120, 160, 180, 200, 220, 240, 250, 260, 270, 280, 300, 320, 340, 360];
export function field(c, value, source, stacks) {
  const labels = renamed[c.key],
    choices = c.choices ?? labels?.slice(1);
  const label = labels?.[0] ?? c.label;
  const energy = c.key === 'totalEnergy';
  const values = energy
    ? [...new Set([...energyCommon, value])].sort((a, b) => a - b)
    : Array.from({ length: c.max - (c.min ?? 0) + 1 }, (_, i) => i + (c.min ?? 0));
  const other = c.key === 'stoneSame' ? stacks.stoneOther : c.key === 'stoneOther' ? stacks.stoneSame : 0;
  const options = values.map((n) => ({
    n,
    text: choices?.[n] ?? n + ' ' + (energy ? '点' : units[c.key] ?? '层'),
    disabled: (c.key === 'stoneSame' || c.key === 'stoneOther') && n + other > 3,
  }));
  if (energy) options.push({ n: 'custom', text: '自定义…' });
  return { key: c.key, source, label, value, options, locked: !!c.locked, hint: c.hint, benefits: [] };
}
const percent = (n) => '+' + Number(n.toFixed(2)) + '%';
export function effectCells(weapon, rank, stacks, table) {
  const pct = [...weapon.refinements[rank - 1].matchAll(/(\d+(?:\.\d+)?)%/g)].map((m) => Number(m[1]));
  switch (weapon.id) {
    case 15416:
      return [['爆发伤害', percent(Math.min(stacks.totalEnergy * pct[0], pct[1]))]];
    case 15433:
      return [['元素精通', table.rows[table.current][1]]];
    case 15437:
      return [['全队星烁反应伤害', percent(stacks.venom ? pct[1] : 0)]];
    case 15516:
      return [
        ['自身岩伤、月结晶', percent(stacks.fairy > 0 ? pct[1] : 0)],
        ['队友岩伤、月结晶', percent(stacks.fairy === 2 ? pct[3] : 0)],
      ];
    default:
      return table.headers.map((name, i) => [name, table.rows[table.current][i + 1]]);
  }
}

// Manual passives live with the weapon. Resonance and artifacts use the real party.
export const layerDefs = {
  ...extraDefs,
  15512: [{ key: 'magicHand', label: '手法层数', min: 1, max: 3 }],
  15514: [{ key: 'vulture', label: '异元素增益', min: 0, max: 2 }],
  15431: [{ key: 'chain', label: '碎链层数', min: 0, max: 3 }],
  15435: [
    { key: 'stoneSame', label: '同元素增益', min: 0, max: 3 },
    { key: 'stoneOther', label: '异元素增益', min: 0, max: 3 },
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

// Keep single-value benefits beside their control and multi-stat effects on their own line.
export function passiveLayout(weapon, refinement, stacks, current) {
  const manual = layerDefs[weapon.id] ?? [];
  const fields = current.gear.items.map((c) => field(c, current.ev[c.key], 'equipment', stacks));
  const totals = [];
  let note = current.gear.note || '';
  // Only associate a numeric effect with the condition that actually controls it.
  for (const [i, c] of manual.entries()) {
    const entry = field(c, stacks[c.key], 'stacks', stacks);
    const effects = effectCells(weapon, refinement, stacks, current.layers[i]);
    if (effects.length === 1) entry.benefits = effects;
    else totals.push(...effects);
    if (c.key === 'fairy') entry.hint = '附近有月笼时，恶戏可为其他队友提供增益';
    if (c.key === 'totalEnergy') entry.hint = '含甘雨的 60 点';
    fields.push(entry);
  }
  if (manual.length) note = '';
  else {
    for (const table of current.layers) {
      const row = table.rows[table.current];
      if (!row) continue;
      const effects = table.headers.map((label, j) => [label, row[j + 1]]);
      const owner = fields.length === 1 ? fields[0] : fields.find((x) => x.key === 'predator');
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
    if (weapon.id === 15515 && note) {
      const parts = [...note.matchAll(/(普攻|战技|爆发) (\+[\d.]+%)/g)];
      if (parts.length === 3) {
        totals.push(...parts.map((p) => p.slice(1)));
        note = '';
      }
    }
  }
  return { fields, totals, note };
}

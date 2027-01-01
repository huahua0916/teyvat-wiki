import { ganyuEffects } from '../damage/config/pilots/ganyu.ts';
import { calculate, slots as traceSlot } from '../engine.ts';
import levelMultipliers from '../reaction-levels.json' with { type: 'json' };
import { weaponById, setById, auras } from './combat.js';
import { damageMetrics, formatDamage } from './damage-report.ts';
import { inactive, noCrit, chargeSource } from './single-report.js';

const dp = (x, d = 2) => Number(x.toFixed(d)).toLocaleString('en-US', { maximumFractionDigits: d });
const pctExact = (x) => dp(x * 100, 3) + '%';
const factor = (x) => '×' + dp(x, 5);
export const tiny = (x) => Math.abs(x) < 1e-7;
const contribution = (x, unit = pctExact) => (tiny(x) ? '0' : (x > 0 ? '+' : '−') + unit(Math.abs(x)));
export const traceTitles = {
  base: '基础伤害',
  bonus: '伤害加成',
  def: '防御系数',
  res: '抗性系数',
  reaction: '融化倍率',
  mastery: '反应加成',
  rate: '实际暴击率',
  crit: '暴击伤害',
};
function traceContributions(r) {
  const { build: e, enemy: t, actor, bow, weaponStat: key, atHit, substats, weaponParty } = r.trace;
  const weapon = weaponById.get(e.weaponId).name,
    f = e.conditions,
    parts = [];
  const add = (type, label, n) => {
    if (Number.isFinite(n) && !tiny(n)) parts.push({ type, label, n });
  };
  const attr = (type, label, value) =>
    add(type, label, ['atk', 'em', 'hp', 'def'].includes(type) ? value : value / 100);
  add('cr', '角色基础', 0.05);
  add('cd', '角色基础', 0.5);
  add('cd', '甘雨突破', actor.specialized - 0.5);
  if (key) add(key, weapon + ' · 副属性', bow.specialized);
  e.artifacts.forEach((item, idx) => {
    attr(
      item.main.stat,
      traceSlot[idx] + (['cryo', 'physical'].includes(item.main.stat) ? '' : ' · 主词条'),
      item.main.value
    );
    for (const sub of item.subs) attr(sub.stat, traceSlot[idx] + ' · 副词条', sub.value);
  });
  for (const [type, value] of Object.entries(substats || {})) attr(type, '模拟词条', value);
  const { a1, a4, c4 } = ganyuEffects;
  if (chargeSource(r) && f.a1 && e.ascension >= a1.ascension) add('cr', a1.name, a1.amount);
  if (r.element === 'cryo' && atHit.a4 && e.ascension >= a4.ascension) add('bonus', a4.name + ' · 冰伤', a4.amount);
  if (e.constellation >= c4.constellation && f.c4) add('bonus', c4.name + ' ' + f.c4 + ' 层', f.c4 * c4.amount);
  if (r.id === 'set-clam') return parts;
  // Replay the same hit in stages. Keep base attributes and all artifact rolls intact.
  const party = e.equipmentParty || {},
    sets = e.artifacts.map((a) => ({ ...a, set: 'none' }));
  const stage = { ...e, artifacts: sets, equipmentParty: { ...party, resonance: { effects: [] } } };
  // Before passives the sources above account for all character and equipment stats.
  const sum = (type) => parts.filter((p) => p.type === type).reduce((s, p) => s + p.n, 0);
  let prev = {
    trace: {
      stats: Object.fromEntries(['hp', 'hpPct', 'atk', 'er'].map((k) => [k, sum(k)])),
      atkRate: sum('atkPct'),
      uncapped: sum('cr'),
      iceBonus: 0,
      reactExtra: 0,
    },
    em: sum('em'),
    cd: sum('cd'),
    bonus: sum('bonus') + sum(r.element),
  };
  function step(label) {
    const hit = calculate(stage, t, undefined, { trace: true, substats, weaponParty }).rows.find(
      (x) => x.id === r.id
    );
    if (!hit || !prev) {
      prev = hit;
      return;
    }
    for (const k of ['hp', 'hpPct', 'atk', 'er']) add(k, label, hit.trace.stats[k] - prev.trace.stats[k]);
    add('atkPct', label, hit.trace.atkRate - prev.trace.atkRate);
    add('em', label, hit.em - prev.em);
    add('cd', label, hit.cd - prev.cd);
    add('cr', label, hit.trace.uncapped - prev.trace.uncapped);
    add('melt', label, hit.trace.iceBonus - prev.trace.iceBonus);
    add('superconduct', label, hit.trace.reactExtra - prev.trace.reactExtra);
    const inc = hit.bonus - prev.bonus;
    if (e.weaponId === 15502 && label.startsWith(weapon) && !tiny(inc)) {
      const layers = Math.min(5, f.amosStacks + (r.id === 'bloom' ? 3 : 0));
      const fixed = 0.09 + 0.03 * e.refinement;
      add('bonus', weapon + ' · 常驻', fixed);
      parts.push({ type: 'bonus', label: '箭矢飞行 · ' + layers + ' 层', n: inc - fixed });
    } else add('bonus', label, inc);
    prev = hit;
  }
  step(weapon + ' · 被动');
  const resonance = stage.equipmentParty.resonance;
  for (const eff of party.resonance?.effects || []) {
    resonance.effects.push(eff);
    if (eff.name === '粉碎之冰') resonance.cryo = true;
    step(eff.name + ' · 共鸣');
  }
  const counts = {};
  e.artifacts.forEach((item, i) => {
    if (item.set === 'none') return;
    const count = (counts[item.set] = (counts[item.set] || 0) + 1);
    sets[i].set = item.set;
    if (count === 2 || count === 4) {
      const title = setById.get(item.set)?.name;
      step(title + ' ' + count + ' 件套');
    }
  });
  return parts;
}
function traceSide(hit, proc) {
  const r = hit?.raw;
  if (!r || hit.missed || hit.expected == null || inactive(hit))
    return {
      status: hit?.missed ? '未命中' : !hit || hit.vanished ? '无此项' : '未触发',
      groups: {},
      formula: [],
    };
  const { build: e, enemy: t, actor, bow, stats, atkRate, iceBonus } = r.trace;
  const parts = traceContributions(r),
    groups = {},
    formula = [];
  const clam = r.id === 'set-clam',
    single = proc || clam,
    cryo = proc || r.element === 'cryo';
  const side = {
    groups,
    formula,
    parts,
    element: r.element,
    hp: r.scaling === '生命值',
    amos: e.weaponId === 15502 ? Math.min(5, e.conditions.amosStacks + (r.id === 'bloom' ? 3 : 0)) : null,
    expected: hit.expected,
    crit: single ? null : hit.crit,
  };
  const group = (k, value, note = '', calc = '') => {
    const block = (groups[k] = { value, note, calc, lines: {} });
    const line = (name, v) => {
      block.lines[name] = v;
    };
    function list(type, unit = pctExact, tag = '') {
      for (const p of parts) if (p.type === type) line(p.label + tag, contribution(p.n, unit));
    }
    return { line, list, block };
  };
  const fmt = (n) => dp(n, 3),
    mult = (n) => dp(n, 6);
  const emLines = (g) => {
    g.list('em', fmt);
    g.line('元素精通合计', fmt(r.em));
  };
  const weapon = weaponById.get(e.weaponId).name;
  let base;
  if (proc) {
    base = levelMultipliers[e.level] * 1.5;
    const g = group('base', dp(base), '等级系数 × 1.5', fmt(levelMultipliers[e.level]) + ' × 1.5');
    g.line('角色等级', 'Lv.' + e.level);
    g.line('等级系数', fmt(levelMultipliers[e.level]));
    g.line('超导倍率', '×1.5');
    const bonus = (16 * r.em) / (2000 + r.em);
    const m = group(
      'mastery',
      factor(1 + bonus + r.trace.reactExtra),
      '元素精通 ' + dp(r.em),
      '精通加成 = 16 × ' + fmt(r.em) + ' ÷ (2,000 + ' + fmt(r.em) + ')'
    );
    emLines(m);
    m.line('精通加成', contribution(bonus));
    m.list('superconduct');
  } else {
    const hp = r.scaling === '生命值',
      type = hp ? 'hp' : 'atk';
    const rate = hp ? stats.hpPct : atkRate,
      raw = hp ? actor.hp : actor.attack + bow.attack;
    const attr = r.scaling;
    const equation = fmt(r.atk) + ' × ' + pctExact(r.ratio) + (r.flatDamage ? ' + ' + fmt(r.flatDamage) : '');
    base = r.atk * r.ratio + r.flatDamage;
    const g = group('base', dp(base), attr + ' × ' + pctExact(r.ratio), equation);
    if (clam) {
      g.line('海染砗磲 · 记录治疗量', fmt(r.atk));
      g.line('泡沫爆炸倍率', pctExact(r.ratio));
    } else {
      g.line('甘雨 · Lv.' + e.level, dp(hp ? actor.hp : actor.attack));
      if (!hp) g.line(weapon + ' · Lv.' + e.weaponLevel, '+' + dp(bow.attack));
      g.line('基础' + attr, dp(raw));
      g.list(type + 'Pct');
      g.line(attr + '百分比合计', pctExact(rate));
      g.list(type, fmt, ' · 固定');
      g.line('本段' + attr, dp(r.atk));
      const [skill, lvl] =
        r.group === '元素战技'
          ? ['元素战技', e.talents.skill]
          : r.group === '元素爆发'
          ? ['元素爆发', e.talents.burst]
          : ['普通攻击', e.talents.normal];
      g.line(
        r.group === '装备附加伤害' ? weapon + ' · 精炼 ' + e.refinement : skill + ' · Lv.' + lvl,
        pctExact(r.ratio)
      );
      if (r.flatDamage) {
        if (r.trace.flat) g.line('昔时之歌 · 额外伤害', contribution(r.trace.flat, fmt));
        const rest = r.flatDamage - r.trace.flat;
        if (!tiny(rest))
          g.line(r.group === '重击' ? '猎人之径 · 精通转化' : '来歆余响 · 攻击力转化', contribution(rest, fmt));
      }
      g.block.calc =
        fmt(raw) +
        ' × (1 + ' +
        pctExact(rate) +
        ')' +
        (stats[type] ? ' + ' + fmt(stats[type]) : '') +
        ' ≈ ' +
        fmt(r.atk) +
        '\n' +
        equation +
        ' ≈ ' +
        dp(base);
      const b = group(
        'bonus',
        factor(1 + r.bonus),
        pctExact(r.bonus),
        '1 ' + (r.bonus < 0 ? '− ' : '+ ') + pctExact(Math.abs(r.bonus)) + ' = ' + mult(1 + r.bonus)
      );
      b.list(r.element, pctExact, cryo ? ' · 冰伤' : ' · 物伤');
      b.list('bonus');
      if (!Object.keys(b.block.lines).length) b.line('本段增伤', '0%');
      if (r.trace.stats.er && r.group === '元素爆发' && e.artifacts.filter((i) => i.set === 'emblem').length >= 4)
        b.line('绝缘 · 元素充能效率', pctExact(1 + stats.er));
      const def = group(
        'def',
        factor(r.defense),
        'Lv.' + e.level + ' / Lv.' + t.level,
        '(' + e.level + ' + 100) ÷ (' + e.level + ' + ' + t.level + ' + 200)'
      );
      def.line('角色等级', 'Lv.' + e.level);
      def.line('敌人等级', 'Lv.' + t.level);
    }
  }
  const resist = proc ? r.reactionResistance : r.resistance,
    ice = cryo ? '冰抗' : '物抗',
    shred = proc ? r.trace.reactShred : r.trace.cryoShred + r.trace.armorBreak;
  const orig = (cryo ? t.cryoRes : t.physicalRes) / 100,
    actual = orig - shred,
    immune = cryo && t.cryoImmune;
  const rr = group(
    'res',
    factor(resist),
    immune ? '冰伤免疫' : ice + ' ' + pctExact(actual),
    immune
      ? '冰伤免疫，抗性系数为 0'
      : actual < 0
      ? '负抗性折半，1 + ' + pctExact(-actual) + ' ÷ 2'
      : actual < 0.75
      ? '1 − ' + pctExact(actual)
      : '1 ÷ (1 + 4 × ' + pctExact(actual) + ')'
  );
  rr.line('敌人初始' + ice, pctExact(orig));
  if (shred) rr.line(cryo ? '饮露 · 一命' : '超导减物抗', contribution(-shred));
  rr.line('实际' + ice, pctExact(actual));
  const melt = !proc && r.reaction === 'melt';
  if (melt) {
    const b = group(
      'reaction',
      factor(r.reactionMultiplier),
      '元素精通 ' + dp(r.em),
      '精通加成 = 2.78 × ' + fmt(r.em) + ' ÷ (1,400 + ' + fmt(r.em) + ')'
    );
    b.line('冰触发融化', '×1.5');
    emLines(b);
    b.line('精通加成', contribution((2.78 * r.em) / (1400 + r.em)));
    b.list('melt');
    b.block.calc +=
      '\n1.5 × (1 + ' +
      pctExact((2.78 * r.em) / (1400 + r.em)) +
      (iceBonus ? ' + ' + pctExact(iceBonus) : '') +
      ')';
  }
  if (!single) {
    const g = group(
      'rate',
      pctExact(r.cr),
      r.trace.forced ? '必定暴击' : r.trace.uncapped > 1 ? '溢出 ' + pctExact(r.trace.uncapped - 1) : ''
    );
    g.list('cr');
    if (r.trace.forced) g.line(r.id === 'weapon-messenger' ? '要害追击' : '命中要害', '必定暴击');
    else if (r.trace.uncapped > 1) g.line('溢出暴击率', pctExact(r.trace.uncapped - 1));
    const c = group('crit', pctExact(r.cd), factor(1 + r.cd));
    c.list('cd');
  }
  const push = (title, expression, value, words) => formula.push([title, expression, formatDamage(value), words]);
  if (proc)
    push(
      damageMetrics.expected,
      [
        fmt(levelMultipliers[e.level]),
        1.5,
        '(1 + ' +
          pctExact((16 * r.em) / (2000 + r.em)) +
          (r.trace.reactExtra ? ' + ' + pctExact(r.trace.reactExtra) : '') +
          ')',
        mult(resist),
      ].join(' × '),
      hit.expected,
      '等级系数 × 超导倍率 × (1 + 精通加成' + (r.trace.reactExtra ? ' + 超导加成' : '') + ') × 冰抗系数'
    );
  else if (clam)
    push(
      damageMetrics.expected,
      fmt(r.atk) + ' × 90% × ' + mult(resist),
      hit.expected,
      '记录治疗量 × 泡沫爆炸倍率 × 物抗系数'
    );
  else {
    const product = [fmt(base), mult(1 + r.bonus), mult(r.defense), mult(resist)];
    if (melt) product.push(mult(r.reactionMultiplier));
    const expression = product.join(' × ');
    const words = '基础伤害 × (1 + 伤害加成) × 防御系数 × 抗性系数' + (melt ? ' × 融化倍率' : '');
    push(
      damageMetrics.expected,
      expression + ' × (1 + ' + pctExact(r.cr) + ' × ' + pctExact(r.cd) + ')',
      hit.expected,
      words + ' × (1 + 实际暴击率 × 暴伤加成)'
    );
    push(
      damageMetrics.crit,
      expression + ' × (1 + ' + pctExact(r.cd) + ')',
      hit.crit,
      words + ' × (1 + 暴伤加成)'
    );
  }
  return side;
}
function traceReason(data) {
  const { compare, changed, keys, sides } = data;
  if (!compare || sides.some((s) => s.status)) return '';
  if (!changed.length) return '';
  const [a, b] = sides;
  const k = changed[0];
  if (changed.length > 1)
    return '变化来自' + changed.map((x) => (x === 'crit' ? '暴伤加成' : traceTitles[x])).join('、');
  if (k === 'res' || k === 'def') return k === 'def' ? '等级变化影响防御系数' : '实际抗性变化影响抗性系数';
  const types =
    {
      rate: ['cr'],
      crit: ['cd'],
      bonus: ['bonus', b.element],
      base: [b.hp ? 'hp' : 'atk', b.hp ? 'hpPct' : 'atkPct'],
      mastery: ['em', 'superconduct'],
      reaction: ['em', 'melt'],
    }[k] || [];
  const records = new Map();
  for (const [idx, side] of sides.entries())
    for (const p of side.parts) {
      if (!types.includes(p.type)) continue;
      const name = p.label.startsWith('箭矢飞行') ? '箭矢飞行' : p.label;
      const key = name + p.type;
      if (!records.has(key)) records.set(key, { name, type: p.type, v: [0, 0] });
      const item = records.get(key);
      item.v[idx] += p.n;
    }
  const diffs = [...records.values()].filter((p) => !tiny(p.v[1] - p.v[0]));
  if (!diffs.length) return '';
  if (diffs.length > 1)
    return (
      '变化来自' +
      [...new Set(diffs.map((p) => p.name))].slice(0, 2).join('、') +
      (new Set(diffs.map((p) => p.name)).size > 2 ? '等' : '')
    );
  const { name, type, v } = diffs[0],
    change = v[1] - v[0];
  const label = {
    bonus: '增伤',
    cryo: '冰伤',
    physical: '物伤',
    cr: '暴击率',
    cd: '暴伤',
    atk: '攻击力',
    atkPct: '攻击力',
    hp: '生命值',
    hpPct: '生命值',
    em: '元素精通',
    melt: '融化加成',
    superconduct: '超导加成',
  }[type];
  const unit = ['hp', 'atk', 'em'].includes(type) ? (x) => dp(x) : pctExact;
  if (name === '箭矢飞行' && a.amos !== b.amos && a.amos != null && b.amos != null)
    return '箭矢飞行从 ' + a.amos + ' 层变为 ' + b.amos + ' 层，增伤 ' + contribution(change);
  if (name === '模拟词条') return '模拟词条 · ' + label + ' ' + contribution(change, unit);
  if (!v[1] && v[0] > 0) return name + '不再提供 ' + unit(v[0]) + ' ' + label;
  return name + ' · ' + label + ' ' + contribution(change, unit);
}
export function traceAura(row, enemy) {
  const raw = row.raw || row.previous?.raw;
  const t = raw?.trace.enemy || enemy;
  if (row.id === 'bloom' && t.aura === 'electro_charged' && raw?.trace.build.conditions.arrowHits && !t.freezeImmune)
    return t.bloomAuraSpent ? '已冻结' : '已冻结 · 仍有雷附着';
  if (row.id === 'bloom' && t.bloomAuraSpent) return '绽发前无附着';
  if (row.id === 'bloom' && raw?.reactionLabel === '冻结目标') return '已冻结';
  if (row.id === 'bloom' && raw?.trace.build.conditions.arrowHits && t.aura === 'none') return '冰附着';
  return auras[t.aura]?.split(' · ')[0] || '无附着';
}
export function explainTrace(data, sim, rolls) {
  if (!data.compare) return '';
  const [old, cur] = data.sides;
  if (cur.status || old.status) {
    if (cur.status === old.status) return '';
    return cur.status ? '本次' + cur.status + '，不计入伤害' : '本次新增独立伤害';
  }
  const tied = tiny(cur.expected - old.expected) && (data.single || tiny(cur.crit - old.crit));
  const oldHit = data.row.previous?.raw,
    nowHit = data.row.raw;
  if (
    tied &&
    nowHit?.id === 'bloom' &&
    oldHit?.trace.cryoShred &&
    nowHit.trace.cryoShred &&
    oldHit.trace.build.conditions.c1 !== nowHit.trace.build.conditions.c1
  )
    return '箭矢命中后，绽发仍享受一命的 15% 冰抗削减，所以伤害不变';
  if (tied && sim) {
    if (rolls.some((r) => r.n) && rolls.every((r) => !r.n || r.k === 'cr')) {
      if (data.single) return '该伤害无法暴击，调整暴击率不会改变结果';
      if (data.row.raw?.trace.forced) return '已命中要害，本次必定暴击';
      if (data.row.raw?.cr === 1) return '该段实际暴击率已达 100%，额外暴击率没有收益';
    }
    if (!data.changed.length) return '本次调整的词条未改变这项伤害的有效乘区';
  }
  if (tied && !data.changed.length) return '这项伤害使用的各乘区均未变化';
  if (data.changed.length === 1 && data.changed[0] === 'rate' && tiny(cur.crit - old.crit))
    return '实际暴击率从 ' + old.groups.rate.value + ' 变为 ' + cur.groups.rate.value + '，仅影响期望伤害';
  if (data.changed.length === 1 && data.changed[0] === 'res' && data.row.raw?.element === 'cryo')
    return '一命减抗变化，抗性系数从 ' + old.groups.res.value + ' 变为 ' + cur.groups.res.value;
  const change = traceReason(data);
  if (change) return change;
  if (data.changed.length === 1) {
    const key = data.changed[0];
    return traceTitles[key] + '从 ' + old.groups[key].value + ' 变为 ' + cur.groups[key].value;
  }
  return data.changed.length ? '变化来自' + data.changed.map((x) => traceTitles[x]).join('、') : '';
}
export function appliedList(hit, side, independent) {
  if (!hit?.raw || side.status) return [];
  const raw = hit.raw,
    e = raw.trace.build,
    f = e.conditions,
    clam = raw.id === 'set-clam';
  const result = new Map();
  const add = (name, effect) => {
    const entries = result.get(name) || [];
    if (!entries.includes(effect)) entries.push(effect);
    result.set(name, entries);
  };
  const melt = raw.reaction === 'melt' && !independent;
  const attr = side.hp ? 'hp' : 'atk';
  const used = independent
    ? ['em', 'superconduct']
    : clam
    ? []
    : [
        attr,
        attr + 'Pct',
        'bonus',
        raw.element,
        'cd',
        ...(!raw.trace.forced ? ['cr'] : []),
        ...(melt ? ['melt', 'em'] : []),
      ];
  const names = {
    atk: '攻击力',
    atkPct: '攻击力',
    hp: '生命值',
    hpPct: '生命值',
    em: '精通',
    cr: '暴击率',
    cd: '暴伤',
    cryo: '冰伤',
    physical: '物伤',
    bonus: '增伤',
    melt: '融化增伤',
    superconduct: '超导增伤',
  };
  const weapon = weaponById.get(e.weaponId)?.name;
  const amos = weapon === '阿莫斯之弓' && side.parts.some((p) => p.label.startsWith('箭矢飞行'));
  if (raw.trace.forced && !independent) add('命中要害', '必定暴击');
  const shred = independent ? raw.trace.reactShred : raw.trace.cryoShred;
  if (shred) add(f.c1 ? '饮露 · 命中前减抗' : '饮露 · 箭矢命中减抗', '冰抗 ' + contribution(-shred));
  if (!independent && raw.trace.armorBreak) add('超导', '物抗 ' + contribution(-raw.trace.armorBreak));
  if (melt) add('融化', '反应倍率 ' + factor(raw.reactionMultiplier));
  if (independent) add('超导', '单次独立结算');
  if (clam) add('海染砗磲', '记录治疗量 ' + dp(raw.atk));
  if (amos && !independent)
    add(
      weapon + ' · ' + side.amos + ' 层',
      '增伤 ' +
        contribution(
          side.parts
            .filter((p) => p.label === weapon + ' · 常驻' || p.label.startsWith('箭矢飞行'))
            .reduce((s, p) => s + p.n, 0)
        )
    );
  for (const { type, label, n } of side.parts) {
    if (
      !used.includes(type) ||
      tiny(n) ||
      /^(角色基础|甘雨突破|模拟词条)| · (主词条|副词条|副属性)$/.test(label) ||
      traceSlot.includes(label)
    )
      continue;
    if (amos && (label === weapon + ' · 常驻' || label.startsWith('箭矢飞行'))) continue;
    const name = label.replace(' · 冰伤', '').replace(' · 被动', '');
    add(name, names[type] + ' ' + contribution(n, ['hp', 'atk', 'em'].includes(type) ? (x) => dp(x) : pctExact));
  }
  if (!independent && raw.flatDamage) {
    if (raw.trace.flat) add('昔时之歌', '基础伤害 +' + dp(raw.trace.flat));
    const other = raw.flatDamage - raw.trace.flat;
    if (!tiny(other)) add(raw.group === '重击' ? '猎人之径' : '来歆余响', '基础伤害 +' + dp(other));
  }
  return Array.from(result, ([name, terms]) => [name, terms.join('、')]);
}
export function damageDetails(row, compare, sim) {
  const sides = compare ? [traceSide(row.previous, row.independent)] : [];
  sides.push(traceSide(row, row.independent));
  const headers = sides.length === 1 ? ['当前'] : sim ? ['模拟前', '模拟后'] : ['基准', '当前'];
  const keys = ['base', 'bonus', 'mastery', 'def', 'res', 'reaction', 'rate', 'crit'].filter((k) =>
    sides.some((s) => s.groups[k])
  );
  const changed = keys.filter((k) => compare && sides[0].groups[k]?.value !== sides[1].groups[k]?.value);
  return { row, headers, sides, keys, changed, compare, single: noCrit(row) };
}

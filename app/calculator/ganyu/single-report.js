import { supportDelta, supportHits } from '../damage/support/view.ts';
import { ganyuSupport } from '../damage/support/ganyu.ts';
import { ganyu } from '../damage/config/pilots/ganyu.ts';
import { weaponFieldVisible } from '../damage/config/weapons/groups.ts';
import { ascensionRanges } from '../engine.ts';
import { damageGroups, formatDamage } from './damage-report.ts';
import { trialActor, levelKey } from './damage-trial.ts';
import { readStacks, weaponCounts, layerDefs } from './damage-weapon.js';
import { mainRank, pieceLevel } from './precision.js';
import {
  fullBuffDamage,
  equipmentParty,
  sharedBuffControls,
  equipmentBuffControls,
  equipmentKeys,
  buffValues,
  weaponById,
} from './combat.js';
import { passiveBreakdown } from './passive-tables.js';

const keysFor = group => ganyu.controls.filter(c => c.group === group).map(c => c.key);
export const attackKeys = keysFor(undefined);
export const reactionKeys = keysFor('reaction');
export const actorKeys = keysFor('actor');
export const enemyKeys = ['level', 'cryoRes', 'physicalRes'];
export const resetTitles = {
  actor: '还原角色',
  weapon: '还原武器',
  artifact: '还原圣遗物',
  party: '重置队伍',
  enemy: '重置敌人',
  reaction: '重置反应',
};
const sharedKeys = [...attackKeys, ...reactionKeys];
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const different = (keys, a, b) => keys.some((k) => a[k] !== b[k]);
const controlsOf = (blocks) => blocks.flatMap((g) => g.items.map((c) => c.key));
const artifactStats = (p) => [
  p.set,
  mainRank(p),
  pieceLevel(p),
  p.main.stat,
  p.main.value,
  ...p.subs
    .filter((s) => s.value > 0)
    .map((s) => [s.stat, s.value])
    .sort(([a], [b]) => a.localeCompare(b)),
];
export const changedPieces = (a, b) =>
  a.map((piece, i) => piece !== b[i] && !same(artifactStats(piece), artifactStats(b[i])));
export function loadoutChanged(a, b) {
  return !same(a.actor, b.actor) || !same(a.bow, b.bow) || changedPieces(a.relics, b.relics).some(Boolean);
}

export function createConfig(build, setup) {
  return {
    ...structuredClone(setup),
    relics: structuredClone(build.artifacts),
    actor: trialActor(build),
    bow: {
      id: build.weaponId,
      rank: levelKey(build.weaponLevel, build.weaponAscension),
      refinement: build.refinement,
    },
    stacks: readStacks(setup.equipment),
  };
}

// Configs are replaced immutably. A reference never owns the simulation or the battlefield.
function copyKeys(target, source, keys) {
  const out = { ...target };
  for (const key of keys) {
    if (Object.hasOwn(source, key)) out[key] = source[key];
    else delete out[key];
  }
  return out;
}
export function withEnvironment(base, current) {
  const { enemy, partyElements, partyTraits } = current;
  return { ...base, enemy, partyElements, partyTraits, shared: copyKeys(base.shared, current.shared, sharedKeys) };
}
export function updateConfig(config, scope, key, value) {
  if (scope === 'relics') return { ...config, relics: value };
  if (scope === 'stacks') return { ...config, stacks: readStacks({ ...config.stacks, [key]: value }) };
  const field = Array.isArray(config[scope]) ? [...config[scope]] : { ...config[scope] };
  field[key] = value;
  return { ...config, [scope]: field };
}
export function restoreSection(tab, now, reference, initial, current, previous) {
  const equipment = (blocks) => copyKeys(now.equipment, reference.equipment, equipmentKeys(blocks.flatMap(g => g.items)));
  switch (tab) {
    case 'actor':
      return { ...now, actor: reference.actor, shared: copyKeys(now.shared, reference.shared, actorKeys) };
    case 'weapon':
      return {
        ...now,
        bow: reference.bow,
        stacks: reference.stacks,
        equipment: equipment([current.gear, previous.gear]),
      };
    case 'artifact':
      return { ...now, relics: reference.relics, equipment: equipment([...current.suits, ...previous.suits]) };
    case 'party':
      return { ...now, partyElements: initial.partyElements, partyTraits: initial.partyTraits };
    case 'enemy':
      return { ...now, enemy: copyKeys(now.enemy, initial.enemy, enemyKeys) };
    case 'reaction':
      return {
        ...now,
        enemy: { ...now.enemy, aura: initial.enemy.aura },
        shared: copyKeys(now.shared, initial.shared, reactionKeys),
      };
    case 'hit':
      return { ...now, shared: copyKeys(now.shared, initial.shared, attackKeys) };
  }
  return now;
}

export function changes(now, base, initial, current, previous) {
  // Children retain their choices while hidden. Only compare active inputs.
  const visible = key => weaponFieldVisible(key, k => current.ev[k] ?? now.stacks[k] ?? 0);
  const manual = layerDefs[now.bow.id] || [];
  const pieces = changedPieces(now.relics, base.relics);
  const actor = !same(now.actor, base.actor) || different(actorKeys, current.sv, previous.sv);
  const weapon =
    !same(now.bow, base.bow) ||
    manual.some((c) => visible(c.key) && now.stacks[c.key] !== base.stacks[c.key]) ||
    different(controlsOf([current.gear, previous.gear]).filter(visible), current.ev, previous.ev);
  const artifact = pieces.some(Boolean) || different(controlsOf([...current.suits, ...previous.suits]), current.ev, previous.ev);
  const defaultValue = {
    arrowHits: 1,
    weakspot: +!!current.build.conditions.weakspot,
    bloomWeakspot: 0,
    superconduct: +!!initial.enemy.superconductActive,
    bloomPyro: 1,
    bloomElectro: 0,
  };
  const changed = (k) => (now.shared[k] ?? defaultValue[k]) !== (initial.shared[k] ?? defaultValue[k]);
  const hit = attackKeys.some(changed);
  const party = !same(now.partyElements, initial.partyElements) || !same(now.partyTraits, initial.partyTraits);
  const enemy = different(enemyKeys, now.enemy, initial.enemy);
  const reaction = now.enemy.aura !== initial.enemy.aura || reactionKeys.some(changed);
  return {
    actor,
    weapon,
    artifact,
    hit,
    party,
    enemy,
    reaction,
    pieces,
    changed,
    gear: actor || weapon || artifact,
    environment: hit || party || enemy || reaction,
  };
}

function rankParts(rank) {
  const [level, max] = rank.split('/').map(Number);
  return { level, ascension: level > 90 ? 6 : ascensionRanges.findIndex(([_, high]) => high === max) };
}
export function buildFor(initial, config) {
  const { actor, bow, relics } = config;
  const weapon = weaponById.get(bow.id);
  const { normal, skill, burst } = actor;
  const rank = rankParts(bow.rank);
  const ascension = Math.min(rank.ascension, weapon.maxAscension);
  return {
    ...initial,
    ...rankParts(actor.rank),
    constellation: actor.constellation,
    talents: { normal, skill, burst },
    talentMode: 'effective',
    artifacts: relics,
    weaponId: bow.id,
    weaponAscension: ascension,
    weaponLevel: Math.min(rank.level, ascensionRanges[ascension][1]),
    refinement: Math.min(bow.refinement, weapon.maxRefinement),
  };
}
export const panelFields = [
  ['hp', '生命值'],
  ['atk', '攻击力'],
  ['def', '防御力'],
  ['em', '元素精通'],
  ['cr', '暴击率', true],
  ['cd', '暴击伤害', true],
  ['er', '元素充能效率', true],
  ['cryo', '冰元素伤害', true],
];
export function panelRows(before, after, fields = panelFields) {
  if (!before || !after) return [];
  return fields.map(([key, label, percent]) => {
    const fmt = (n) => (percent ? (n * 100).toFixed(1) + '%' : formatDamage(n));
    const units = (n) => (percent ? Math.round(Number((n * 100).toFixed(1)) * 10) : Math.round(n));
    const delta = units(after[key]) - units(before[key]);
    return {
      key,
      label,
      prior: fmt(before[key]),
      value: fmt(after[key]),
      tone: delta > 0 ? 'raised-stat' : delta < 0 ? 'reduced-stat' : '',
      diff:
        (delta > 0 ? '+' : delta < 0 ? '−' : '') +
        (percent ? (Math.abs(delta) / 10).toFixed(1) + '%' : formatDamage(Math.abs(delta))),
    };
  });
}
export function evaluate(config, build, substats, trace = true) {
  const { stacks, enemy, equipment, shared } = config;
  const b = { ...build, sharedBuffs: shared, equipmentBuffs: equipment };
  const counts = weaponCounts(b.weaponId, stacks);
  const p = equipmentParty(config);
  const controls = sharedBuffControls(b, enemy);
  const gear = equipmentBuffControls(b, p, counts);
  const sv = buffValues(controls, shared),
    ev = buffValues(gear, equipment);
  const r = fullBuffDamage(b, enemy, b, p, undefined, { weaponParty: counts, substats, trace });
  const hits = new Map(r.rows.map((row) => [row.id, row]));
  const groups = damageGroups(r, !!sv.arrowHits).map((g) => ({
    ...g,
    rows: g.rows.map((row) => {
      const raw = hits.get(row.id);
      return { ...row, raw, proc: raw.reaction };
    }),
  }));
  return {
    build,
    p,
    sv,
    ev,
    r,
    groups,
    support: r.panel ? ganyuSupport(b, config, { ...sv, ...ev, ...stacks }, r.panel) : [],
    controls: controls.flatMap((g) => g.items),
    suits: gear.filter((g) => !g.weapon).sort((a, b) => b.count - a.count),
    gear: gear.find((g) => g.weapon),
    layers:
      trace && r.panel
        ? passiveBreakdown(weaponById.get(b.weaponId), b.refinement, ev, counts ?? p, r.panel.em, !!sv.arrowHits)
        : [],
  };
}

const gearNames = {
  'weapon-harp': '天空之翼',
  'weapon-hunt': '风之眼',
  'weapon-messenger': '要害追击',
  'weapon-squire': '教诲追击',
  'weapon-line': '沿洄追击',
  'weapon-sun': '阳炎矢',
  'weapon-sequence': '范围追击',
  'set-clam': '泡沫爆炸',
};
export const noCrit = (row) => row?.noCrit || row?.independent || row?.id === 'set-clam';
export const inactive = (row) => row?.id === 'set-clam' && row.raw?.atk === 0;
export const scoreValue = (row, metric = 'expected') =>
  !row || row.missed || row.vanished || inactive(row) ? null : row.support?.value ?? row[noCrit(row) ? 'expected' : metric] ?? null;
export const hitLabel = (row) =>
  row.id === 'arrow' && row.missed ? '霜华矢未中' : /^normal\d+$/.test(row.id) ? '普攻' + row.label : row.label;
export const fullLabel = (row) => (row.formTag ? row.formTag + ' · ' : '') + (row.independent ? row.short : hitLabel(row));
export const chargeSource = (row) => row.id === 'arrow' || row.id === 'bloom';
const modes = {
  main: ['charged', 'skill', 'burst'],
  normal: ['normal', 'aimed', 'charged', 'plunge'],
  skill: ['skill'],
  burst: ['burst'],
};
export function reportHits(current, baseline, view) {
  const take = (result, key) => result.groups.find((g) => g.key === key)?.rows || [];
  const visible = (modes[view] ?? []).flatMap((key) => {
    const previous = take(baseline, key);
    return take(current, key).map((row) => ({ ...row, previous: previous.find((h) => h.id === row.id) }));
  });
  const hits = [...visible];
  if (view === 'main') {
    const now = take(current, 'extra'),
      old = take(baseline, 'extra');
    for (const id of new Set([...now, ...old].map((r) => r.id))) {
      const hit = now.find((r) => r.id === id),
        previous = old.find((r) => r.id === id);
      const label = gearNames[id] || (hit || previous).label.split(' · ')[0];
      hits.push({
        id,
        kind: previous?.kind,
        element: previous?.element,
        ...hit,
        previous,
        separate: true,
        vanished: !hit,
        label,
        unit: '单次',
      });
    }
  }
  // Transformative reactions have their own resistance and do not crit. Only
  // split them when the arrow sequence and other attacks resolve differently.
  const procs = (rows) => rows.filter((r) => r && !r.missed && r.proc.startsWith('superconduct'));
  const currentProcs = procs(visible),
    oldProcs = procs(visible.map((r) => r.previous));
  const split = [currentProcs, oldProcs].some((rows) => new Set(rows.map((r) => r.reaction)).size > 1);
  for (const category of split ? ['蓄力', '其他'] : ['单次']) {
    const match = (r) => !split || chargeSource(r) === (category === '蓄力');
    const now = currentProcs.find(match),
      old = oldProcs.find(match);
    if (!now && !old) continue;
    const unit = !split
      ? category
      : category === '蓄力'
      ? '二段蓄力'
      : view === 'normal'
      ? '一段蓄力'
      : '战技/爆发';
    hits.push({
      id: 'superconduct-' + category,
      label: '超导',
      short: '超导·' + unit,
      unit,
      reactionTitle: unit + '额外伤害',
      reactionTag: now ? '超导' : '',
      raw: now?.raw,
      sourceId: now?.id,
      independent: true,
      kind: '冰伤',
      element: 'cryo',
      expected: now?.reaction,
      previous: old && { raw: old.raw, element: 'cryo', kind: '冰伤', reactionTag: '超导', independent: true, expected: old.reaction },
    });
  }
  return [...hits, ...supportHits(current, baseline, view, 'cryo')];
}
export function signed(value, percent = false) {
  if (!value) return percent ? '0.00%' : '0';
  const n = Math.abs(value);
  if (percent && n < 0.005) return value > 0 ? '<+0.01%' : '>−0.01%';
  return (value > 0 ? '+' : '−') + (percent ? n.toFixed(2) + '%' : formatDamage(n));
}
export function difference(row, metric, absolute) {
  const before = scoreValue(row.previous, metric),
    after = scoreValue(row, metric);
  if ((before == null) !== (after == null)) return after == null ? '移除' : '新增';
  if (before == null) return '—';
  if (Math.abs(after - before) < 1e-7) return '不变';
  if (row.support && (absolute || !before)) return supportDelta(row.support, after - before);
  return absolute || !before
    ? signed(Math.round(after) - Math.round(before))
    : signed(((after - before) * 100) / before, true);
}
export function rollGain(config, build, substats, row, metric, roll) {
  const value = scoreValue(row, metric);
  if (value == null || value <= 0) return '—';
  if (!row.support && (roll.k === 'cr' || roll.k === 'cd')) {
    if (noCrit(row)) return '不适用';
    if (roll.k === 'cr') {
      if (row.raw.trace.forced) return '必定暴击';
      if (row.raw.cr >= 1 - 1e-9) return '已满暴';
      if (metric === 'crit') return '仅影响期望';
    }
  }
  const mods = { ...substats, [roll.k]: (substats?.[roll.k] || 0) + roll.avg };
  const trial = evaluate(config, build, mods, false);
  const next = trial.groups.flatMap((g) => g.rows)
    .find((x) => x.id === (row.sourceId ?? row.id));
  const after = row.support ? trial.support.find(r => r.id === row.id)?.value
    : row.independent ? next?.reaction : scoreValue(next, metric);
  if (after == null) return '—';
  const delta = ((after - value) * 100) / value;
  return Math.abs(delta) < 1e-8 ? '无收益' : { delta, after };
}

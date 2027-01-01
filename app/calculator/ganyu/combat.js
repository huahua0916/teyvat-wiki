import { ganyu } from '../damage/config/pilots/ganyu.ts';
import { moonOptions, moonSetTrials } from '../damage/config/artifacts/ganyu.ts';
import { gildedCounts, gildedFields } from '../damage/config/artifacts/gilded.ts';
import { artifactGroups } from '../damage/config/artifacts/groups.ts';
import { attachGanyuArtifactBenefits } from '../damage/config/artifacts/benefits.ts';
import { unlocked } from '../damage/config/pilots/shared.ts';
import { elementSlots, equipmentParty, bowPartyEffects } from '../equipment-party.ts';
import { weapons, sets, setCounts, calculate, defaultEnemy, meltHitOptions } from '../engine.ts';
import { isMeltAura, isSuperconductAura } from '../reactions.ts';
import { weaponRules, setRules, canSelfHeal, gearValue } from '../gear.ts';
import { daybreakLevels } from './passive-tables.js';
import { conditionHints } from './condition-hints.js';
import { readStacks, weaponPartyControls, weaponPartyFor } from './damage-weapon.js';
export const weaponById = new Map(weapons.map(w => [w.id, w]));
export const setById = new Map(sets.map(v => [v.id, v]));
export const auras = {
  none: '无附着',
  pyro: '火附着 · 融化',
  hydro: '水附着 · 冻结',
  electro: '雷附着 · 超导',
  cryo: '冰附着',
  frozen: '已冻结',
  burning: '燃烧中 · 融化',
  electro_charged: '感电中 · 超导与冻结',
  quicken_electro: '激化＋雷附着 · 超导',
};
export const enemyLevels = [{
  "label": "90 级",
  "level": 90
}, {
  "label": "世界 9 上限 · 103 级",
  "level": 103
}, {
  "label": "105 级",
  "level": 105
}, {
  "label": "110 级",
  "level": 110
}];
export const enemyResistanceFields = [{
  key: 'cryoRes',
  label: '冰元素抗性',
  options: [0, 10, 30, 50, 60, 70]
}, {
  key: 'physicalRes',
  label: '物理抗性',
  options: [-20, 0, 10, 30, 40, 50, 70]
}];
export function restoreEnemy(previous) {
  const base = defaultEnemy();
  const level = enemyLevels.find(p => p.level === previous?.level)?.level ?? enemyLevels[0].level;
  const enemy = {
    ...base,
    level,
    aura: Object.hasOwn(auras, previous?.aura) ? previous.aura : base.aura,
    superconductActive: previous?.superconductActive === true
  };
  // Each damage row is one eligible hit, including one icicle that applies Cryo.
  const reactionHits = meltHitOptions.map(hit => hit.id);
  enemy.meltHits = reactionHits;
  enemy.reactionHits = reactionHits;
  for (const {
    key,
    options
  } of enemyResistanceFields) {
    if (options.includes(previous?.[key])) enemy[key] = previous[key];
  }
  return enemy;
}
export { partyElementTypes } from '../equipment-party.ts';
function gearPartyInfo(b, id, p, procs) {
  const f = 1 + (b.refinement - 1) * .25,
    percent = n => Number((n * 100).toFixed(2)) + '%';
  const moon = moonSetTrials[id];
  if (moon) {
    const value = moon.bonus(procs);
    return moonOptions[moon.level(procs)] + ' · ' + (moon.stat === 'cr' ? '暴击率 +' + percent(value) : '精通 +' + value);
  }
  const team = bowPartyEffects(Number(id), b.refinement, p);
  switch (String(id)) {
    case '15512':
      return '手法 ' + team.hand + ' 层 · 攻击力 +' + percent(team.atkPct) + (team.stage ? '，演技 ' + team.stage + ' 层 · 移速 +' + percent(team.speed) : '');
    case '15515':
      {
        const levels = daybreakLevels(procs, procs);
        return '本次普攻 +' + percent(levels.dayNormal * .1 * f) + '，战技 +' + percent(levels.daySkill * .1 * f) + '，爆发 +' + percent(levels.dayBurst * .1 * f);
      }
    case '15435':
      return '同元素 ' + p.same + ' 人 · 精通 +' + team.em + '，异元素 ' + p.other + ' 人 · 攻击力 +' + percent(team.atkPct);
    case '15514':
      return '异元素 ' + p.other + ' 人 · 重击 +' + percent(team.charged) + '，爆发 +' + percent(team.burst);
    case '15431':
      return '纳塔或异元素 ' + p.chain + ' 人 · 攻击力 +' + percent(team.atkPct) + (team.em ? '，精通 +' + team.em : '');
    case '15416':
      return '队伍能量上限 ' + (60 + p.energy) + ' · 爆发伤害 +' + percent(Math.min(.4, (60 + p.energy) * .0012) * f);
    case '15433':
      return ['无月兆', '月兆·初辉', '月兆·满辉'][p.moon] + ' · 精通 +' + (procs.snare ? 60 * f * (p.moon === 2 ? 2 : 1) : 0);
    case '10003':
      return '自身元素抗性只影响承伤，不提升对敌伤害';
    case '15410':
      return '伤害加成 +' + percent(.02 * f * procs.ptAlley);
    case '15434':
      return '攻击力 +' + percent(.28 * f * procs.ptRainbow);
    default:
      return '';
  }
}
function teamTriggerControls(id, picks) {
  const moon = moonSetTrials[id];
  if (moon) {
    const level = buff(moon.key, '月兆等级', moon.level(), {
      max: moonOptions.length - 1, choices: moonOptions, comparisonLabel: setById.get(id).name + ' · 月兆等级'
    });
    return [level, buff(moon.trigger, moon.label)];
  }
  switch (String(id)) {
    case '15515':
      return [buff('ptHex', '魔导·秘仪已生效', 0), buff('ptDayHit', '上一次命中的攻击', 0, {
        max: 3,
        choices: ['无', '普通攻击', '元素战技', '元素爆发']
      })];
    case '15410':
      return [buff('ptAlley', '后台累积的增伤层数', 0, {
        max: 10
      })];
    case '15434':
      return [buff('ptRainbow', '后台命中的攻击增益', 0)];
    case '15026': {
      const { same, other } = gildedFields(picks?.ptGilded === 0 ? 0 : 1, picks?.ptGildedSame, picks?.ptGildedOther);
      const field = (key, label, base, options) => buff(key, label, base, {
        comparisonLabel: setById.get(id).name + ' · ' + label, ...options,
      });
      return [
        field('ptGilded', '8 秒内已触发元素反应', 1),
        field('ptGildedSame', '同元素队友', 0, same),
        field('ptGildedOther', '异元素队友', 0, other),
      ];
    }
    case '15032':
      return [buff('ptTroupe', '后台或登场后 2 秒内', 0)];
    case '15021':
      return [buff('ptHusk', '问答层数', 0, {
        max: 4
      })];
    default:
      return [];
  }
}
const externalBuffs = new Set(['bolide', 'petra', 'heartBond', 'whimsy', 'playstation']);
const healingBuffs = new Set(['stillness', 'rangeGauge', 'heartHeal', 'clamHeal', 'songHeal']);
function buff(key, label, base = 1, extra = {}) {
  return {
    key,
    label,
    base,
    max: 1,
    hint: extra.locked ? '需要配装提供自身治疗' : conditionHints[key],
    ...extra
  };
}
function sharedBuffControls(build, enemy) {
  const actor = [], hit = [];
  for (const spec of ganyu.controls) {
    if (!unlocked(build, spec)) continue;
    if (spec.when) {
      const applies = spec.when === 'electro' ? isSuperconductAura(enemy.aura)
        : spec.when === 'pyro' ? isMeltAura(enemy.aura) : enemy.aura === spec.when;
      if (build.sharedBuffs?.arrowHits === 0 || !applies) continue;
    }
    const initial = spec.key === 'superconduct' ? Number(!!enemy.superconductActive)
      : spec.key === 'weakspot' ? Number(!!build.conditions.weakspot) : spec.value;
    const items = spec.group === 'actor' ? actor : hit;
    items.push(buff(spec.key, spec.label, initial, { max: spec.max }));
  }
  return [
    { category: 'actor', title: '角色天赋与命座', items: actor },
    { category: 'hit', title: '命中条件', items: hit },
  ];
}
// Old loadouts stored some bow conditions separately from the calculator.
// Only migrate unambiguous values. A newer choice in the calculator wins.
const legacyBowKeys = {
  15304: { close: 'slingshot' },
  15404: { layers: 'royal' }, 15406: { crescent: 'crescent' },
  15407: { layers: 'compound' }, 15408: { layers: 'blackcliff' },
  15410: { layers: 'ptAlley' }, 15411: { twilight: 'twilight' },
  15412: { normal: 'waltzSkill', skillHit: 'waltzNormal' }, 15413: { skill: 'windblume' },
  15414: { energy: 'fullEnergy' }, 15415: { platform: 'playstation', layers: 'predator' },
  15417: { squire: 'squire' }, 15419: { layers: 'ibis' },
  15424: { sun: 'sun' }, 15425: { heal: 'stillness' }, 15426: { layers: 'cloudforged' },
  15427: { layers: 'rangeGauge' }, 15430: { layers: 'feathers' },
  15433: { reaction: 'snare' }, 15434: { rainbow: 'ptRainbow' }, 15436: { skill: 'covenant' },
  15502: { layers: 'amos' }, 15503: { elegy: 'elegy' }, 15507: { layers: 'polar' },
  15508: { aqua: 'aqua' }, 15509: { layers: 'pulse' }, 15511: { hunt: 'hunter' },
  15513: { grace: 'heartGrace' }, 15515: { normal: 'dayNormal', skill: 'daySkill', burst: 'dayBurst' },
  15517: { cast: 'silverDawn' },
};
export function migrateBowConditions(build) {
  if (!build?.weaponConditions) return;
  const old = build.weaponConditions;
  for (const [previous, key] of Object.entries(legacyBowKeys[build.weaponId] ?? {})) {
    const value = old[previous];
    if (!Number.isInteger(value)) continue;
    const buffs = build.equipmentBuffs ??= {};
    buffs[key] ??= (key === 'hunter' || key === 'slingshot') && value === 1 ? 2 : value;
  }
  delete build.weaponConditions;
}

const setThresholds = [[1, 'one'], [2, 'two'], [4, 'four']];
export function activeArtifactSets(build) {
  return Object.entries(setCounts(build)).flatMap(([id, count]) => {
    const set = setById.get(id);
    if (!set || id === 'none') return [];
    const effects = setThresholds.filter(([n, key]) => count >= n && set[key])
      .map(([pieces, key]) => ({ pieces, description: set[key] }));
    return effects.length ? [{ set, count, effects }] : [];
  });
}
// Reset the stored children too, even if both builds currently hide them.
export function equipmentKeys(items) {
  const keys = new Set(items.map(item => item.key));
  if (keys.has('huntActive')) keys.add('hunter');
  for (const [key, { parent }] of Object.entries(artifactGroups)) {
    if (keys.has(parent)) keys.add(key);
  }
  return keys;
}
function equipmentBuffControls(build, party, weaponParty = weaponPartyFor(build)) {
  const blocks = [],
    weapon = weaponById.get(build.weaponId);
  const hasHeal = canSelfHeal(build);
  function conditional(control) {
    const name = control.label.split(' · ').at(-1);
    const natural = externalBuffs.has(control.key) || healingBuffs.has(control.key) && !hasHeal ? gearValue(build, control.key) : control.max;
    const locked = !hasHeal && ['clamHeal', 'songWave', 'songHeal', 'heartHeal'].includes(control.key);
    return buff(control.key, name, locked ? 0 : natural, {
      max: control.max,
      choices: control.options,
      locked
    });
  }
  // Preserve the original three-state damage rule for archived trials. The
  // switch controls availability, while the trigger timing changes the arrow.
  const weaponItems = (weaponRules[build.weaponId]?.controls || []).flatMap(control => {
    if (control.key !== 'hunter') return [conditional(control)];
    const saved = build.equipmentBuffs?.hunter;
    return [
      buff('huntActive', '无休止的狩猎生效', Number(saved !== 0)),
      buff('huntArrow', '由本次箭矢触发', Number(saved === 1)),
    ];
  });
  if (build.weaponId === 15502) weaponItems.push(buff('amos', '箭矢飞行层数', 5, { max: 5 }));
  if (build.weaponId === 15508) weaponItems.push(buff('aqua', '附近存在敌人'));
  if (build.weaponId === 15513 && hasHeal) weaponItems.push(buff('heartGrace', '失去满层疗护未满 4 秒', 0));
  if (build.weaponId === 15515) for (const c of weaponItems) c.label = '命中前' + c.label;
  weaponItems.push(...teamTriggerControls(build.weaponId));
  const weaponNote = gearPartyInfo(build, build.weaponId, weaponParty, buffValues([{
    items: weaponItems
  }], build.equipmentBuffs));
  blocks.push({
    title: weapon.name,
    items: weaponItems,
    note: weaponNote,
    weapon: true
  });
  for (const group of activeArtifactSets(build)) {
    const { set, count: n } = group;
    const { id } = set;
    let items = [];
    let note = '';
    if (n >= 4 && set.four) {
      items.push(...(setRules[id]?.controls || []).map(conditional));
      if (id === 'shimenawa') items.push(buff('shimenawa', '战技已消耗元素能量'));
      if (id === 'noblesse') items.push(buff('noblesse', '爆发后的攻击力增益'));
      items.push(...teamTriggerControls(id, build.equipmentBuffs));
      const values = buffValues([{ items }], build.equipmentBuffs);
      items = items.filter(({ key }) => {
        const parent = artifactGroups[key]?.parent;
        return !parent || values[parent];
      });
      attachGanyuArtifactBenefits(id, items, values);
      note = gearPartyInfo(build, id, party, values);
    }
    blocks.push({
      title: set.name,
      items,
      note,
      ...group
    });
  }
  return blocks;
}
// Keep manual controls out of conditions.gear, which only accepts engine keys.
// The single-build weapon sheet renders these directly alongside its modifiers.
export function comparisonBuffControls(build, party) {
  const blocks = equipmentBuffControls(build, party);
  blocks.find(g => g.weapon).items.push(...weaponPartyControls(build));
  return blocks;
}
function buffValues(blocks, picks) {
  /** @type {Record<string, number>} */
  const values = {};
  let stacks;
  for (const {
    items
  } of blocks) for (const control of items) {
    const value = control.manual ? (stacks ??= readStacks(picks))[control.key] : picks?.[control.key];
    values[control.key] = control.locked ? 0 : Number.isFinite(value) && value >= 0 && value <= control.max && (control.max > 100 || Number.isInteger(value)) ? value : Number(control.base);
  }
  // Invalid or old selections must agree with the displayed limits and the engine.
  if ('ptGilded' in values) {
    const { same, other } = gildedCounts(picks?.ptGildedSame, picks?.ptGildedOther);
    values.ptGildedSame = same;
    values.ptGildedOther = other;
  }
  if ('huntActive' in values) values.hunter = values.huntActive ? (values.huntArrow ? 1 : 2) : 0;
  return values;
}
function fullBuffDamage(build, enemy, character, party, equipmentCrit, trial = {}) {
  const actor = buffValues(sharedBuffControls(character, enemy), character.sharedBuffs);
  const weaponParty = trial.weaponParty ?? weaponPartyFor(build);
  const {
    amos = 5,
    aqua,
    shimenawa,
    noblesse,
    heartGrace,
    huntActive,
    huntArrow,
    ...conditionalGear
  } = buffValues(equipmentBuffControls(build, party, weaponParty), build.equipmentBuffs);
  const partyProcs = {
      snareActive: conditionalGear.snare || 0
    },
    gear = {};
  for (const [key, value] of Object.entries(conditionalGear)) {
    if (key.startsWith('pt')) partyProcs[key] = value;else gear[key] = value;
  }
  if (build.weaponId === 15515) Object.assign(gear, daybreakLevels(gear, partyProcs));
  const field = !!actor.a4;
  const conditions = {
    ...build.conditions,
    gear,
    a1: !!actor.a1,
    c1: !!actor.c1,
    c4: actor.c4 || 0,
    weakspot: !!actor.weakspot,
    bloomWeakspot: !!actor.bloomWeakspot,
    arrowHits: !!actor.arrowHits,
    amosStacks: amos,
    aqua: !!aqua,
    shimenawa: !!shimenawa,
    current: {
      a4: field,
      noblesse: !!noblesse
    },
    skill: {
      a4: field,
      noblesse: !!noblesse
    },
    burst: {
      a4: field,
      noblesse: false
    }
  };
  const targetState = {
    ...enemy,
    superconductActive: !!actor.superconduct,
    bloomAuraSpent: !!actor.arrowHits && (isSuperconductAura(enemy.aura) && !actor.bloomElectro ||
      isMeltAura(enemy.aura) && !actor.bloomPyro)
  };
  const base = {
    ...build,
    equipmentParty: party,
    partyProcs,
    heartGrace: !!heartGrace
  };
  const simulate = state => calculate({
    ...base,
    conditions: {
      ...conditions,
      gear: state
    }
  }, targetState, equipmentCrit, { ...trial, weaponParty });
  if (!gear.finaleZero) return simulate(gear);
  // Finale's Normal and Burst bonuses are mutually exclusive. Evaluate each hit once in a valid state.
  const normal = simulate({
    ...gear,
    fullEnergy: 0,
    finaleBurst: 0
  });
  const burst = simulate({
    ...gear,
    fullEnergy: 0,
    finaleNormal: 0
  });
  const full = gear.fullEnergy ? simulate({
    ...gear,
    finaleZero: 0
  }) : null;
  const burstRows = new Map(burst.rows.map(row => [row.id, row]));
  const fullRows = new Map((full?.rows || []).map(row => [row.id, row]));
  return {
    ...normal,
    // Finale only boosts normal attacks or the burst. With Hamayumi at
    // full energy both charged hits use the full-energy simulation.
    rows: normal.rows.map(row => {
      const empty = row.group === '元素爆发' ? burstRows.get(row.id) ?? row : row;
      const charged = fullRows.get(row.id);
      return charged && charged.expected > empty.expected ? charged : empty;
    })
  };
}
export { elementSlots, equipmentParty, fullBuffDamage, buffValues, sharedBuffControls, equipmentBuffControls };

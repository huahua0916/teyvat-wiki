import { elementSlots, equipmentParty, bowPartyEffects } from '../equipment-party.ts';
import { weapons, sets, setCounts, calculate, defaultEnemy, meltHitOptions } from '../engine.ts';
import { weaponRules, setRules, canSelfHeal, gearValue } from '../gear.ts';
import { daybreakLevels } from './passive-tables.js';
export const weaponById = new Map(weapons.map(w => [w.id, w]));
export const setById = new Map(sets.map(v => [v.id, v]));
export const auras = {
  none: '无附着',
  pyro: '火附着 · 融化',
  hydro: '水附着 · 冻结',
  electro: '雷附着 · 超导',
  cryo: '冰附着',
  frozen: '已冻结'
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
    case '15026':
      return '攻击力 +' + percent(procs.ptGilded ? .14 * p.same : 0) + '，精通 +' + (procs.ptGilded ? 50 * p.other : 0);
    case '15041':
      return ['无月兆', '月兆·初辉', '月兆·满辉'][p.moon] + ' · 暴击率 +' + percent(procs.ptMoonCrit ? .15 * p.moon : 0);
    case '15042':
      return ['无月兆', '月兆·初辉', '月兆·满辉'][p.moon] + ' · 精通 +' + (procs.ptMoonEM ? 60 * p.moon : 0);
    case '10003':
      return '自身' + p.elements.join('、') + '元素抗性 +30%';
    case '15410':
      return '伤害加成 +' + percent(.02 * f * procs.ptAlley);
    case '15434':
      return '攻击力 +' + percent(.28 * f * procs.ptRainbow);
    case '15032':
      return '后台额外战技伤害 +' + percent(.25 * procs.ptTroupe);
    case '15021':
      return '防御力与岩元素伤害各 +' + percent(.06 * procs.ptHusk);
    default:
      return '';
  }
}
function teamTriggerControls(id, p) {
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
    case '15026':
      return p.count ? [buff('ptGilded', '此前已触发元素反应')] : [];
    case '15032':
      return [buff('ptTroupe', '后台或登场后 2 秒内', 0)];
    case '15021':
      return [buff('ptHusk', '问答层数', 0, {
        max: 4
      })];
    case '15041':
      return p.moon ? [buff('ptMoonCrit', '队伍已触发月曜反应', 0)] : [];
    case '15042':
      return p.moon ? [buff('ptMoonEM', '此前已造成元素伤害')] : [];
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
    ...extra
  };
}
function sharedBuffControls(build, enemy) {
  const items = [];
  if (build.ascension >= 1) items.push(buff('a1', '唯此一心', 1, {
    hint: '霜华矢与绽发暴击率 +20%'
  }));
  if (build.ascension >= 4) items.push(buff('a4', '天地交泰', 1, {
    hint: '处于爆发领域时，冰伤 +20%'
  }));
  if (build.constellation >= 1) items.push(buff('c1', '饮露 · 一命', 1, {
    hint: '命中前已有 15% 冰抗削减；箭矢命中也会为后续绽发减抗'
  }));
  if (build.constellation >= 4) items.push(buff('c4', '西狩 · 四命', 5, {
    max: 5,
    hint: '每层使敌人受到的伤害提高 5%'
  }));
  return [{
    category: 'actor',
    title: '角色天赋与命座',
    items
  }, {
    category: 'hit',
    title: '命中条件',
    items: [buff('superconduct', '超导减物抗', Number(!!enemy.superconductActive), {
      hint: '此前已触发，敌人物抗 −40%'
    }), buff('weakspot', '瞄准箭命中要害', Number(!!build.conditions.weakspot)), buff('bloomWeakspot', '霜华绽发命中要害', 0), buff('arrowHits', '霜华矢直接命中', 1, {
      hint: '用于判断绽发前的命中效果'
    }), ...(build.sharedBuffs?.arrowHits !== 0 && enemy.aura === 'electro' ? [buff('bloomElectro', '绽发前仍有雷附着', 0)] : []), ...(build.sharedBuffs?.arrowHits !== 0 && enemy.aura === 'pyro' ? [buff('bloomPyro', '绽发前仍有火附着', 1)] : [])]
  }];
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
function equipmentBuffControls(build, party) {
  const blocks = [],
    weapon = weaponById.get(build.weaponId);
  const hasHeal = canSelfHeal(build);
  function conditional(control) {
    const name = control.label.split(' · ').at(-1);
    const natural = externalBuffs.has(control.key) || healingBuffs.has(control.key) && !hasHeal ? gearValue(build, control.key) : control.max;
    const locked = !hasHeal && ['clamHeal', 'songHeal', 'heartHeal'].includes(control.key);
    return buff(control.key, name, locked ? 0 : natural, {
      max: control.max,
      choices: control.options,
      locked,
      hint: locked ? '需要配装提供自身治疗' : ''
    });
  }
  const weaponItems = (weaponRules[build.weaponId]?.controls || []).map(conditional);
  if (build.weaponId === 15502) weaponItems.push(buff('amos', '箭矢飞行层数', 5, {
    max: 5,
    hint: '绽发额外计 3 层，最高 5 层'
  }));
  if (build.weaponId === 15508) weaponItems.push(buff('aqua', '附近存在敌人'));
  if (build.weaponId === 15513 && hasHeal) weaponItems.push(buff('heartGrace', '失去满层疗护未满 4 秒', 0));
  if (build.weaponId === 15515) for (const c of weaponItems) c.label = '命中前' + c.label;
  weaponItems.push(...teamTriggerControls(build.weaponId, party));
  const weaponNote = gearPartyInfo(build, build.weaponId, party, buffValues([{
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
    const items = [];
    let note = '';
    if (n >= 4 && set.four) {
      items.push(...(setRules[id]?.controls || []).map(conditional));
      if (id === 'shimenawa') items.push(buff('shimenawa', '战技已消耗元素能量'));
      if (id === 'noblesse') items.push(buff('noblesse', '爆发后的攻击力增益'));
      items.push(...teamTriggerControls(id, party));
      note = gearPartyInfo(build, id, party, buffValues([{
        items
      }], build.equipmentBuffs));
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
function buffValues(blocks, picks) {
  const values = {};
  for (const {
    items
  } of blocks) for (const control of items) {
    const value = picks?.[control.key];
    values[control.key] = control.locked ? 0 : Number.isFinite(value) && value >= 0 && value <= control.max && (control.max > 100 || Number.isInteger(value)) ? value : Number(control.base);
  }
  return values;
}
function fullBuffDamage(build, enemy, character, party, equipmentCrit, trial = {}) {
  const actor = buffValues(sharedBuffControls(character, enemy), character.sharedBuffs);
  const {
    amos = 5,
    aqua,
    shimenawa,
    noblesse,
    heartGrace,
    ...conditionalGear
  } = buffValues(equipmentBuffControls(build, party), build.equipmentBuffs);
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
    bloomAuraSpent: !!actor.arrowHits && (enemy.aura === 'electro' && !actor.bloomElectro || enemy.aura === 'pyro' && !actor.bloomPyro)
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
  }, targetState, equipmentCrit, trial);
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
    totals: normal.totals.map(total => {
      if (total.id !== 'charged' || !full) return total;
      return full.totals.find(row => row.id === 'charged') ?? total;
    }),
    rows: normal.rows.map(row => {
      const empty = row.group === '元素爆发' ? burstRows.get(row.id) ?? row : row;
      const charged = fullRows.get(row.id);
      return charged && charged.expected > empty.expected ? charged : empty;
    })
  };
}
export { elementSlots, equipmentParty, fullBuffDamage, buffValues, sharedBuffControls, equipmentBuffControls };

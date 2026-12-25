import type { Build, Stat } from './engine.ts';
import { statLabels } from '../domain/artifact-stats.ts';
import { bowPartyEffects, elementSlots, equipmentParty, loadoutMoonSign, travelerElements, type PartyInput } from './equipment-party.ts';
import stats from './loadout-stats.json' with { type: 'json' };

const weapons: Record<string, {
  passiveName: string;
  ranks: { values: number[]; description: string }[];
}> = stats.equipment;
const characters: Record<string, { region: string; energy: number }> = stats.characters;
const travelerEnergy: Record<string, number> = stats.travelerEnergy;
export const elementKeys: Record<string, Stat> = {
  火: 'pyro', 水: 'hydro', 雷: 'electro', 冰: 'cryo', 风: 'anemo', 岩: 'geo', 草: 'dendro',
};
export interface PassiveControl {
  key: string;
  label: string;
  max: number;
  value: number;
  choices?: string[];
  unit?: string;
}
type Sheet = Record<Stat, number>;
type Actor = { id: string; element: string };

// Older 蝶变 sets stored one selection. Preserve that choice without assuming
// that the buffs from earlier casts were still active when the set was saved.
export function weaponConditionsFor(build: Build): Record<string, number> {
  const conditions = build.weaponConditions ?? {};
  if (build.weaponId !== 11522 || conditions.wind === undefined) return conditions;
  const { wind, ...current } = conditions;
  if (wind === 1) current.loyalty = 1;
  if (wind === 2) current.defiance = 1;
  if (wind === 3) current.harvest = 1;
  return current;
}

// Weapon values use percentage points. Loadout triggers are opt-in and
// independent of both legacy conditions and the damage calculator's buffs.
export function weaponPassive(actor: Actor, build: Build, input: PartyInput, base: Sheet, panel: Sheet, mode: 'static' | 'combat' = 'static') {
  const isLoadout = mode === 'static';
  const triggered = !isLoadout || build.weaponTriggers?.enabled === true;
  const { weaponId: id, refinement } = build;
  const weapon = weapons[id];
  const rank = weapon?.ranks[refinement - 1];
  const wearer = characters[actor.id]!;
  const traveler = actor.id === '10000005' || actor.id === '10000007';
  const energy = traveler ? travelerEnergy[actor.element]! : wearer.energy;
  const element = elementKeys[actor.element]!;
  const controls: PassiveControl[] = [];
  const triggers: PassiveControl[] = [];
  const bonuses: Partial<Sheet> = {};
  const other: Record<string, number> = {};
  const special: Record<string, number> = {};
  const needs = { elements: false, natlan: false, liyue: false, moon: false, energy: false };
  const notes: string[] = [];
  const result = {
    name: weapon?.passiveName ?? '', description: rank?.description ?? '', controls, triggers, needs, bonuses, other, special, notes, convertedAtk: 0,
  };
  if (!rank) return result;
  // a–e follow the weapon's refinement table in description order, including each tier.
  const [a = 0, b = 0, c = 0, d = 0, e = 0] = rank.values;
  const tier = (layers: number, offset = 0) => layers ? rank.values[offset + layers - 1]! : 0;
  const conditions = weaponConditionsFor(build);
  function field(key: string, label: string, max = 1, choices?: string[], unit?: string) {
    const account = key === 'support' || (key === 'platform' && (id !== 15415 || actor.id === '10000062'));
    const optional = isLoadout && !account;
    const raw = (optional ? build.weaponTriggers?.values?.[key] : conditions[key]) ?? 0;
    const value = Number.isInteger(raw) && raw >= 0 && raw <= max ? raw : 0;
    (optional ? triggers : controls).push({ key, label, max, value, choices, unit });
    return optional && !triggered ? 0 : value;
  }
  const toggle = (key: string, label: string) => field(key, label);
  const select = (key: string, label: string, choices: string[]) => field(key, label, choices.length - 1, choices);
  const layers = (label: string, max: number, key = 'layers') => field(key, label, max, undefined, '层');
  function add(stat: Stat, amount: number) {
    if (amount === 0) return;
    const factor = statLabels[stat].includes('%') ? .01 : 1;
    bonuses[stat] = (bonuses[stat] ?? 0) + amount * factor;
  }
  function convertAtk(amount: number) {
    result.convertedAtk += amount;
    add('atk', amount);
  }
  function all(amount: number) {
    for (const stat of Object.values(elementKeys)) add(stat, amount);
  }
  function extra(label: string, percent: number) {
    if (isLoadout && !['移动速度', '护盾强效', '攻击速度', '普攻速度', '受到的伤害'].includes(label)) {
      if (triggered && percent) special[label] = (special[label] ?? 0) + percent;
      return;
    }
    if (percent !== 0) other[label] = (other[label] ?? 0) + percent;
  }
  function persistent(label: string, percent: number) {
    const target = isLoadout ? special : other;
    if (percent) target[label] = (target[label] ?? 0) + percent;
  }
  // Conversions read the complete source attribute, including this passive's own
  // HP/DEF/ER buffs. Never multiply converted flat ATK by ATK% a second time.
  const stat = (key: Stat) => panel[key] + (bonuses[key] ?? 0);
  const hp = () => stat('hp') + base.hp * stat('hpPct');
  const def = () => stat('def') + base.def * stat('defPct');
  const atk = () => stat('atk') + base.atk * stat('atkPct');
  const skill = () => toggle('skill', '已施放元素战技');
  const hit = () => toggle('skillHit', '元素战技已命中');
  const burst = () => toggle('burst', '已施放元素爆发');
  const cast = () => toggle('cast', '已施放战技或爆发');
  const reaction = () => toggle('reaction', '已触发元素反应');
  const star = () => toggle('star', '已触发星烁反应');
  const shield = () => toggle('shield', '处于护盾庇护下');
  const backstage = () => toggle('backstage', '装备者处于后台');
  const hex = () => toggle('hex', '魔导·秘仪已生效');
  const affected = (elements: string) => toggle('aura', '敌人受' + elements + '元素影响');
  const party = equipmentParty(input, actor.element);
  const useTeam = !isLoadout || input.teamEnabled !== false;
  function countElement(type: string) {
    if (!useTeam) return 0;
    return Number(actor.element === type) + elementSlots(input.partyElements).filter(el => el === type).length;
  }

  switch (id) {
    // These passives only heal, generate energy, reset cooldowns, affect a
    // different wearer, or deal a separate hit. Show the actual rank text.
    case 11303: case 11305: case 11401: case 11402: case 11403: case 11414: case 11428:
    case 12303: case 12305: case 12401: case 12403: case 12406: case 12411:
    case 13302: case 13407: case 13409: case 13425: case 13426:
    case 14302: case 14303: case 14401: case 14403: case 14406: case 14409: case 14412: case 14427:
    case 15303: case 15305: case 15401: case 15403: case 15409: case 15418: case 15432:
      break;
    case 11404: case 12404: case 13408: case 14404: case 15404:
      add('cr', a * layers('专注层数', 5)); break;
    case 11408: case 12408: case 13404: case 14408: case 15408:
      add('atkPct', a * layers('击败敌人层数', 3)); break;
    case 11406: case 12407: {
      const n = layers('普攻或重击命中层数', 4);
      add('atkPct', a * n); add('defPct', a * n); break;
    }
    case 11417: case 12417: add('em', a * toggle('leaf', '已拾取种识之叶')); break;
    case 11427: case 12427: add('em', a * layers('已消耗的坚忍标记', 3)); break;
    case 11431: case 13431: add('defPct', a * skill()); break;
    case 11433: case 12433: case 15433: {
      const moon = loadoutMoonSign(actor.id, party);
      needs.moon = !isLoadout || (triggered && moon.max === 2);
      add(id === 11433 ? 'hpPct' : 'em', reaction() * (a + ((isLoadout ? moon.level : party.moon) === 2 ? b : 0))); break;
    }
    case 11504: case 12504: case 13504: case 14504:
      extra('护盾强效', a);
      add('atkPct', b * layers('攻击命中层数', 5) * (1 + shield())); break;
    case 12410: case 13406: {
      needs.elements = true;
      if (!useTeam) break;
      needs.liyue = party.count > 0;
      const count = Number(wearer.region === '璃月') + party.liyue;
      notes.push('含装备者共 ' + count + ' 位璃月角色');
      add('atkPct', a * count); add('cr', b * count); break;
    }
    case 12414: case 13414: persistent('战技伤害', a); break;
    case 12415: case 14416: convertAtk(stat('em') * a / 100); break;
    case 12416: case 13416: case 15416: {
      if (!useTeam) break;
      needs.energy = !isLoadout || party.count > 0;
      const total = energy + (isLoadout ? Math.min(party.energy, party.count * 100) : party.energy);
      notes.push('队伍能量上限合计 ' + total);
      persistent('爆发伤害', Math.min(b, total * a)); break;
    }
    case 12418: case 13419: {
      const active = id === 12418 ? toggle('trigger', '战技命中或触发元素反应') : reaction();
      add('atkPct', a * active); add('em', b * active); break;
    }
    case 13427: case 15427: {
      const n = layers('已消耗的团结标记', 3);
      add('atkPct', a * n); all(b * n); break;
    }
    case 13433: case 14433: {
      const moon = loadoutMoonSign(actor.id, party);
      needs.moon = !isLoadout || moon.max === 2;
      persistent(id === 13433 ? '感电伤害' : '绽放伤害', a);
      persistent(id === 13433 ? '月感电伤害' : '月绽放伤害', b + ((isLoadout ? moon.level : party.moon) === 2 ? c : 0));
      break;
    }

    // Swords
    case 11301: extra('对目标增伤', a * affected('水或冰')); break;
    case 11302: add('cr', a * toggle('healthy', '生命值高于 90%')); break;
    case 11304: add('atkPct', a * toggle('reaction', '已触发指定的雷元素反应')); break;
    case 11306: {
      const active = burst();
      add('atkPct', a * active); extra('移动速度', a * active); break;
    }
    case 11405: case 12302: extra('对目标增伤', a * affected('火或雷')); break;
    case 11407: extra('伤害加成', a * layers('造成元素伤害层数', 2)); break;
    case 11409: persistent('普攻与重击伤害', a); break;
    case 11410: {
      const active = isLoadout ? toggle('unhurt', '最近 5 秒内未受到伤害') : 1 - toggle('hurt', '最近 5 秒内受到伤害');
      extra('伤害加成', a * active); break;
    }
    case 11412:
      if (traveler) add('atk', c * toggle('platform', '在 PlayStation 平台使用'));
      else notes.push('仅旅行者获得攻击力加成');
      break;
    case 11413: persistent('战技伤害', a); persistent('战技暴击率', b); break;
    case 11415: persistent('战技附加值（防御力倍率）', a); break;
    case 11416: add('atkPct', b * toggle('wind', '切落风已触发')); break;
    case 11418: add('er', stat('em') * a); break;
    case 11419: case 11420: case 11421: persistent('伤害加成', -50); break;
    case 11422: extra('对目标增伤', a * toggle('mark', '敌人处于纸伞作祟状态')); break;
    case 11424:
      persistent('战技与爆发伤害', a);
      extra('战技暴击率', b * layers('战技命中层数', 4, 'skill'));
      extra('爆发暴击率', c * layers('爆发命中层数', 4, 'burst')); break;
    case 11425:
      add('atkPct', a * skill());
      add('atk', Math.min(c, b * field('cleared', '已清除的生命之契', 200000) / 100)); break;
    case 11426: persistent('战技暴击率', a); add('er', b * skill()); break;
    case 11430: extra('普攻附加值（攻击力倍率）', a * toggle('sprint', '已冲刺')); break;
    case 11432:
      if (shield()) { extra('普攻与重击伤害', a); extra('普攻与重击暴击率', b); }
      break;
    case 11434:
      persistent('爆发伤害', a + (energy <= 40 ? c : energy <= 60 ? b : 0)); break;
    case 11435:
      if (skill()) add('atkPct', a + (b - a) * field('progress', '移动加成进度', 100, undefined, '%') / 100);
      break;
    case 11436: add('atkPct', a * reaction()); extra('星烁伤害', b * star()); break;
    case 11437: {
      const n = layers('蓊郁层数', 3);
      if (toggle('starlight', '辉映·星烁已生效')) { add('atkPct', c * n); extra('星烁伤害', d * n); }
      else { add('atkPct', a * n); add('em', b * n); }
      break;
    }
    case 11438: add('em', a * layers('施放战技层数', 2)); break;
    case 11501: add('atkPct', a); break;
    case 11502:
      add('cr', a);
      if (burst()) { extra('移动速度', b); extra('攻击速度', c); }
      break;
    case 11503:
      persistent('伤害加成', a);
      if (toggle('song', '抗争之歌已生效')) { extra('普攻、重击与下落攻击伤害', b); add('atkPct', c); }
      break;
    case 11505: add('hpPct', a); convertAtk(hp() * b / 100); break;
    case 11509: all(a); add(element, tier(layers('雾切之巴印', 3), 1)); break;
    case 11510: all(a); extra('普攻伤害', b * layers('消耗的波穗', 2)); break;
    case 11511: {
      const n = layers('宏大诗篇', 3);
      add('hpPct', a); add('em', hp() * (n * b + (n === 3 ? c : 0)) / 100); break;
    }
    case 11512: add('cr', a); extra('普攻与战技附加值（精通倍率）', b * toggle('leaf', '裁叶已生效')); break;
    case 11513:
      extra('战技伤害', a * layers('自身生命值变化', 3, 'self'));
      add('hpPct', b * layers('队友生命值变化', 2, 'teammates')); break;
    case 11514: {
      const factor = 1 + toggle('geo', '队伍角色在场上造成岩伤');
      add('defPct', c); persistent('普攻伤害', a * factor); persistent('战技伤害', b * factor); break;
    }
    case 11515: add('cd', a); extra('伤害加成', b * layers('生命之契增加层数', 3)); break;
    case 11516: {
      const n = layers('荣花之歌', 2);
      add('defPct', n * a);
      all(n * b + (n === 2 ? Math.min(d, def() * c / 1000) : 0)); break;
    }
    case 11517:
      if (cast()) {
        add('atkPct', a);
        if (toggle('empty', '元素能量为 0')) { add('atkPct', b); add('cd', c); }
      }
      break;
    case 11518:
      persistent('爆发暴击伤害', a);
      if (toggle('blade', '白昼之刃已生效')) add('atkPct', b * (1 + hex() * .75));
      break;
    case 11519: add('defPct', a); extra('月结晶伤害', b * skill()); break;
    case 11520: {
      const n = layers('湖色的哀告', 3);
      add('atkPct', a * n); if (n === 3) extra('星烁暴击伤害', b); break;
    }
    case 11521:
      if (traveler) {
        if (refinement >= 2) {
          const count = isLoadout ? travelerElements(input, actor.element).length : field('resonance', '已共鸣的元素种类', 7, undefined, '种');
          add('cd', 6 * count);
        }
        add('atkPct', a * toggle('hit', '已命中敌人'));
      } else notes.push('仅旅行者可触发');
      break;
    case 11522:
      add('cd', a * toggle('loyalty', '忠忱之风 · 暴击伤害（10 秒）'));
      extra('星扩散伤害', b * toggle('defiance', '叛弃之风 · 星扩散伤害（10 秒）'));
      if (toggle('harvest', '丰获之风 · 本次回能')) {
        notes.push('恢复 ' + c + ' 点元素能量，每 4 秒至多一次');
      }
      break;

    // Claymores
    case 12301: extra('重击伤害', b * toggle('low', '生命值低于 ' + a + '%')); break;
    case 12306: add('atkPct', a * layers('普攻或重击命中层数', 4)); break;
    case 12402: extra('伤害加成', c * shield()); break;
    case 12405: case 14301: extra('对目标增伤', a * affected('水或雷')); break;
    case 12409: {
      const n = layers('在场增益层数', 5);
      extra('伤害加成', a * n); extra('受到的伤害', b * n); break;
    }
    case 12412: persistent('爆发伤害', a); break;
    case 12424:
      add('atkPct', a * toggle('pyro', '已承受火元素附着'));
      all(b * toggle('other', '已承受水、冰、雷或草附着')); break;
    case 12425: add('atkPct', a * toggle('heal', '已受到治疗')); break;
    case 12426: add('atkPct', a + b * field('support', '美露莘声援进度', 100, undefined, '%') / 100); break;
    case 12430: persistent('下落攻击暴击率', a); extra('普攻、重击与下落攻击伤害', b * toggle('plunge', '下落攻击已命中')); break;
    case 12431: extra('战技伤害', a * toggle('pyro', '队伍触发火元素相关反应')); break;
    case 12432: add('em', b * toggle('reaction', '已触发感电、绽放、结晶或对应月曜反应')); break;
    case 12435: {
      const songs = ['攻击力', '元素精通', '星烁伤害'];
      const song = select('song', '谐律乐章', songs);
      const repeat = select('repeat', '复调', ['未触发', ...songs]);
      if (!triggered) break;
      for (const mode of [song, repeat - 1]) {
        if (mode === 0) add('atkPct', a);
        if (mode === 1) add('em', b);
        if (mode === 2) extra('星烁伤害', c);
      }
      break;
    }
    case 12436: add('em', a * reaction()); add('atkPct', b * star()); break;
    case 12438: add('atkPct', a * toggle('spark', '焕生星火已生效')); break;
    case 12501: persistent('伤害加成', a); break;
    case 12502: add('atkPct', a + b * toggle('wolf', '已命中生命值低于 30% 的敌人')); break;
    case 12503:
      add('atkPct', a);
      if (toggle('song', '揭旗之歌已生效')) { add('atkPct', c); extra('普攻速度', b); }
      break;
    case 12510: add('defPct', a); persistent('普攻与重击附加值（防御力倍率）', b); break;
    case 12511:
      add('atkPct', a * hit() + b * toggle('hurt', '已受到伤害'));
      add('hpPct', c * toggle('unshielded', '未受护盾庇护')); break;
    case 12512: add('atkPct', a); extra('战技伤害', b * layers('约印层数', 2)); break;
    case 12513: extra('战技与爆发伤害', a * layers('悬木祝赐', 6)); break;
    case 12514:
      if (toggle('blaze', '焚光已生效')) {
        const factor = 1 + .75 * toggle('night', '处于夜魂加持状态');
        add('cd', a * factor); add('atkPct', b * factor);
      }
      break;
    case 12515: {
      const n = layers('四风诗系', 4);
      extra('攻击速度', 10); extra('伤害加成', a * n); add('cd', b * n * hex()); break;
    }
    case 12516: add('atkPct', a); extra('星超导与星扩散伤害', b * layers('超越层数', 3)); break;
    case 12517: {
      const mode = select('oath', '侍者的律准', ['未触发', '已触发', '已强化']);
      add('atkPct', a + (mode === 2 ? c : 0));
      if (mode) extra('场上角色星超导伤害', b + (mode === 2 ? d : 0));
      break;
    }

    // Polearms
    case 13301: persistent('普攻伤害', a); break;
    case 13303: extra('对史莱姆增伤', !isLoadout || toggle('slime', '目标是史莱姆') ? a : 0); break;
    case 13401: case 15301: extra('对目标增伤', a * affected('水或火')); break;
    case 13402: extra('普攻与重击伤害', a * layers('施放战技层数', 2)); break;
    case 13403: extra('普攻与重击追加伤害（攻击力倍率）', a * toggle('energy', '已获得微粒或晶球')); break;
    case 13405:
      if (select('enemies', '附近敌人数量', ['少于 2 个', '至少 2 个'])) {
        add('atkPct', a); add('defPct', b);
      } else if (triggered) add('atkPct', c);
      break;
    case 13415: persistent('爆发伤害', a); persistent('爆发暴击率', b); break;
    case 13417: add('atkPct', a * toggle('leaf', '已拾取苏生之叶')); break;
    case 13424: {
      needs.elements = true;
      const { elements } = party;
      notes.push('含自身共 ' + elements.length + ' 种元素，至少需要 3 种');
      if (elements.length >= 3) add('em', a);
      break;
    }
    case 13430: persistent('战技伤害', a + b * toggle('ally', '其他队友已施放战技')); break;
    case 13432:
      if (skill()) { add('atkPct', a); extra('移动速度', 10); }
      break;
    case 13434: {
      const n = layers('战技命中层数', 3);
      add('atkPct', a * n); add('er', b * n); break;
    }
    case 13435: add('atkPct', a * toggle('reaction', '已触发冰或水相关反应')); break;
    case 13436: add('atkPct', b * star()); break;
    case 13501:
      add('hpPct', a);
      convertAtk(hp() * (b + c * toggle('low', '生命值低于 50%')) / 100); break;
    case 13502: add('cr', a); extra('普攻速度', b); break;
    case 13505: {
      const n = layers('攻击命中层数', 7);
      add('atkPct', a * n); if (n === 7) extra('伤害加成', b); break;
    }
    case 13507: all(a); add('atkPct', b * layers('圆顿层数', 6) * (1 + backstage())); break;
    case 13509:
      add('er', c * burst());
      add('atkPct', Math.min(b, Math.max(0, stat('er') - 1) * a)); break;
    case 13511: convertAtk(stat('em') * (a + b * layers('赤沙之梦', 3)) / 100); break;
    case 13512: {
      const bond = select('bond', '生命之契', ['无', '低于 30%', '至少 30%']);
      if (bond) extra('伤害加成', a + (bond === 2 ? b : 0)); break;
    }
    case 13513: add('atkPct', a); extra('伤害加成', b * layers('燃烧增益层数', 2)); break;
    case 13514: add('atkPct', a + b * backstage() + c * toggle('heal', '已进行治疗')); break;
    case 13515: add('atkPct', a * cast()); extra('月感电伤害', b * toggle('shield', '流电圣敕已生效')); break;
    case 13516: extra('月感电伤害', a * burst()); add('cd', b * toggle('lunar', '已触发月感电')); break;
    case 13517: {
      const factor = 1 + .75 * hex();
      extra('普攻与重击伤害', a * factor * toggle('normal', '无赦已生效'));
      extra('战技与爆发伤害', b * factor * toggle('skill', '无愈已生效')); break;
    }

    // Catalysts
    case 14304: add('atkPct', a * toggle('reaction', '已触发指定的水元素反应')); break;
    case 14305:
      if (toggle('kill', '已击败敌人')) { add('atkPct', a); extra('移动速度', a); }
      break;
    case 14402: {
      const song = select('song', '当前主题曲', ['未触发', '宣叙调', '咏叹调', '间奏曲']);
      if (song === 1) add('atkPct', a);
      if (song === 2) all(b);
      if (song === 3) add('em', c);
      break;
    }
    case 14405:
      extra('战技与爆发伤害', a * toggle('normal', '普攻已命中'));
      extra('普攻伤害', b * toggle('cast', '战技或爆发已命中')); break;
    case 14407: all(a * layers('元素反应层数', 2)); break;
    case 14410: add('atkPct', b * toggle('sprint', '已冲刺')); break;
    case 14413:
      extra('重击伤害', a * toggle('normal', '普攻已命中'));
      add('atkPct', b * toggle('charged', '重击已命中')); break;
    case 14414: add(element, a * toggle('reaction', '已触发涉及自身元素的雷元素反应')); break;
    case 14415: add('er', a * skill()); break;
    case 14417: {
      const n = layers('盈缺层数', 5);
      add('em', a * n); add('atkPct', -5 * n); break;
    }
    case 14424:
      if (toggle('jade', '后台超过 5 秒，增益仍在持续')) { add('hpPct', a); add('em', b); }
      break;
    case 14425: all(a * skill() + Math.min(c, b * field('cleared', '已清除的生命之契', 200000) / 1000)); break;
    case 14426: {
      const n = layers('普攻或重击命中层数', 3);
      extra('普攻伤害', a * n); extra('重击伤害', b * n); break;
    }
    case 14430: {
      const active = skill();
      if (!triggered) break;
      needs.elements = true;
      const count = countElement('水');
      notes.push('含自身共 ' + count + ' 位水元素角色');
      add('hpPct', active * (a + Math.min(c, count * b))); break;
    }
    case 14431: extra('普攻伤害', skill() * Math.min(b, hp() * a / 1000)); break;
    case 14432: add('em', a * skill()); break;
    case 14434: add('em', a * toggle('charged', '重击已命中') + b * hit()); break;
    case 14435:
      if (skill()) { add('atkPct', a); add('em', b); }
      break;
    case 14436: add('em', a * reaction()); extra('星烁伤害', b * star()); break;
    case 14437: {
      needs.elements = true;
      const ice = countElement('冰'), lightning = countElement('雷');
      notes.push('含自身冰元素 ' + ice + ' 人，雷元素 ' + lightning + ' 人');
      if (toggle('starlight', '辉映·星烁已生效')) {
        add('em', (ice + lightning) * c); extra('星烁伤害', (ice + lightning) * d);
      } else { add('em', ice * a); add('atkPct', lightning * b); }
      break;
    }
    case 14501: all(a); break;
    case 14502: extra('移动速度', 10); all(a * layers('在场增益层数', 4)); break;
    case 14505: add(element, toggle('jade', '定土玉圭已生效') * Math.min(c, hp() * b / 1000)); break;
    case 14506: add('healing', a); persistent('普攻附加值（生命值倍率）', b); break;
    case 14509: {
      const n = layers('神乐舞', 3);
      extra('战技伤害', a * n); extra('星超导伤害', b * n);
      if (n === 3) all(c); break;
    }
    case 14511: {
      needs.elements = true;
      add('em', a * party.same); add(element, b * party.other);
      notes.push('同元素队友 ' + party.same + ' 人，异元素队友 ' + party.other + ' 人'); break;
    }
    case 14512:
      extra('普攻速度', a);
      extra('普攻伤害', Math.min(d, b * field('seconds', '战技后经过时间', 14, undefined, '秒') + c * field('hits', '期间普攻命中次数', 5, undefined, '次'))); break;
    case 14513: {
      const n = layers('生命值变化层数', 3);
      add('atkPct', a); extra('普攻伤害', b * n); extra('重击伤害', c * n); extra('星超导伤害', d * n);
      if (n === 3) extra('攻击速度', e); break;
    }
    case 14514: add('hpPct', a); extra('重击伤害', b * layers('生命值变化层数', 3)); break;
    case 14515: extra('下落攻击伤害', a * toggle('plunge', '下落攻击已命中')); break;
    case 14516: add('hpPct', a); extra('普攻伤害', b * layers('炽夏层数', 4)); break;
    case 14517: add('em', a); extra('场上角色伤害', b * toggle('mirror', '照夜之镜已生效')); break;
    case 14518:
      add('em', a * toggle('swirl', '已触发扩散或星扩散') + b * hit() + c * toggle('burstHit', '爆发已命中')); break;
    case 14519:
      add('atkPct', a);
      extra('下落攻击暴击伤害', b * toggle('plunge', '初霞之彩已生效') + c * toggle('cast', '苍暮之辉已生效')); break;
    case 14520: {
      const north = toggle('north', '终北圣言已生效'), moon = toggle('moon', '朔月诗篇已生效');
      add('em', a * north + b * moon);
      if (north && moon) { extra('绽放伤害', c); extra('超绽放与烈绽放伤害', d); extra('月绽放伤害', e); }
      break;
    }
    case 14521: {
      add('cr', a);
      const first = skill(), second = toggle('lunar', '已造成月绽放伤害');
      const factor = first && second ? 1.5 : 1;
      add('em', b * first * factor); add('cd', c * second * factor); break;
    }
    case 14522:
      add('hpPct', a);
      if (toggle('lunar', '丰饶海的神酒已生效')) { add('hpPct', b); extra('月曜反应暴击伤害', c); }
      break;
    case 14523:
      add('atkPct', a);
      if (toggle('light', '先导之光已生效')) {
        const buff = Math.min(c, atk() * b / 1000);
        extra('场上角色伤害', buff);
        if (hex()) extra('后台魔导角色伤害', buff * .5);
      }
      break;
    case 14524: {
      add('healing', a);
      const n = layers('告真的蜜酿', 3);
      const factor = n * (1 + .75 * toggle('freeze', '队伍触发冻结或星扩散'));
      add('hpPct', b * factor);
      if (!backstage()) add('atkPct', factor * Math.min(d, Math.max(0, hp() - 40000) * c / 1000));
      break;
    }
    case 14525:
      add('cd', a);
      if (skill()) {
        const n = layers('炬中法度', 3);
        add('em', b + n * c); extra('星超导暴击伤害', n * d * toggle('star', '辉映·星超导已生效'));
      }
      break;

    // Bows
    case 15302: extra('命中要害伤害', a * toggle('weak', '命中要害')); break;
    case 15304: {
      const close = isLoadout ? select('close', '箭矢命中时间', ['超过 0.3 秒', '0.3 秒内']) : toggle('close', '箭矢在 0.3 秒内命中');
      extra('普攻与重击伤害', close ? a : -10); break;
    }
    case 15402: persistent('战技与爆发伤害', a); break;
    case 15405: persistent('普攻伤害', a); persistent('重击伤害', -10); break;
    case 15406:
      if (toggle('crescent', '重击已命中要害')) { add('atkPct', a); extra('移动速度', 10); }
      break;
    case 15407: {
      const n = layers('普攻或重击命中层数', 4);
      add('atkPct', a * n); extra('普攻速度', b * n); break;
    }
    case 15410: extra('伤害加成', Math.min(b, a * layers('后台增伤层数', 10))); break;
    case 15411: extra('伤害加成', tier(1 + select('twilight', '当前状态', ['夕暮', '流霞', '朝晖']))); break;
    case 15412:
      extra('战技伤害', a * toggle('normal', '普攻已命中')); extra('普攻伤害', b * hit()); break;
    case 15413: case 15436: add(id === 15413 ? 'atkPct' : 'em', a * skill()); break;
    case 15414: {
      const factor = 1 + toggle('energy', '元素能量全满');
      persistent('普攻伤害', factor * a); persistent('重击伤害', factor * b); break;
    }
    case 15415:
      if (toggle('platform', '在 PlayStation 平台使用')) {
        if (actor.id === '10000062') add('atk', 66);
        extra('普攻与重击伤害', a * layers('冰伤命中层数', 2));
      }
      break;
    case 15417: add('em', a * toggle('squire', '森林教诲已生效')); break;
    case 15419: add('em', a * layers('重击命中层数', 2)); break;
    case 15424: extra('重击伤害', b * toggle('sun', '目标已有灼心')); break;
    case 15425: extra('伤害加成', a * toggle('heal', '已受到治疗')); break;
    case 15426: add('em', a * layers('元素能量减少层数', 2)); break;
    case 15430: extra('重击伤害', a * layers('瞄准增伤层数', 6)); break;
    case 15431: case 15435: case 15512: case 15514: {
      needs.elements = true;
      if (!useTeam) {
        if (id === 15512) persistent('重击伤害', a);
        if (id === 15514 && actor.element === '风') add('atkPct', a * toggle('swirl', '已触发扩散或星扩散'));
        break;
      }
      const natlan = wearer.region === '纳塔';
      const effects = bowPartyEffects(id, refinement, party, natlan);
      add('atkPct', effects.atkPct * 100); add('em', effects.em);
      extra('移动速度', effects.speed * 100);
      persistent('重击伤害', effects.charged * 100); persistent('爆发伤害', effects.burst * 100);
      if (id === 15512) {
        persistent('重击伤害', a);
        notes.push('手法 ' + effects.hand + ' 层（含自身） · 演技 ' + effects.stage + ' 层');
      } else if (id === 15431) {
        needs.natlan = party.same > 0;
        notes.push('纳塔或异元素角色共 ' + (party.chain + Number(natlan)) + ' 人');
      } else {
        notes.push('同元素队友 ' + party.same + ' 人，异元素队友 ' + party.other + ' 人');
        if (id === 15514 && actor.element === '风') add('atkPct', a * toggle('swirl', '已触发扩散或星扩散'));
      }
      break;
    }
    case 15434: add('atkPct', a * toggle('rainbow', '后台攻击已命中')); break;
    case 15437: add('er', a); extra('星烁伤害', b * toggle('venom', '蛇信的死毒已生效')); break;
    case 15501: add('cd', a); break;
    case 15502: persistent('普攻与重击伤害', a + b * layers('箭矢飞行层数', 5)); break;
    case 15503: {
      const song = toggle('elegy', '别离之歌已生效');
      add('em', a + b * song); add('atkPct', c * song); break;
    }
    case 15507: persistent('战技与爆发伤害', a); add('atkPct', tier(layers('白夜极星', 4), 1)); break;
    case 15508: add('hpPct', a); extra('伤害加成', b * toggle('aqua', '附近存在敌人')); break;
    case 15509: add('atkPct', a); extra('普攻伤害', tier(layers('飞雷之巴印', 3), 1)); break;
    case 15511: all(a); extra('重击附加值（精通倍率）', b * toggle('hunt', '无休止的狩猎已生效')); break;
    case 15513: {
      const n = layers('疗护层数', 3);
      add('hpPct', tier(n));
      if (n === 3 || toggle('grace', '失去满层疗护未满 4 秒')) extra('爆发暴击率', d);
      break;
    }
    case 15515:
      extra('普攻伤害', b * layers('普攻增伤档数', 6, 'normal'));
      extra('战技伤害', b * layers('战技增伤档数', 6, 'skill'));
      extra('爆发伤害', b * layers('爆发增伤档数', 6, 'burst')); break;
    case 15516:
      add('defPct', a);
      if (toggle('favor', '霜妖精的报恩已生效')) { add('geo', b); extra('月结晶伤害', c); }
      break;
    case 15517:
      if (cast()) { add('atkPct', a); extra('星烁暴击伤害', b); }
      break;
    default: throw new Error('缺少武器被动规则 ' + id);
  }
  return result;
}

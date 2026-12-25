import type { LoadoutProfile } from './loadout.ts';
import type { PanelCondition } from './panel-conditions.ts';
import { sets, type Build, type Stat } from './engine.ts';
import { elementSlots, equipmentParty, loadoutMoonSign, type PartyInput } from './equipment-party.ts';

type Sheet = Record<Stat, number>;
type Actor = LoadoutProfile['character'];
type Party = ReturnType<typeof equipmentParty>;
type Unit = '%' | '点';
export type SpecialBonus = {
  label: string;
  unit: Unit;
  value: number;
  sources: { name: string; value: number }[];
};
type Add = (source: string, labels: string | string[], value: number, unit?: Unit) => void;
const setNames = new Map<string, string>(sets.map(s => [s.id, s.name]));
const normal = '普通攻击伤害', charged = '重击伤害', plunge = '下落攻击伤害';
const skill = '元素战技伤害', burst = '元素爆发伤害';
const weaponLabels: Record<string, string | string[]> = {
  普攻与重击伤害: [normal, charged], 战技与爆发伤害: [skill, burst],
  '普攻、重击与下落攻击伤害': [normal, charged, plunge],
  普攻与重击暴击率: ['普通攻击暴击率', '重击暴击率'],
  星超导与星扩散伤害: ['星超导伤害', '星扩散伤害'],
  超绽放与烈绽放伤害: ['超绽放伤害', '烈绽放伤害'],
  普攻伤害: normal, 战技伤害: skill, 爆发伤害: burst, 伤害加成: '所有伤害',
  战技暴击率: '元素战技暴击率', 爆发暴击率: '元素爆发暴击率', 爆发暴击伤害: '元素爆发暴击伤害',
};

function weaponBonuses(add: Add, name: string, bonuses: Record<string, number>, panel: Sheet) {
  for (const [key, value] of Object.entries(bonuses)) {
    switch (key) {
      case '战技附加值（防御力倍率）':
        add(name, '战技伤害值（每 1.5 秒至多一次）', panel.def * value / 100, '点'); break;
      case '普攻与重击附加值（防御力倍率）':
        add(name, ['普通攻击伤害值', '重击伤害值'], panel.def * value / 100, '点'); break;
      case '普攻附加值（生命值倍率）':
        add(name, '普通攻击伤害值', panel.hp * value / 100, '点'); break;
      case '普攻附加值（攻击力倍率）':
        add(name, '普通攻击伤害值', panel.atk * value / 100, '点'); break;
      case '普攻与战技附加值（精通倍率）':
        add(name, ['普通攻击伤害值', '元素战技伤害值'], panel.em * value / 100, '点'); break;
      case '重击附加值（精通倍率）':
        add(name, '重击伤害值', panel.em * value / 100, '点'); break;
      default: add(name, weaponLabels[key] ?? key, value);
    }
  }
}

function artifactBonuses(add: Add, counts: Record<string, number>, type: string, panel: Sheet) {
  for (const [id, count] of Object.entries(counts)) {
    if (count < 2) continue;
    const two = setNames.get(id) + ' 2件';
    switch (id) {
      case '10006': case '15031': add(two, [normal, charged], 15); break;
      case '10008': case '15032': add(two, skill, 20); break;
      case 'noblesse': add(two, burst, 20); break;
      case '15039': add(two, plunge, 25); break;
    }
    if (count < 4) continue;
    const four = setNames.get(id) + ' 4件';
    switch (id) {
      case '10001': add(four, '重击暴击率', 30); break;
      case 'gladiator':
        if (['单手剑', '双手剑', '长柄武器'].includes(type)) add(four, normal, 35);
        break;
      case 'wanderer':
        if (['弓', '法器'].includes(type)) add(four, charged, 35);
        break;
      case 'emblem': add(four, burst, Math.min(75, panel.er * 25)); break;
      case '15030': add(four, [skill, burst], 10); break;
      case '15032': add(four, skill, 25); break;
      case '15050': add(four, [skill, burst], 25); break;
      case '15002': add(four, '扩散伤害', 60); add(four, '星扩散伤害', 20); break;
      case '15005':
        add(four, ['超载伤害', '感电伤害', '超导伤害', '超绽放伤害'], 40);
        add(four, ['超激化伤害', '月感电伤害', '星超导伤害'], 20); break;
      case '15006':
        add(four, ['超载伤害', '燃烧伤害', '烈绽放伤害'], 40);
        add(four, ['蒸发伤害', '融化伤害'], 15); break;
      case '15028':
        add(four, ['绽放伤害', '超绽放伤害', '烈绽放伤害'], 40);
        add(four, '月绽放伤害', 10); break;
      case '15046': add(four, '超导伤害', 80); add(four, '星超导伤害', 40); break;
    }
  }
}

// Skill-specific values are evaluated from the finished sheet. They never
// feed back into a displayed attribute or any damage-calculator multiplier.
function talentBonuses(add: Add, actor: Actor, build: Build, p: Sheet, party: Party, input: PartyInput, fullMoon: boolean) {
  const { id, element } = actor;
  const { hp, atk, def, em, er } = p;
  const allies = elementSlots(input.partyElements);
  const count = (el: string) => allies.filter(x => x === el).length;
  const traveler = id === '10000005' || id === '10000007';
  const a1 = build.ascension >= 1, a4 = build.ascension >= 4;
  if (a1) switch (id) {
    case '10000021': add('百发百中！', '元素爆发暴击率', 10); break;
    case '10000120': if (fullMoon) add('寒冬的交响', '月感电伤害', 20); break;
    case '10000124': {
      const higher = ['水','雷','冰'].filter(el => count(el) > count('火')).length;
      if (count('火') && (higher === 0 || (higher === 1 && fullMoon && build.constellation >= 2))) {
        add('索酬的巧计', '猫型家用互助协调器伤害倍率提升', 30);
      }
      break;
    }
    case '10000128': {
      const pairs = Number(count('风') > 0) + Number(['火','水','雷','冰'].some(el => count(el) >= 2));
      if (pairs) add('晓风的行军', '狂飙突进指定攻击倍率提升', pairs === 2 ? 120 : 40);
      break;
    }
  }
  if (a4) switch (id) {
    case '10000030':
      add('炊金馔玉', ['普通攻击伤害值', '重击伤害值', '下落攻击伤害值'], hp * .0139, '点');
      add('炊金馔玉', '岩脊、共鸣与长按伤害值', hp * .019, '点');
      add('炊金馔玉', '元素爆发伤害值', hp * .33, '点'); break;
    case '10000050': add('烈火攻燔', '炽火崩破伤害值', hp * .022, '点'); break;
    case '10000055':
      add('报恩之守', '元素战技伤害值', def * 1.56, '点');
      add('报恩之守', '元素爆发与岩晶崩破伤害值', def * .156, '点'); break;
    case '10000057': add('赤鬼之血', '荒泷逆袈裟伤害值', def * .35, '点'); break;
    case '10000058': add('启蜇之祝词', '杀生樱伤害', em * .15); break;
    case '10000061': add('应时惑目之灵', skill, hp * .0004); add('应时惑目之灵', burst, hp * .0003); break;
    case '10000064':
      if (input.teamEnabled === false) break;
      add('莫从恒蹊', '飞云旗阵额外伤害值', def * [0,.025,.05,.075,.115][party.elements.length]!, '点'); break;
    case '10000065': add('安心之所', '元素战技伤害值', em * .25, '点'); break;
    case '10000069': add('诸叶辨通', [charged, burst], Math.min(60, em * .06)); break;
    case '10000070':
      if (count('草') && party.elements.length === 2) add('翩舞永世之梦', '丰穰之核伤害', Math.min(400, Math.max(0, hp - 30000) * .009));
      break;
    case '10000071':
      add('九弓的执命', '启途誓使普通攻击伤害值', em * 1.5, '点');
      add('九弓的执命', '渡荒之雷伤害值', em * 2.5, '点');
      add('九弓的执命', '渡荒之雷·星偕伤害值', em * 6, '点'); break;
    case '10000073': {
      const amount = Math.min(800, Math.max(0, em - 200));
      add('慧明缘觉智论', '灭净三业伤害', amount * .1);
      add('慧明缘觉智论', '灭净三业暴击率', amount * .03); break;
    }
    case '10000074': add('勿扰沉眠', '飞星伤害值', hp * .015, '点'); break;
    case '10000078': add('谜林道破', ['光幕伤害', burst], Math.min(100, em * .1)); break;
    case '10000089': add('无人听的自白', '沙龙成员伤害', Math.min(28, hp * .0007)); break;
    case '10000100': add('坚岩之重', '冲天转转伤害值', def * .20, '点'); break;
    case '10000107':
      add('白燧蝶的星衣', '霜陨风暴伤害值', em * .9, '点');
      add('白燧蝶的星衣', '冰风暴伤害值', em * 12, '点'); break;
    case '10000108':
      add('苍翎镇邪敕符', '元素战技伤害值', em * 3.09, '点');
      add('苍翎镇邪敕符', '元素爆发伤害值', em * 7.74, '点'); break;
    case '10000119': add('奉向甘泉的沐濯', skill, Math.min(32, em * .04)); break;
    case '10000121': add('结构化功率提升', '元素爆发伤害值', em * .5, '点'); break;
    case '10000127': {
      if (input.teamEnabled === false) break;
      const n = Math.min(3, 1 + count('水') + count('岩'));
      add('狩魔者的黄昏', '夜莺之歌额外伤害值', em * [0,.07,.14,.24][n]!, '点');
      add('狩魔者的黄昏', '夜莺之歌月结晶额外伤害值', em * [0,.48,.96,1.6][n]!, '点'); break;
    }
    case '10000148': add('告别冬麦与残叶', [skill, burst], Math.min(70, er * 35)); break;
    case '10000150': add('赤忱者的悲歌', '星烁额外伤害比例', Math.min(30, Math.max(0, atk - 1000) * .015)); break;
  }
  if (traveler && element === '草' && a4) {
    add('繁庑的丛草', skill, em * .15);
    add('繁庑的丛草', burst, em * .1);
  }
  if (traveler && element === '冰') add('星耀祝礼·幻变冰镜', ['星超导基础伤害','星扩散基础伤害'], Math.min(7, atk * .0035));
  if (input.partyTraits?.witch === 1) {
    if (id === '10000020') add('苍雷奔涌', '雷狼伤害值', atk * .7, '点');
    if (id === '10000131' && party.count && input.partyTraits?.witchAlly === 1) {
      add('光自暗来', '奥迹造影伤害值', atk * 3, '点');
    }
  }
  switch (id) {
    case '10000116': case '10000120': add('月兆祝赐', '月感电基础伤害', Math.min(14, atk * .007)); break;
    case '10000119': case '10000122': add('月兆祝赐', '月绽放基础伤害', Math.min(14, em * .0175)); break;
    case '10000126': case '10000130': add('月兆祝赐', '月结晶基础伤害', Math.min(14, def * .007)); break;
    case '10000125': add('月兆祝赐', '月曜反应基础伤害', Math.min(7, hp * .0002)); break;
    case '10000133': case '10000149': case '10000150':
      add('星耀祝礼', ['星超导基础伤害', '星扩散基础伤害'], Math.min(14, atk * .007)); break;
    case '10000136': add('星耀祝礼', '星超导基础伤害', Math.min(14, em * .028)); break;
    case '10000143': add('星耀祝礼', '星扩散基础伤害', Math.min(14, atk * .007)); break;
    case '10000147': add('星耀祝礼', '星超导基础伤害', Math.min(14, atk * .007)); break;
  }
}

function constellationBonuses(add: Add, actor: Actor, build: Build, panel: Sheet, fullMoon: boolean) {
  const { constellation: c, ascension } = build;
  function at(rank: number, labels: string | string[], value: number, unit: Unit = '%') {
    if (c >= rank) add(actor.name + ' ' + rank + ' 命', labels, value, unit);
  }
  switch (actor.id) {
    case '10000034': at(2, charged, 15); break;
    case '10000039': at(2, skill, 15); break;
    case '10000044': at(2, '元素爆发物理伤害暴击率', 100); break;
    case '10000046': at(2, '血梅香伤害值', panel.hp * .10, '点'); break;
    case '10000052': at(2, '梦想一刀与梦想一心无视防御', 60); break;
    case '10000053': at(2, '点按风风轮舞踢伤害', 3.3); break;
    case '10000057': at(6, '重击暴击伤害', 70); break;
    case '10000058':
      at(4, burst, 100);
      at(6, '杀生樱无视防御', 60); at(6, '星超导暴击伤害', 200); break;
    case '10000069': at(1, '重击暴击率', 15); break;
    case '10000070': at(1, '水月伤害', 65); break;
    case '10000074': at(6, ['飞星伤害', '星光弹伤害'], 40); break;
    case '10000075': if (ascension >= 4) at(1, '风矢额外伤害值', panel.atk * .25, '点'); break;
    case '10000079':
      at(1, '元素战技伤害值', panel.hp * .036, '点');
      at(1, '元素爆发伤害值', panel.hp * .06, '点');
      at(6, '元素爆发暴击率', 10); break;
    case '10000081': at(4, '自身生成的草原核迸发伤害', 60); break;
    case '10000085': at(1, '高压粉碎暴击率', 15); break;
    case '10000086': at(6, '惩戒·凌跃拳暴击率', 10); at(6, '惩戒·凌跃拳暴击伤害', 80); break;
    case '10000092': at(6, '踏云献瑞暴击率', 20); at(6, '踏云献瑞暴击伤害', 40); break;
    case '10000094': at(6, '普通攻击伤害值', panel.def * 2.35, '点'); break;
    case '10000097': at(1, '贯影箭暴击率', 15); break;
    case '10000099': at(1, skill, 20); if (ascension >= 1) at(1, '清露香氛伤害', 20); break;
    case '10000101': at(1, '迴猎贯鳞炮暴击伤害', 100); at(4, burst, 70); break;
    case '10000102': at(4, burst, 75); break;
    case '10000103': at(2, '所有伤害', 50); break;
    case '10000111':
      at(6, ['下落攻击暴击率', '元素爆发暴击率'], 10);
      at(6, ['下落攻击暴击伤害', '元素爆发暴击伤害'], 100); break;
    case '10000119':
      if (fullMoon) { at(2, '月绽放伤害', 40); at(6, '月绽放伤害擢升', 25); }
      break;
    case '10000120': at(6, '月感电伤害擢升', fullMoon ? 45 : 35); break;
    case '10000122':
      at(1, '幻戏月绽放基础伤害值', panel.em * .6, '点');
      if (fullMoon) at(6, '月绽放伤害擢升', 15);
      break;
    case '10000123': at(4, burst, 40); at(6, '元素爆发无视防御', 30); break;
    case '10000125':
      for (let rank = 1; rank <= c; rank++) at(rank, '月曜反应伤害擢升', rank === 2 || rank === 6 ? 7 : 1.5);
      break;
    case '10000130': if (fullMoon) at(6, '月结晶伤害擢升', 25); break;
    case '10000133': at(6, '星烁伤害擢升', 20); break;
    case '10000136': at(6, '星超导伤害擢升', 20); break;
    case '10000137': at(6, ['抵近轰击伤害', '雷霰重弹伤害'], 100); break;
    case '10000143': at(6, '星扩散伤害擢升', 20); break;
    case '10000149': at(2, '星烁伤害擢升', 5); break;
  }
}

export function specialBonuses(profile: LoadoutProfile, build: Build, input: PartyInput, counts: Record<string, number>,
  { panel, party, passive, conditions }: { panel: Sheet; party: Party; passive: { special: Record<string, number> }; conditions: PanelCondition[] }) {
  const actor = profile.character;
  const weapon = profile.weaponById.get(build.weaponId);
  const rows = new Map<string, SpecialBonus>();
  const add: Add = (source, labels, value, unit = '%') => {
    if (!value) return;
    for (const label of typeof labels === 'string' ? [labels] : labels) {
      // Labels identify the exact attack and modifier. Never combine crit,
      // damage bonus, defense ignore, base damage or flat additions.
      const key = label + unit;
      const row: SpecialBonus = rows.get(key) ?? { label, unit, value: 0, sources: [] };
      row.sources.push({ name: source, value });
      row.value += value;
      rows.set(key, row);
    }
  };
  const moon = loadoutMoonSign(actor.id, party);
  const fullMoon = moon.level === 2;
  const needsMoon = moon.max === 2 && (
    (actor.id === '10000120' && (build.ascension >= 1 || build.constellation >= 6)) ||
    (actor.id === '10000119' && build.constellation >= 2) ||
    (actor.id === '10000124' && build.ascension >= 1 && build.constellation >= 2) ||
    (['10000122','10000130'].includes(actor.id) && build.constellation >= 6)
  );
  if (weapon) weaponBonuses(add, weapon.name, passive.special, panel);
  artifactBonuses(add, counts, actor.weaponType ?? '', panel);
  for (const effect of conditions) {
    if (!effect.value) continue;
    for (const [label, value] of Object.entries(effect.special ?? {})) add(effect.name, label, value);
  }
  talentBonuses(add, actor, build, panel, party, input, fullMoon);
  constellationBonuses(add, actor, build, panel, fullMoon);
  const specialNeeds = {
    moon: needsMoon,
    witch: actor.id === '10000020' || actor.id === '10000131',
    witchAlly: actor.id === '10000131' && party.count > 0 && input.partyTraits?.witch === 1,
  };
  return { special: [...rows.values()], specialNeeds };
}

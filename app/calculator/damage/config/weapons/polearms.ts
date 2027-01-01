import type { WeaponRule } from './schema.ts'
import * as shared from './shared.ts'

export const polearms: Record<number, WeaponRule> = {
  13101: { inactive: 'noPassive' }, // 新手长枪
  13201: { inactive: 'noPassive' }, // 铁尖枪
  13301: { apply({ a, persistent }) { persistent('normal', a); } }, // 白缨枪
  13302: { proc: { param: 1 } }, // 钺矛
  13303: { // 黑缨枪
    apply({ isLoadout, a, toggle, extra }) { extra('slime', !isLoadout || toggle('slime', '目标是史莱姆') ? a : 0); },
    hints: { slime: '提高对史莱姆造成的伤害' },
  },
  13401: { // 匣里灭辰
    apply: shared.hydroPyro,
    aura: ['hydro', 'pyro'],
  },
  13402: { // 试作星镰
    hints: { layers: '施放战技后提高普攻和重击伤害' },
    defaults: ({ raiden }) => ({ layers: raiden ? 2 : 1 }),
    apply({ a, layers, extra }) { extra('normalCharged', a * layers('施放战技层数', 2)); },
  },
  13403: { // 流月针
    defaults: { energy: 1 },
    apply({ a, toggle, extra }) { extra('pike', a * toggle('energy', '已获得微粒或晶球')); },
    hints: { energy: '5 秒内普攻和重击命中时追加伤害' },
    proc: { param: 1, when: ({ values }) => !!values.energy },
  },
  13404: { apply: shared.blackcliff, hints: { layers: '击败敌人后提高攻击力，最多 3 层' } }, // 黑岩刺枪
  13405: { // 决斗之枪
    hints: { enemies: '敌人较少时攻击力加成更高，至少 2 名时兼顾防御' },
    apply({ triggered, a, b, c, select, add }) {
      if (select('enemies', '附近敌人数量', ['少于 2 个', '至少 2 个'])) {
        add('atkPct', a); add('defPct', b);
      } else if (triggered) add('atkPct', c);
    },
  },
  13406: { // 千岩长枪
    apply: shared.lithic,
    party: 'liyue',
  },
  13407: { inactive: 'utility' }, // 西风长枪
  13408: { apply: shared.royal, hints: { layers: '命中后逐层提高暴击率，暴击后清除' } }, // 宗室猎枪
  13409: { proc: { param: 2, cryoParam: 3 } }, // 龙脊长枪
  13414: { apply: shared.skillBonus }, // 喜多院十文字
  13415: { // 「渔获」
    apply({ a, b, persistent }) {
      persistent('burst', a);
      persistent('burstCr', b);
    },
  },
  13416: { // 断浪长鳍
    apply: shared.wavewalker,
    party: 'totalEnergy',
  },
  13417: { // 贯月矢
    defaults: ({ dendroReaction }) => ({ leaf: +dendroReaction }),
    apply({ a, toggle, add }) { add('atkPct', a * toggle('leaf', '已拾取苏生之叶')); },
    hints: { leaf: '攻击力提高，持续 12 秒' },
  },
  13419: { // 风信之锋
    defaults: { reaction: 1 },
    apply: shared.eventBonus,
    hints: { reaction: '攻击力和元素精通提高，持续 10 秒' },
  },
  13424: { // 峡湾长歌
    apply({ needs, notes, a, add, team, trial }) {
      needs.elements = true;
      const kinds = trial?.elements ?? team.elements.length;
      notes.push('含自身共 ' + kinds + ' 种元素，至少需要 3 种');
      if (kinds >= 3) add('em', a);
    },
    party: 'elements',
  },
  13425: { inactive: 'utility' }, // 公义的酬报
  13426: { inactive: 'utility' }, // 沙中伟贤的对答
  13427: { // 勘探钻机
    hints: { layers: '治疗或受治疗获得标记，消耗后提高攻击力和元素伤害' },
    defaults: ({ id }) => ({ layers: id === '10000046' ? 1 : 0 }),
    apply: shared.unity,
  },
  13430: { // 镇山之钉
    apply({ a, b, toggle, persistent }) { persistent('skill', a + b * toggle('ally', '其他队友已施放战技')); },
    hints: { ally: '额外提高元素战技伤害，持续 8 秒' },
  },
  13431: { // 虹的行迹
    defaults: { skill: 1 },
    apply: shared.defense,
    hints: { skill: '防御力提高，持续 15 秒' },
  },
  13432: { // 且住亭御咄
    defaults: { skill: 1 },
    apply({ a, add, extra, skill }) { if (skill()) { add('atkPct', a); extra('移动速度', 10); } },
    hints: { skill: '攻击力提高，持续 10 秒' },
  },
  13433: { // 掘金之锹
    lunar: { type: 'lunarCharged' },
    party: 'moon',
    apply: shared.lunar,
    exclusion: { fields: [], note: '满辉仅提高月感电伤害，普通感电增伤不受影响。' },
  },
  13434: { // 圣祭者的辉杖
    hints: { layers: '战技命中后提高攻击力和充能效率，持续 6 秒' },
    defaults: ({ raiden, id }) => ({ layers: raiden ? 3 : id === '10000046' ? 2 : 1 }),
    apply({ a, b, layers, add }) {
      const n = layers('战技命中层数', 3);
      add('atkPct', a * n);
      add('er', b * n);
    },
  },
  13435: { // 寒息
    defaults: ({ hasAura }) => ({ reaction: +(hasAura('hydro') || hasAura('cryo')) }),
    apply({ a, toggle, add }) { add('atkPct', a * toggle('reaction', '已触发冰或水相关反应')); },
    hints: { reaction: '攻击力提高，持续 15 秒' },
  },
  13436: { // 戍望谣歌
    stellar: { type: 'all', defaults: { star: 1 } },
    apply({ b, add, star }) { add('atkPct', b * star()); },
    hints: { star: '攻击力提高，持续 12 秒' },
  },
  13501: { // 护摩之杖
    hpCheck: hp => ({ low: Number(hp < 50) }),
    defaults: { low: 1 },
    apply({ a, b, c, toggle, add, convertAtk, hp }) {
      add('hpPct', a);
      convertAtk(hp() * (b + c * toggle('low', '生命值低于 50%')) / 100);
    },
    hints: { low: '按生命上限追加攻击力，正好 50% 时不触发' },
  },
  13502: { // 天空之脊
    apply({ a, b, add, extra }) {
      add('cr', a);
      extra('普攻速度', b);
    },
    proc: { param: 4 },
  },
  13504: { // 贯虹之槊
    hints: { layers: '命中后逐层提高攻击力，受护盾保护时加成翻倍' },
    defaults: { layers: 5 },
    apply: shared.shielded,
    shieldHint: '护盾下命中叠层的攻击力加成翻倍',
  },
  13505: { // 和璞鸢
    hints: { layers: '命中叠加攻击力，满层额外提高伤害' },
    defaults: { layers: 7 },
    apply({ a, b, layers, add, extra }) {
      const n = layers('攻击命中层数', 7);
      add('atkPct', a * n);
      if (n === 7) extra('all', b);
    },
  },
  13507: { // 息灾
    hints: { layers: '施放战技后逐层提高攻击力，在后台时加成翻倍' },
    defaults: { layers: 6 },
    apply({ a, b, layers, add, all, backstage }) {
      all(a);
      add('atkPct', b * layers('圆顿层数', 6) * (1 + backstage()));
    },
    fieldHint: '后台圆顿的攻击力加成翻倍',
  },
  13509: { // 薙草之稻光
    defaults: { burst: 1 },
    apply({ a, b, c, add, stat, burst }) {
      add('er', c * burst());
      add('atkPct', Math.min(b, Math.max(0, stat('er') - 1) * a));
    },
    hints: { burst: '充能效率提高 12 秒，同时影响攻击力加成' },
  },
  13511: { // 赤沙之杖
    hints: { layers: '战技命中后将元素精通进一步转为攻击力' },
    defaults: { layers: 3 },
    apply({ a, b, layers, convertAtk, stat }) { convertAtk(stat('em') * (a + b * layers('赤沙之梦', 3)) / 100); },
  },
  13512: { // 赤月之形
    hints: { bond: '有生命之契时提高伤害，达到生命上限的 30% 时进一步提高' },
    defaults: ({ id, value }) => {
      const bond = id === '10000096' ? value('bond', 130) : 25
      return { bond: bond >= 30 ? 2 : bond > 0 ? 1 : 0 }
    },
    apply({ a, b, select, extra }) {
      const bond = select('bond', '生命之契', ['无', '低于 30%', '至少 30%']);
      if (bond) extra('all', a + (bond === 2 ? b : 0));
    },
  },
  13513: { // 柔灯挽歌
    hints: { layers: '触发燃烧或对燃烧目标造成草伤后提高伤害' },
    defaults: ({ character, scene, hasAura }) => {
      const burning = character.element === '草' && hasAura('pyro') ||
        character.element === '火' && ['dendro', 'quicken'].includes(scene.aura)
      return { layers: burning ? 2 : 0 }
    },
    apply({ a, b, layers, add, extra }) {
      add('atkPct', a);
      extra('all', b * layers('燃烧增益层数', 2));
    },
  },
  13514: { // 香韵奏者
    display: { external: '后台' },
    defaults: ({ id }) => ({ heal: +['10000046', '10000077', '10000080', '10000090', '10000112'].includes(id) }),
    apply({ a, b, c, toggle, add, backstage }) {
      add('atkPct', a + b * backstage() + c * toggle('heal', '已进行治疗'));
    },
    fieldHint: '后台额外提高攻击力',
    hints: { heal: '攻击力提高 3 秒，后台也能触发' },
  },
  13515: { // 支离轮光
    independentShield: true,
    lunar: { type: 'lunarCharged' },
    defaults: ({ id }) => ({ cast: 1, shield: Number(id === '10000116') }),
    apply({ a, b, toggle, add, extra, cast }) {
      add('atkPct', a * cast());
      extra('lunarCharged', b * toggle('shield', '流电圣敕已生效'));
    },
    exclusion: { fields: ['shield'], note: '流电圣敕仅提高月感电伤害，当前角色单人试算无此伤害。' },
    hints: { cast: '攻击力提高，持续 20 秒', shield: '战技或爆发增益期间创造护盾后，月感电伤害提高 20 秒' },
  },
  13516: { // 血染荒城
    lunar: { type: 'lunarCharged', defaults: { burst: 1, lunar: 1 } },
    apply({ a, b, toggle, add, extra, burst }) {
      extra('lunarCharged', a * burst());
      add('cd', b * toggle('lunar', '已触发月感电'));
    },
    exclusion: { fields: ['burst'], note: '当前角色单人试算无月感电伤害。' },
    hints: { burst: '月感电伤害提高，持续 3.5 秒', lunar: '暴击伤害提高，持续 6 秒' },
  },
  13517: { // 灾悔
    defaults: { normal: 1, skill: 1 },
    apply({ a, b, toggle, extra, hex }) {
      const normal = toggle('normal', '无赦已生效');
      const skill = toggle('skill', '无愈已生效');
      if (!normal && !skill) return;
      const factor = 1 + .75 * hex();
      extra('normalCharged', a * factor * normal);
      extra('skills', b * factor * skill);
    },
    clearOnExit: ['normal', 'skill'],
    fieldHint: '退场解除无赦与无愈',
    hints: {
      hex: '无赦和无愈的增伤效果提高 75%',
      normal: '提高普攻和重击伤害，退场时解除',
      skill: '提高战技和爆发伤害，退场时解除',
    },
  },
}

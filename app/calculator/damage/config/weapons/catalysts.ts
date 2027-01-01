import type { WeaponRule } from './schema.ts'
import * as shared from './shared.ts'

export const catalysts: Record<number, WeaponRule> = {
  14101: { inactive: 'noPassive' }, // 学徒笔记
  14201: { inactive: 'noPassive' }, // 口袋魔导书
  14301: { // 魔导绪论
    apply: shared.hydroElectro,
    aura: ['hydro', 'electro'],
  },
  14302: { inactive: 'utility' }, // 讨龙英杰谭
  14303: { inactive: 'utility' }, // 异世界行记
  14304: { // 翡玉法球
    defaults: ({ hasAura }) => ({ reaction: +hasAura('hydro') }),
    apply({ a, toggle, add }) { add('atkPct', a * toggle('reaction', '已触发指定的水元素反应')); },
    hints: { reaction: '攻击力提高，持续 12 秒' },
  },
  14305: { // 甲级宝珏
    apply({ a, toggle, add, extra }) { if (toggle('kill', '已击败敌人')) { add('atkPct', a); extra('移动速度', a); } },
    hints: { kill: '攻击力提高，持续 15 秒' },
  },
  14401: { inactive: 'utility' }, // 西风秘典
  14402: { // 流浪乐章
    hints: { song: '登场时随机获得一种增益，持续 10 秒' },
    apply({ a, b, c, select, add, all }) {
      const song = select('song', '当前主题曲', ['未触发', '宣叙调', '咏叹调', '间奏曲']);
      if (song === 1) add('atkPct', a);
      if (song === 2) all(b);
      if (song === 3) add('em', c);
    },
  },
  14403: { inactive: 'utility' }, // 祭礼残章
  14404: { apply: shared.royal, hints: { layers: '命中后逐层提高暴击率，暴击后清除' } }, // 宗室秘法录
  14405: { // 匣里日月
    defaults: { normal: 1, cast: 1 },
    apply({ a, b, toggle, extra }) {
      extra('skills', a * toggle('normal', '普攻已命中'));
      extra('normal', b * toggle('cast', '战技或爆发已命中'));
    },
    hints: {
      cast: '普攻伤害提高，持续 6 秒',
      normal: '战技和爆发伤害提高，持续 6 秒',
    },
  },
  14406: { inactive: 'utility' }, // 试作金珀
  14407: { // 万国诸海图谱
    hints: { layers: '触发元素反应后提高所有元素伤害' },
    defaults: { layers: 2 },
    apply({ a, layers, all }) { all(a * layers('元素反应层数', 2)); },
  },
  14408: { apply: shared.blackcliff, hints: { layers: '击败敌人后提高攻击力，最多 3 层' } }, // 黑岩绯玉
  14409: { proc: { param: 1 } }, // 昭心
  14410: { // 暗巷的酒与诗
    defaults: { sprint: 1 },
    apply({ b, toggle, add }) { add('atkPct', b * toggle('sprint', '已冲刺')); },
    hints: { sprint: '攻击力提高，持续 5 秒' },
  },
  14412: { proc: { param: 2, cryoParam: 3 } }, // 忍冬之果
  14413: { // 嘟嘟可故事集
    defaults: { normal: 1, charged: 1 },
    apply({ a, b, toggle, add, extra }) {
      extra('charged', a * toggle('normal', '普攻已命中'));
      add('atkPct', b * toggle('charged', '重击已命中'));
    },
    hints: {
      charged: '攻击力提高，持续 6 秒',
      normal: '重击伤害提高，持续 6 秒',
    },
  },
  14414: { // 白辰之环
    defaults: ({ hasAura, scene }) => ({ reaction: +(hasAura('electro') || scene.aura === 'quicken') }),
    apply({ element, a, toggle, add }) { add(element, a * toggle('reaction', '已触发涉及自身元素的雷元素反应')); },
    hints: { reaction: '参与反应的元素伤害提高 6 秒，不可叠加' },
  },
  14415: { // 证誓之明瞳
    defaults: { skill: 1 },
    apply({ a, add, skill }) { add('er', a * skill()); },
    hints: { skill: '元素充能效率提高，持续 10 秒' },
  },
  14416: { apply: shared.masteryToAttack }, // 流浪的晚星
  14417: { // 盈满之实
    hints: { layers: '触发元素反应后提高精通，同时降低攻击力' },
    apply({ a, layers, add }) {
      const n = layers('盈缺层数', 5);
      add('em', a * n);
      add('atkPct', -5 * n);
    },
  },
  14424: { // 遗祀玉珑
    defaults: { jade: 1 },
    apply({ a, b, toggle, add }) { if (toggle('jade', '后台超过 5 秒，增益仍在持续')) { add('hpPct', a); add('em', b); } },
    hints: { jade: '提高生命上限和精通，在场满 10 秒后失效' },
  },
  14425: { // 纯水流华
    defaults: { skill: 1 },
    apply({ a, b, c, field, all, skill }) {
      all(a * skill() + Math.min(c, b * field('cleared', '已清除的生命之契', 200000) / 1000));
    },
    hints: { cleared: '按清除的生命之契数值提高所有元素伤害，持续 15 秒', skill: '所有元素伤害提高，持续 15 秒' },
  },
  14426: { // 无垠蔚蓝之歌
    hints: { layers: '普攻或重击命中后提高普攻和重击伤害' },
    defaults: { layers: 3 },
    apply({ a, b, layers, extra }) {
      const n = layers('普攻或重击命中层数', 3);
      extra('normal', a * n);
      extra('charged', b * n);
    },
  },
  14427: { proc: { param: 1, stat: 'hp' } }, // 苍纹角杯
  14430: { // 乘浪的回旋
    defaults: { skill: 1 },
    apply({ needs, notes, a, b, c, add, skill, countElement }) {
      if (!skill()) return;
      needs.elements = true;
      const count = countElement('水');
      notes.push('含自身共 ' + count + ' 位水元素角色');
      add('hpPct', a + Math.min(c, count * b));
    },
    party: 'hydro',
    hints: { skill: '提高生命上限，队中有水元素角色时加成更高' },
  },
  14431: { // 木棉之环
    defaults: { skill: 1 },
    apply({ a, b, extra, hp, skill }) { extra('normal', skill() * Math.min(b, hp() * a / 1000)); },
    hints: { skill: '按生命上限提高普攻伤害，持续 10 秒' },
  },
  14432: { // 天光的纺琴
    defaults: { skill: 1 },
    apply({ a, add, skill }) { add('em', a * skill()); },
    hints: { skill: '元素精通提高，持续 20 秒' },
  },
  14433: { // 乌髓孑灯
    lunar: { type: 'lunarBloom' },
    party: 'moon',
    apply: shared.lunar,
    exclusion: { fields: [], note: '满辉仅提高月绽放伤害，普通绽放增伤不受影响。' },
  },
  14434: { // 霜辰
    defaults: { charged: 1, skillHit: 1 },
    apply({ a, b, toggle, add, hit }) { add('em', a * toggle('charged', '重击已命中') + b * hit()); },
    hints: {
      charged: '精通提高 10 秒，可与战技命中的加成叠加',
      skillHit: '精通提高 10 秒，可与重击命中的加成叠加',
    },
  },
  14435: { // 群王局戏
    defaults: { skill: 1 },
    apply({ a, b, add, skill }) { if (skill()) { add('atkPct', a); add('em', b); } },
    hints: { skill: '提高攻击力和精通，重击命中可延长持续时间' },
  },
  14436: { // 寸心余响
    stellar: { type: 'all', defaults: { star: 1 } },
    defaults: { reaction: 1 },
    apply({ a, b, add, extra, reaction, star }) {
      add('em', a * reaction());
      extra('star', b * star());
    },
    exclusion: { fields: ['star'], note: '当前角色单人试算无星烁反应伤害。' },
    hints: { reaction: '元素精通提高，持续 12 秒', star: '星烁反应伤害提高，持续 12 秒' },
  },
  14437: { // 凝雪沉心
    display: { mode: 'starlight', external: '装备者自身' },
    stellar: { type: 'all', defaults: { starlight: 1 } },
    apply({ needs, notes, a, b, c, d, toggle, add, extra, countElement }) {
      needs.elements = true;
      const ice = countElement('冰'), lightning = countElement('雷');
      notes.push('含自身冰元素 ' + ice + ' 人，雷元素 ' + lightning + ' 人');
      if (toggle('starlight', '辉映·星烁已生效')) {
        add('em', (ice + lightning) * c); extra('star', (ice + lightning) * d);
      } else { add('em', ice * a); add('atkPct', lightning * b); }
    },
    party: 'cryoElectro',
    hints: { starlight: '冰、雷角色均改为提供元素精通' },
  },
  14501: { // 天空之卷
    apply({ a, all }) { all(a); },
    proc: { param: 2 },
  },
  14502: { // 四风原典
    hints: { layers: '在场每 4 秒提高所有元素伤害，退场清除' },
    defaults: { layers: 4 },
    apply({ a, layers, all, extra }) {
      extra('移动速度', 10);
      all(a * layers('在场增益层数', 4));
    },
    clearOnExit: ['layers'],
    fieldHint: '退场清除元素伤害加成层数',
  },
  14504: { // 尘世之锁
    hints: { layers: '命中后逐层提高攻击力，受护盾保护时加成翻倍' },
    defaults: { layers: 5 },
    apply: shared.shielded,
    shieldHint: '护盾下命中叠层的攻击力加成翻倍',
  },
  14505: { // 碧落之珑
    defaults: { jade: 1 },
    apply({ element, b, c, toggle, add, hp }) {
      add(element, toggle('jade', '定土玉圭已生效') * Math.min(c, hp() * b / 1000));
    },
    hints: { jade: '施放爆发或创造护盾后，按生命上限提高元素伤害' },
  },
  14506: { // 不灭月华
    apply({ a, b, add, persistent }) {
      add('healing', a);
      persistent('normalHp', b);
    },
  },
  14509: { // 神乐之真意
    hints: { layers: '施放战技后提高战技伤害，满层提高所有元素伤害' },
    stellar: { type: 'starSuperconduct' },
    defaults: { layers: 3 },
    apply({ a, b, c, layers, all, extra }) {
      const n = layers('神乐舞', 3);
      extra('skill', a * n);
      extra('starSuperconduct', b * n);
      if (n === 3) all(c);
    },
  },
  14511: { // 千夜浮梦
    otherStat: 'element',
    apply({ element, needs, notes, a, b, add, party, useTeam }) {
      needs.elements = true;
      const { same, other } = useTeam ? party : { same: 0, other: 0 };
      add('em', a * same);
      add(element, b * other);
      notes.push('同元素队友 ' + same + ' 人，异元素队友 ' + other + ' 人');
    },
    party: 'sameOther',
  },
  14512: { // 图莱杜拉的回忆
    hints: { seconds: '每秒提高普攻伤害，退场或再次施放战技时重置', hits: '每 0.3 秒至多计 1 次，与时间增益共用上限' },
    defaults: { seconds: 2, hits: 5 },
    apply({ a, b, c, d, field, extra }) {
      extra('普攻速度', a);
      extra('normal', Math.min(d, b * field('seconds', '战技后经过时间', 14, undefined, '秒') + c * field('hits', '期间普攻命中次数', 5, undefined, '次')));
    },
    clearOnExit: ['seconds', 'hits'],
    fieldHint: '退场清除普通攻击加成',
  },
  14513: { // 金流监督
    defaults: ({ id, value }) => ({ layers: id === '10000087' || id === '10000086' && value('sentence') ? 3 : 0 }),
    hints: { layers: '生命值变化时提高普攻和重击伤害，最多 3 层' },
    stellar: { type: 'starSuperconduct' },
    apply({ a, b, c, d, e, layers, add, extra }) {
      const n = layers('生命值变化层数', 3);
      add('atkPct', a);
      extra('normal', b * n);
      extra('charged', c * n);
      extra('starSuperconduct', d * n);
      if (n === 3) extra('攻击速度', e);
    },
  },
  14514: { // 万世流涌大典
    defaults: ({ id, value }) => ({ layers: id === '10000087' || id === '10000086' && value('sentence') ? 3 : 0 }),
    hints: { layers: '生命值变化时提高重击伤害，最多 3 层' },
    apply({ a, b, layers, add, extra }) {
      add('hpPct', a);
      extra('charged', b * layers('生命值变化层数', 3));
    },
  },
  14515: { // 鹤鸣余音
    defaults: { plunge: 1 },
    apply({ a, toggle, extra }) { extra('plunge', a * toggle('plunge', '下落攻击已命中')); },
    hints: { plunge: '下落攻击伤害提高，持续 20 秒' },
  },
  14516: { // 冲浪时光
    hints: { layers: '施放战技获得 4 层，普攻命中减 1 层，蒸发时加 1 层' },
    defaults: { layers: 4 },
    apply({ a, b, layers, add, extra }) {
      add('hpPct', a);
      extra('normal', b * layers('炽夏层数', 4));
    },
  },
  14517: { // 祭星者之望
    defaults: ({ id }) => ({ mirror: +['10000082','10000107','10000108','10000131'].includes(id) }),
    apply({ a, b, toggle, add, extra }) {
      add('em', a);
      extra('active', b * toggle('mirror', '照夜之镜已生效'));
    },
    fieldHint: '后台不享受照夜之镜的场上增伤',
    hints: { mirror: '创造护盾后提高场上角色的伤害，持续 15 秒' },
  },
  14518: { // 寝正月初晴
    defaults: ({ id, value }) => ({ skillHit: 1, swirl: +(id === '10000109' && !!value('dream')), burstHit: +(id === '10000109') }),
    apply({ a, b, c, toggle, add, hit }) {
      add('em', a * toggle('swirl', '已触发扩散或星扩散') + b * hit() + c * toggle('burstHit', '爆发已命中'));
    },
    hints: {
      burstHit: '元素精通提高，持续 30 秒',
      skillHit: '元素精通提高，持续 9 秒',
      swirl: '元素精通提高，持续 6 秒',
    },
  },
  14519: { // 溢彩心念
    defaults: { plunge: 1, cast: 1 },
    apply({ a, b, c, toggle, add, extra }) {
      add('atkPct', a);
      extra('plungeCd', b * toggle('plunge', '初霞之彩已生效') + c * toggle('cast', '苍暮之辉已生效'));
    },
    hints: {
      cast: '施放战技或爆发后提高下落攻击暴击伤害',
      plunge: '下落攻击时提高下落攻击暴击伤害',
    },
  },
  14520: { // 纺夜天镜
    lunar: { type: 'lunarBloom', defaults: { moon: 1 } },
    defaults: ({ id, value, build }) => ({ north: Number(id !== '10000108' || build.ascension >= 1 && value('shieldElement', 0) === 2) }),
    apply({ actor, ascension, a, b, c, d, e, toggle, add, extra }) {
      // Shark bites count as normal attacks. Lan Yan can deal Hydro skill
      // damage through her shield conversion. The party trigger is independent.
      const qualified = actor.element === '草' || actor.element === '水' && actor.id !== '10000102' ||
        actor.id === '10000108' && ascension >= 1;
      const north = qualified ? toggle('north', '终北圣言已生效') : 0;
      const moon = toggle('moon', '朔月诗篇已生效');
      add('em', a * north + b * moon);
      if (north && moon) { extra('bloom', c); extra('cores', d); extra('lunarBloom', e); }
    },
    hints: {
      moon: '月绽放后提高精通，两个效果同时生效可强化绽放类反应',
      north: '战技造成水伤或草伤后提高精通，持续 4.5 秒',
    },
  },
  14521: { // 真语秘匣
    display: { statOwner: { em: 'skill', cd: 'lunar' } },
    lunar: { type: 'lunarBloom', defaults: { lunar: 1 } },
    defaults: { skill: 1 },
    apply({ a, b, c, toggle, add, skill }) {
      add('cr', a);
      const first = skill(), second = toggle('lunar', '已造成月绽放伤害');
      const factor = first && second ? 1.5 : 1;
      add('em', b * first * factor);
      add('cd', c * second * factor);
    },
    hints: {
      lunar: '提高暴击伤害，与战技增益同时生效时效果提高 50%',
      skill: '提高元素精通，与月绽放增益同时生效时效果提高 50%',
    },
  },
  14522: { // 帷间夜曲
    lunar: { type: 'all', defaults: { lunar: 1 } },
    apply({ a, c, d, toggle, add, extra }) {
      add('hpPct', a);
      // The second refinement value restores energy. HP and CRIT DMG are the third and fourth.
      if (toggle('lunar', '丰饶海的神酒已生效')) { add('hpPct', c); extra('lunarCd', d); }
    },
    hints: { lunar: '触发月曜反应或造成月曜伤害后提高生命上限' },
  },
  14523: { // 尘光七谕
    defaults: ({ id }) => ({ light: +['10000082','10000107','10000108','10000131'].includes(id) }),
    apply({ a, b, c, toggle, add, extra, atk, hex }) {
      add('atkPct', a);
      if (toggle('light', '先导之光已生效')) {
        const buff = Math.min(c, atk() * b / 1000);
        extra('active', buff);
        if (hex()) extra('backstageHex', buff * .5);
      }
    },
    fieldHint: '后台不享受先导之光的场上增伤',
    exclusion: { fields: ['hex'], unlessWitch: true, note: '先导之光的后台伤害加成仅适用于魔导角色。' },
    hints: {
      light: '创造护盾后，按攻击力提高场上角色的伤害',
      hex: '后台魔导角色也可获得先导之光一半的增伤',
    },
  },
  14524: { // 漩流颂歌
    defaults: ({ id, value }) => ({ layers: id === '10000140' ? value('heals', 3) :
      ['10000014','10000054','10000082'].includes(id) ? 3 : 0 }),
    apply({ a, b, c, d, toggle, layers, add, hp, backstage }) {
      add('healing', a);
      const n = layers('告真的蜜酿', 3);
      const factor = n * (1 + .75 * toggle('freeze', '队伍触发冻结或星扩散'));
      add('hpPct', b * factor);
      if (!backstage()) add('atkPct', factor * Math.min(d, Math.max(0, hp() - 40000) * c / 1000));
    },
    fieldHint: '后台失去生命转攻击加成',
    hints: { layers: '进行治疗后提高生命上限，超过 4 万的部分转为场上攻击力', freeze: '蜜酿的生命和攻击力加成提高 75%，持续 5 秒' },
  },
  14525: { // 秘星典谕
    stellar: { type: 'starSuperconduct', defaults: { star: 1 } },
    defaults: { skill: 1, layers: 3 },
    apply({ a, b, c, d, toggle, layers, add, extra, skill }) {
      add('cd', a);
      if (skill()) {
        const n = layers('炬中法度', 3);
        add('em', b + n * c); extra('starSuperconductCd', n * d * toggle('star', '辉映·星超导已生效'));
      }
    },
    exclusion: { fields: ['star'], note: '当前角色单人试算无星超导伤害。' },
    hints: { layers: '战技持续期间，触发元素反应叠加元素精通', skill: '提高元素精通，并可叠加炬中法度', star: '每层炬中法度额外提高星超导的暴击伤害' },
  },
}

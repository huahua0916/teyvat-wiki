import type { WeaponRule } from './schema.ts'
import { daybreakLevel } from './daybreak.ts'
import * as shared from './shared.ts'

export const bows: Record<number, WeaponRule> = {
  15101: { inactive: 'noPassive' }, // 猎弓
  15201: { inactive: 'noPassive' }, // 历练的猎弓
  15301: { // 鸦羽弓
    apply: shared.hydroPyro,
    aura: ['hydro', 'pyro'],
  },
  15302: { // 神射手之誓
    // Yelan already owns the switch. Tighnari, Lyney and Sethos have
    // another directly aimed shot after the first charge level.
    weakspot: { actorControl: '10000060', secondCharge: ['10000069', '10000084', '10000097'] },
    apply({ a, toggle, extra }) { extra('weak', a * toggle('weak', '命中要害')); },
    hints: { weak: '瞄准箭命中要害时必定暴击并增伤，附加攻击单独判定' },
  },
  15303: { inactive: 'utility' }, // 反曲弓
  15304: { // 弹弓
    hints: { close: '0.3 秒内命中提高普攻和重击伤害，超时则降低' },
    defaults: { close: 1 },
    apply({ isLoadout, a, toggle, select, extra }) {
      const close = isLoadout ? select('close', '箭矢命中时间', ['超过 0.3 秒', '0.3 秒内']) : toggle('close', '箭矢在 0.3 秒内命中');
      extra('normalCharged', close ? a : -10);
    },
  },
  15305: { // 信使
    proc: { param: 1, forceCrit: true, when: ({ character, scene }) =>
      character.id !== '10000060' || !!scene.values['actor.weakspot'] },
  },
  15401: { inactive: 'utility' }, // 西风猎弓
  15402: { apply({ a, persistent }) { persistent('skills', a); } }, // 绝弦
  15403: { inactive: 'utility' }, // 祭礼弓
  15404: { apply: shared.royal, hints: { layers: '命中后逐层提高暴击率，暴击后清除' } }, // 宗室长弓
  15405: { // 弓藏
    apply({ a, persistent }) {
      persistent('normal', a);
      persistent('charged', -10);
    },
  },
  15406: { // 试作澹月
    defaults: ({ scene, id }) => ({ crescent: +(id === '10000060' && !!scene.values['actor.weakspot']) }),
    apply({ a, toggle, add, extra }) {
      if (toggle('crescent', '重击已命中要害')) { add('atkPct', a); extra('移动速度', 10); }
    },
    hints: { crescent: '攻击力提高，持续 10 秒' },
  },
  15407: { // 钢轮弓
    hints: { layers: '普攻或重击命中后提高攻击力和普攻速度' },
    defaults: { layers: 4 },
    apply({ a, b, layers, add, extra }) {
      const n = layers('普攻或重击命中层数', 4);
      add('atkPct', a * n);
      extra('普攻速度', b * n);
    },
  },
  15408: { apply: shared.blackcliff, hints: { layers: '击败敌人后提高攻击力，最多 3 层' } }, // 黑岩战弓
  15409: { proc: { param: 1 } }, // 苍翠猎弓
  15410: { // 暗巷猎手
    hints: { layers: '处于后台时逐层增伤，登场后逐层失去' },
    defaults: { layers: 10 },
    apply({ a, b, layers, extra }) { extra('all', Math.min(b, a * layers('后台增伤层数', 10))); },
  },
  15411: { // 落霞
    hints: { twilight: '攻击命中后切换至下一状态，每 7 秒至多切换一次' },
    apply({ tier, select, extra }) { extra('all', tier(1 + select('twilight', '当前状态', ['夕暮', '流霞', '朝晖']))); },
  },
  15412: { // 幽夜华尔兹
    defaults: { normal: 1, skillHit: 1 },
    apply({ a, b, toggle, extra, hit }) {
      extra('skill', a * toggle('normal', '普攻已命中'));
      extra('normal', b * hit());
    },
    hints: {
      normal: '元素战技伤害提高，持续 5 秒',
      skillHit: '普攻伤害提高，持续 5 秒',
    },
  },
  15413: { // 风花之颂
    defaults: { skill: 1 },
    apply: shared.skillStat,
    hints: { skill: '攻击力提高，持续 6 秒' },
  },
  15414: { // 破魔之弓
    defaults: { energy: 1 },
    apply({ a, b, toggle, persistent }) {
      const factor = 1 + toggle('energy', '元素能量全满');
      persistent('normal', factor * a);
      persistent('charged', factor * b);
    },
    hints: { energy: '武器提供的普攻和重击增伤翻倍' },
  },
  15415: { // 掠食者
    accountKey: id => id === '10000062' ? 'platform' : undefined,
    apply({ actor, a, toggle, layers, add, extra }) {
      if (toggle('platform', '在 PlayStation 平台使用')) {
        if (actor.id === '10000062') add('atk', 66);
        extra('normalCharged', a * layers('冰伤命中层数', 2));
      }
    },
    hints: { layers: '仅在指定平台生效，冰伤命中后强化普攻和重击', platform: '冰伤命中后提高普攻和重击伤害，最多 2 层' },
  },
  15416: { // 曚云之月
    apply: shared.wavewalker,
    party: 'totalEnergy',
  },
  15417: { // 王下近侍
    clearInNeutral: true,
    defaults: { squire: 1 },
    apply({ a, toggle, add }) { add('em', a * toggle('squire', '森林教诲已生效')); },
    clearOnExit: ['squire'],
    fieldHint: '退场结束森林教诲',
    hints: { squire: '提高元素精通，退场时失效' },
    proc: { param: 2 },
  },
  15418: { proc: { param: 1 } }, // 竭泽
  15419: { // 鹮穿之喙
    hints: { layers: '重击命中后提高元素精通' },
    defaults: { layers: 2 },
    apply({ a, layers, add }) { add('em', a * layers('重击命中层数', 2)); },
  },
  15424: { // 烈阳之嗣
    defaults: { sun: 1 },
    apply({ b, toggle, extra }) { extra('charged', b * toggle('sun', '目标已有灼心')); },
    hints: { sun: '对灼心目标的重击伤害提高，持续 10 秒' },
    proc: { param: 1 },
  },
  15425: { // 静谧之曲
    apply({ a, toggle, extra }) { extra('all', a * toggle('heal', '已受到治疗')); },
    hints: { heal: '伤害提高 8 秒，后台也能触发' },
  },
  15426: { // 筑云
    hints: { layers: '元素能量减少时提高元素精通，最多 2 层' },
    defaults: { layers: 1 },
    apply({ a, layers, add }) { add('em', a * layers('元素能量减少层数', 2)); },
  },
  15427: { apply: shared.unity, hints: { layers: '治疗或受治疗获得标记，消耗后提高攻击力和元素伤害' } }, // 测距规
  15430: { // 缀花之翎
    hints: { layers: '瞄准时每 0.5 秒叠 1 层，提高重击伤害' },
    defaults: { layers: 6 },
    apply({ a, layers, extra }) { extra('charged', a * layers('瞄准增伤层数', 6)); },
  },
  15431: { // 碎链
    apply: shared.partyBow,
    party: 'chain',
  },
  15432: { proc: { param: 1, stat: 'hp' } }, // 冷寂迸音
  15433: { // 罗网勾针
    defaults: { reaction: 1 },
    apply: shared.gleam,
    party: 'moon',
    hints: { reaction: '元素精通提高 12 秒，满辉时加成翻倍' },
  },
  15434: { // 虹蛇的雨弦
    defaults: ({ scene, id }) => ({ rainbow: +(id === '10000060' && scene.values['actor.dice'] !== 0) }),
    apply({ a, toggle, add }) { add('atkPct', a * toggle('rainbow', '后台攻击已命中')); },
    hints: { rainbow: '攻击力提高，持续 8 秒' },
  },
  15435: { // 悬黎千钧
    otherStat: 'atkPct',
    apply: shared.partyBow,
    party: 'sameOther',
  },
  15436: { // 霜雪誓约
    defaults: { skill: 1 },
    apply: shared.skillStat,
    hints: { skill: '元素精通提高，持续 12 秒' },
  },
  15437: { // 柔风游弦
    stellar: { type: 'all', defaults: { venom: 1 } },
    hints: { venom: '圣咏叠至 3 层后，星烁反应伤害提高 12 秒' },
    apply({ a, b, toggle, add, extra }) {
      add('er', a);
      extra('star', b * toggle('venom', '蛇信的死毒已生效'));
    },
    exclusion: { fields: ['venom'], note: '蛇信的死毒仅提高星烁伤害，当前角色单人试算无此伤害。' },
  },
  15501: { // 天空之翼
    apply({ a, add }) { add('cd', a); },
    proc: { percent: 125 },
  },
  15502: { // 阿莫斯之弓
    hints: { layers: '按箭矢飞行时间提高普攻与重击伤害，最多 5 层' },
    defaults: { layers: 5 },
    apply({ a, b, layers, persistent }) { persistent('normalCharged', a + b * layers('箭矢飞行层数', 5)); },
  },
  15503: { // 终末嗟叹之诗
    defaults: { elegy: 1 },
    apply({ a, b, c, toggle, add }) {
      const song = toggle('elegy', '别离之歌已生效');
      add('em', a + b * song);
      add('atkPct', c * song);
    },
    hints: { elegy: '消耗 4 枚追思之符，全队精通和攻击力提高 12 秒' },
  },
  15507: { // 冬极白星
    hints: { layers: '普攻、重击、战技、爆发命中分别叠加攻击力' },
    defaults: { layers: 4 },
    apply({ a, tier, layers, add, persistent }) {
      persistent('skills', a);
      add('atkPct', tier(layers('白夜极星', 4), 1));
    },
  },
  15508: { // 若水
    defaults: { aqua: 1 },
    apply({ a, b, toggle, add, extra }) {
      add('hpPct', a);
      extra('all', b * toggle('aqua', '附近存在敌人'));
    },
    hints: { aqua: '提高造成的伤害，后台同样生效' },
  },
  15509: { // 飞雷之弦振
    hints: { layers: '普攻造成伤害、施放战技、能量未满各提供 1 层' },
    defaults: { layers: 3 },
    apply({ a, tier, layers, add, extra }) {
      add('atkPct', a);
      extra('normal', tier(layers('飞雷之巴印', 3), 1));
    },
  },
  15511: { // 猎人之径
    defaults: { hunt: 1 },
    apply({ a, b, toggle, all, extra }) {
      all(a);
      extra('chargedEm', b * toggle('hunt', '无休止的狩猎已生效'));
    },
    hints: { hunt: '重击命中后按精通强化后续重击，最多 12 次或 10 秒' },
  },
  15512: { // 最初的大魔术
    apply: shared.partyBow,
    party: 'magicHand',
  },
  15513: { // 白雨心弦
    defaults: ({ id }) => ({ layers: id === '10000095' ? 3 : 1 }),
    apply({ d, tier, toggle, layers, add, extra }) {
      const n = layers('疗护层数', 3);
      add('hpPct', tier(n));
      if (n === 3 || toggle('grace', '失去满层疗护未满 4 秒')) extra('burstCr', d);
    },
    hints: { layers: '施放战技、生命之契增加、治疗各叠 1 层，满层提高爆发暴击率', grace: '保留满层时的元素爆发暴击率加成' },
  },
  15514: { // 星鹫赤羽
    defaults: ({ character, hasAura }) => ({ swirl: Number(character.element === '风' &&
      ['pyro', 'hydro', 'electro', 'cryo'].some(hasAura)) }),
    apply: shared.partyBow,
    party: 'vulture',
    hints: { swirl: '扩散或星扩散后提高攻击力，持续 12 秒' },
  },
  15515: { // 黎明破晓之史
    hints: {
      normal: '普攻增伤每秒降低 1 档，最多 6 档',
      skill: '战技增伤每秒降低 1 档，最多 6 档',
      burst: '爆发增伤每秒降低 1 档，最多 6 档',
      dayHit: '通常只提升对应攻击 1 档，最多 6 档',
      hex: '命中后改为普攻、战技和爆发各提升 2 档',
    },
    defaults: { normal: 6, skill: 6, burst: 6, dayHit: 0, hex: 0 },
    apply({ b, field, select, trial, hex, extra }) {
      const kinds = ['normal', 'skill', 'burst'] as const
      const tiers = kinds.map((kind, i) =>
        field(kind, (trial ? '命中前' : '') + ['普攻', '战技', '爆发'][i] + '增伤档数', 6, undefined, '档'))
      const hit = trial ? select('dayHit', '上一次命中的攻击', ['无', '普通攻击', '元素战技', '元素爆发']) : 0
      const empowered = trial ? hex() : 0
      kinds.forEach((kind, i) => extra(kind, b * daybreakLevel(tiers[i]!, i + 1, hit, empowered)))
    },
  },
  15516: { // 霜结的誓金枝
    lunar: { type: 'lunarCrystallize' },
    defaults: ({ character }) => ({ favor: Number(character.element === '岩') }),
    apply({ actor, a, b, c, toggle, add, extra }) {
      add('defPct', a);
      if (actor.element === '岩' && toggle('favor', '霜妖精的报恩已生效')) { add('geo', b); extra('lunarCrystallize', c); }
    },
    hints: { favor: '岩元素伤害提高，持续 6 秒' },
  },
  15517: { // 银昼
    stellar: { type: 'all' },
    defaults: { cast: 1 },
    apply({ a, b, add, extra, cast }) { if (cast()) { add('atkPct', a); extra('starCd', b); } },
    hints: { cast: '提高攻击力，触发星烁可延长持续时间' },
  },
}

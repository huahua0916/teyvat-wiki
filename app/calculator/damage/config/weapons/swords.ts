import type { WeaponRule } from './schema.ts'
import * as shared from './shared.ts'
import { travelerElements } from '../../../equipment-party.ts'

export const swords: Record<number, WeaponRule> = {
  11101: { inactive: 'noPassive' }, // 无锋剑
  11201: { inactive: 'noPassive' }, // 银剑
  11301: { // 冷刃
    apply({ a, extra, affected }) { extra('target', a * affected('水或冰')); },
    aura: ['hydro', 'cryo'],
  },
  11302: { // 黎明神剑
    hpCheck: hp => ({ healthy: Number(hp > 90) }),
    defaults: { healthy: 1 },
    apply({ a, toggle, add }) { add('cr', a * toggle('healthy', '生命值高于 90%')); },
    hints: { healthy: '提高暴击率，正好 90% 时不触发' },
  },
  11303: { inactive: 'utility' }, // 旅行剑
  11304: { // 暗铁剑
    defaults: ({ hasAura }) => ({ reaction: +hasAura('electro') }),
    apply({ a, toggle, add }) { add('atkPct', a * toggle('reaction', '已触发指定的雷元素反应')); },
    hints: { reaction: '攻击力提高，持续 12 秒' },
  },
  11305: { proc: { param: 1 } }, // 吃虎鱼刀
  11306: { // 飞天御剑
    defaults: { burst: 1 },
    apply({ a, add, extra, burst }) {
      const active = burst();
      add('atkPct', a * active);
      extra('移动速度', a * active);
    },
    hints: { burst: '攻击力提高，持续 15 秒' },
  },
  11401: { inactive: 'utility' }, // 西风剑
  11402: { proc: { param: 1 } }, // 笛剑
  11403: { inactive: 'utility' }, // 祭礼剑
  11404: { apply: shared.royal, hints: { layers: '命中后逐层提高暴击率，暴击后清除' } }, // 宗室长剑
  11405: { // 匣里龙吟
    apply: shared.pyroElectro,
    aura: ['pyro', 'electro'],
  },
  11406: { // 试作斩岩
    hints: { layers: '普攻或重击命中后提高攻击力和防御力' },
    defaults: { layers: 4 },
    apply: shared.whiteblind,
  },
  11407: { // 铁蜂刺
    hints: { layers: '造成元素伤害后提高伤害，最多 2 层' },
    defaults: { layers: 2 },
    apply({ a, layers, extra }) { extra('all', a * layers('造成元素伤害层数', 2)); },
  },
  11408: { apply: shared.blackcliff, hints: { layers: '击败敌人后提高攻击力，最多 3 层' } }, // 黑岩长剑
  11409: { apply({ a, persistent }) { persistent('normalCharged', a); } }, // 黑剑
  11410: { // 暗巷闪光
    defaults: { unhurt: 1 },
    apply({ isLoadout, a, toggle, extra }) {
      const active = isLoadout ? toggle('unhurt', '最近 5 秒内未受到伤害') : 1 - toggle('hurt', '最近 5 秒内受到伤害');
      extra('all', a * active);
    },
    hints: { unhurt: '提高伤害，受伤后失效 5 秒' },
  },
  11412: { // 降临之剑
    accountKey: () => 'platform',
    apply({ traveler, notes, c, toggle, add }) {
      if (traveler) add('atk', c * toggle('platform', '在 PlayStation 平台使用'));
      else notes.push('仅旅行者获得攻击力加成');
    },
    hints: { platform: '普攻或重击命中时有几率追加范围伤害' },
    proc: { param: 2, when: ({ values }) => !!values.platform },
  },
  11413: { // 腐殖之剑
    apply({ a, b, persistent }) {
      persistent('skill', a);
      persistent('skillCr', b);
    },
  },
  11414: { inactive: 'utility' }, // 天目影打刀
  11415: { // 辰砂之纺锤
    defaults: { spindle: 1 },
    apply({ a, toggle, extra }) {
      extra('skillDef', a * toggle('spindle', '本次战技触发附加伤害'));
    },
    hints: { spindle: '按防御力提高战技伤害，每 1.5 秒最多触发一次' },
  },
  11416: { // 笼钓瓶一心
    defaults: { wind: 1 },
    apply({ b, toggle, add }) { add('atkPct', b * toggle('wind', '切落风已触发')); },
    hints: { wind: '攻击力提高，持续 8 秒' },
    proc: { param: 1 },
  },
  11417: { // 原木刀
    apply: shared.forest,
    hints: { leaf: '元素精通提高，持续 12 秒' },
  },
  11418: { apply({ a, add, stat }) { add('er', stat('em') * a); } }, // 西福斯的月光
  11419: { // 「一心传」名刀
    apply: shared.cursed,
    proc: { param: 1 },
  },
  11420: { // 「一心传」名刀
    apply: shared.cursed,
    proc: { param: 1 },
  },
  11421: { // 「一心传」名刀
    apply: shared.cursed,
    proc: { param: 1 },
  },
  11422: { // 东花坊时雨
    defaults: { mark: 1 },
    apply({ a, toggle, extra }) { extra('target', a * toggle('mark', '敌人处于纸伞作祟状态')); },
    hints: { mark: '对标记目标的伤害提高，持续 10 秒' },
  },
  11424: { // 狼牙
    hints: { skill: '战技命中后提高战技暴击率', burst: '爆发命中后提高爆发暴击率' },
    defaults: { skill: 2, burst: 4 },
    apply({ a, b, c, layers, extra, persistent }) {
      persistent('skills', a);
      extra('skillCr', b * layers('战技命中层数', 4, 'skill'));
      extra('burstCr', c * layers('爆发命中层数', 4, 'burst'));
    },
  },
  11425: { // 海渊终曲
    defaults: { skill: 1 },
    apply({ a, b, c, field, add, skill }) {
      add('atkPct', a * skill());
      add('atk', Math.min(c, b * field('cleared', '已清除的生命之契', 200000) / 100));
    },
    hints: { cleared: '按清除的生命之契数值提高攻击力，持续 15 秒', skill: '攻击力提高，持续 15 秒' },
  },
  11426: { // 灰河渡手
    defaults: { skill: 1 },
    apply({ a, b, add, persistent, skill }) {
      persistent('skillCr', a);
      add('er', b * skill());
    },
    hints: { skill: '元素充能效率提高，持续 5 秒' },
  },
  11427: { apply: shared.endurance, hints: { layers: '治疗或受治疗获得标记，施放战技或爆发后消耗并提高精通' } }, // 船坞长剑
  11428: { // 水仙十字之剑
    proc: { param: 1, when: ({ character: { id, element } }) =>
      !['10000083', '10000089', '10000098'].includes(id) &&
      !(['10000005', '10000007'].includes(id) && element === '水') },
  },
  11430: { // 弥坚骨
    defaults: { sprint: 1 },
    apply({ a, toggle, extra }) { extra('normalAtk', a * toggle('sprint', '冲刺后普攻强化生效')); },
    hints: { sprint: '按攻击力强化本次普攻，最多 18 次或 7 秒' },
  },
  11431: { // 息燧之笛
    defaults: { skill: 1 },
    apply: shared.defense,
    hints: { skill: '防御力提高，持续 15 秒' },
  },
  11432: { // 厄水之祸
    apply({ a, b, extra, shield }) { if (shield()) { extra('normalCharged', a); extra('normalChargedCr', b); } },
    shieldHint: '护盾下普攻与重击获得伤害和暴击率加成',
  },
  11433: { // 谧音吹哨
    defaults: { reaction: 1 },
    apply: shared.gleam,
    party: 'moon',
    hints: { reaction: '生命上限提高 12 秒，满辉时加成翻倍' },
  },
  11434: { // 织月者的曙色
    apply({ energy, a, b, c, persistent }) { persistent('burst', a + (energy <= 40 ? c : energy <= 60 ? b : 0)); },
  },
  11435: { // 熔猎异端之刃
    defaults: { skill: 1, progress: 100 },
    apply({ a, b, field, add, skill }) {
      if (skill()) add('atkPct', a + (b - a) * field('progress', '移动加成进度', 100, undefined, '%') / 100);
    },
    clearOnExit: ['skill'],
    fieldHint: '退场清除移动获得的攻击力加成',
    hints: { progress: '0% 对应最低攻击力加成，100% 对应最高加成', skill: '移动距离越远，攻击力加成越高' },
  },
  11436: { // 引火之源
    stellar: { type: 'all', defaults: { star: 1 } },
    defaults: { reaction: 1 },
    apply({ a, b, add, extra, reaction, star }) {
      add('atkPct', a * reaction());
      extra('star', b * star());
    },
    exclusion: { fields: ['star'], note: '当前角色单人试算无星烁反应伤害。' },
    hints: { reaction: '攻击力提高，持续 12 秒', star: '星烁反应伤害提高，持续 12 秒' },
  },
  11437: { // 新枝
    display: { mode: 'starlight' },
    stellar: { type: 'all', defaults: { starlight: 1 } },
    defaults: { layers: 3 },
    apply({ a, b, c, d, toggle, layers, add, extra }) {
      const n = layers('蓊郁层数', 3);
      if (toggle('starlight', '辉映·星烁已生效')) { add('atkPct', c * n); extra('star', d * n); }
      else { add('atkPct', a * n); add('em', b * n); }
    },
    hints: { layers: '施放战技后命中叠层，每秒至多 1 层', starlight: '每层蓊郁改为提高更多攻击力，不再提供精通' },
  },
  11438: { // 银釭
    hints: { layers: '施放战技后提高元素精通，每层持续 12 秒' },
    defaults: { layers: 2 },
    apply({ a, layers, add }) { add('em', a * layers('施放战技层数', 2)); },
  },
  11501: { // 风鹰剑
    apply({ a, add }) { add('atkPct', a); },
    proc: { param: 3 },
  },
  11502: { // 天空之刃
    defaults: { burst: 1 },
    apply({ a, b, c, add, extra, burst }) {
      add('cr', a);
      if (burst()) { extra('移动速度', b); extra('攻击速度', c); }
    },
    hints: { burst: '12 秒内普攻和重击命中时追加伤害' },
    proc: { param: 4, when: ({ values }) => !!values.burst },
  },
  11503: { // 苍古自由之誓
    defaults: { song: 1 },
    apply({ a, b, c, toggle, add, extra, persistent }) {
      persistent('all', a);
      if (toggle('song', '抗争之歌已生效')) { extra('attacks', b); add('atkPct', c); }
    },
    hints: { song: '提高攻击力及普攻、重击和下落攻击伤害，持续 12 秒' },
  },
  11504: { // 斫峰之刃
    hints: { layers: '命中后逐层提高攻击力，受护盾保护时加成翻倍' },
    defaults: { layers: 5 },
    apply: shared.shielded,
    shieldHint: '护盾下命中叠层的攻击力加成翻倍',
  },
  11505: { // 磐岩结绿
    apply({ a, b, add, convertAtk, hp }) {
      add('hpPct', a);
      convertAtk(hp() * b / 100);
    },
  },
  11509: { // 雾切之回光
    hints: { layers: '普攻造成元素伤害、施放爆发、能量未满各提供 1 层' },
    defaults: ({ elementalNormal }) => ({ layers: elementalNormal ? 3 : 2 }),
    apply({ element, a, tier, layers, add, all }) {
      all(a);
      add(element, tier(layers('雾切之巴印', 3), 1));
    },
  },
  11510: { // 波乱月白经津
    hints: { layers: '队友施放战技获得波穗，自身施放战技消耗并强化普攻' },
    apply({ a, b, layers, all, extra }) {
      all(a);
      extra('normal', b * layers('消耗的波穗', 2));
    },
  },
  11511: { // 圣显之钥
    hints: { layers: '战技命中后按生命上限提高精通，满层额外提高精通' },
    convertsEm: true,
    defaults: { layers: 3 },
    apply({ a, b, c, layers, add, hp }) {
      const n = layers('宏大诗篇', 3);
      add('hpPct', a);
      add('em', hp() * (n * b + (n === 3 ? c : 0)) / 100);
    },
  },
  11512: { // 裁叶萃光
    defaults: ({ elementalNormal }) => ({ leaf: +elementalNormal }),
    apply({ a, b, toggle, add, extra }) {
      add('cr', a);
      extra('normalSkillEm', b * toggle('leaf', '裁叶已生效'));
    },
    hints: { leaf: '元素普攻命中后按精通强化普攻和战技，合用 28 次或 12 秒' },
  },
  11513: { // 静水流涌之辉
    defaults: ({ id, value }) => ({ self: id === '10000089' && !value('arkhe', 0) && value('members', 4) ? 3 : 0 }),
    hints: { self: '每次自身生命值变化提高战技伤害，持续 6 秒', teammates: '每次队友生命值变化提高自身生命上限，持续 6 秒' },
    apply({ a, b, layers, add, extra }) {
      extra('skill', a * layers('自身生命值变化', 3, 'self'));
      add('hpPct', b * layers('队友生命值变化', 2, 'teammates'));
    },
  },
  11514: { // 有乐御簾切
    defaults: ({ character }) => ({ geo: +(character.element === '岩') }),
    apply({ a, b, c, toggle, add, persistent }) {
      const factor = 1 + toggle('geo', '队伍角色在场上造成岩伤');
      add('defPct', c);
      persistent('normal', a * factor);
      persistent('skill', b * factor);
    },
    hints: { geo: '普攻和战技的武器增伤翻倍，持续 15 秒' },
  },
  11515: { // 赦罪
    defaults: ({ id, value }) => ({ layers: id === '10000098' && value('bond', 100) ? 3 : 0 }),
    hints: { layers: '生命之契增加时提高伤害，最多 3 层' },
    apply({ a, b, layers, add, extra }) {
      add('cd', a);
      extra('all', b * layers('生命之契增加层数', 3));
    },
  },
  11516: { // 岩峰巡歌
    hints: { layers: '攻击命中后提高防御和元素伤害，满层按防御力追加增伤' },
    defaults: { layers: 2 },
    apply({ a, b, c, d, layers, add, all, def }) {
      const n = layers('荣花之歌', 2);
      add('defPct', n * a);
      all(n * b + (n === 2 ? Math.min(d, def() * c / 1000) : 0));
    },
  },
  11517: { // 苍耀
    defaults: ({ id }) => ({ cast: 1, empty: +(id === '10000114') }),
    apply({ a, b, c, toggle, add }) {
      // Retain the saved key, but only elemental skill casts activate this effect.
      if (toggle('cast', '已施放元素战技')) {
        add('atkPct', a);
        if (toggle('empty', '元素能量为 0')) { add('atkPct', b); add('cd', c); }
      }
    },
    hints: {
      cast: '施放战技后提高攻击力，持续 12 秒',
      empty: '额外提高攻击力和暴击伤害',
    },
  },
  11518: { // 黑蚀
    defaults: { blade: 1 },
    apply({ a, b, toggle, add, persistent, hex }) {
      persistent('burstCd', a);
      if (toggle('blade', '白昼之刃已生效')) add('atkPct', b * (1 + hex() * .75));
    },
    hints: {
      blade: '爆发命中后提高攻击力，持续 3 秒',
      hex: '队伍激活魔导·秘仪后，白昼之刃的攻击力加成提高 75%',
    },
  },
  11519: { // 朏魄含光
    lunar: { type: 'lunarCrystallize', defaults: { skill: 1 } },
    hints: { skill: '月结晶伤害提高，持续 5 秒' },
    apply({ a, b, add, extra, skill }) {
      add('defPct', a);
      extra('lunarCrystallize', b * skill());
    },
    exclusion: { fields: ['skill'], note: '当前角色单人试算无月结晶伤害。' },
  },
  11520: { // 白湖冬羽
    hints: { layers: '战技命中后提高攻击力，满层额外提高星烁暴伤' },
    stellar: { type: 'all', defaults: { layers: 3 } },
    defaults: ({ build, scene, id }) => ({ layers: id === '10000047' && (build.constellation >= 1 || scene.values['actor.hold'] === 0) ? 2 : 1 }),
    apply({ a, b, layers, add, extra }) {
      const n = layers('湖色的哀告', 3);
      add('atkPct', a * n);
      if (n === 3) extra('starCd', b);
    },
  },
  11521: { // 星锋剑
    defaults: { hit: 1, visited: 6 },
    hints: {
      hit: '旅行者命中敌人后提高攻击力，持续 8 秒',
      visited: '当前元素已计入，每多一种元素提高 6% 暴击伤害',
    },
    apply({ actor, input, refinement, traveler, notes, a, toggle, add, trial, field }) {
      if (traveler) {
        if (refinement >= 2) {
          const visited = trial ? 1 + field('visited', '额外共鸣元素种类', 6, undefined, '种')
            : travelerElements(input, actor.element).length
          add('cd', 6 * visited);
        }
        add('atkPct', a * toggle('hit', '已命中敌人'));
      } else notes.push('仅旅行者可触发');
    },
  },
  11522: { // 蝶变
    // A previous loadout format recorded only the last selected wind.
    restore(saved) {
      if (saved.wind === undefined) return saved
      const { wind, ...current } = saved
      const field = ['loyalty', 'defiance', 'harvest'][wind - 1]
      if (field) current[field] = 1
      return current
    },
    clearInNeutral: true,
    stellar: { type: 'starSwirl', defaults: { defiance: 1 }, hide: ['harvest'] },
    defaults: { loyalty: 1 },
    apply({ notes, a, b, c, toggle, add, extra }) {
      add('cd', a * toggle('loyalty', '忠忱之风 · 暴击伤害（10 秒）'));
      extra('starSwirl', b * toggle('defiance', '叛弃之风 · 星扩散伤害（10 秒）'));
      if (toggle('harvest', '丰获之风 · 本次回能')) {
        notes.push('恢复 ' + c + ' 点元素能量，每 4 秒至多一次');
      }
    },
    clearOnExit: ['loyalty', 'defiance', 'harvest'],
    fieldHint: '退场清除风的加成',
    exclusion: { fields: ['defiance', 'harvest'], note: '当前角色单人试算无星扩散伤害。丰获之风仅恢复元素能量。' },
    hints: { loyalty: '施放战技或爆发轮换效果，退场时清除', defiance: '星扩散反应伤害提高，退场时清除' },
  },
}

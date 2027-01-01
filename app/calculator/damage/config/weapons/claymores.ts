import type { WeaponRule } from './schema.ts'
import * as shared from './shared.ts'

export const claymores: Record<number, WeaponRule> = {
  12101: { inactive: 'noPassive' }, // 训练大剑
  12201: { inactive: 'noPassive' }, // 佣兵重剑
  12301: { // 铁影阔剑
    hpCheck: (hp, rank) => ({ low: Number(hp < rank.values[0]!) }),
    defaults: { low: 1 },
    apply({ a, b, toggle, extra }) { extra('charged', b * toggle('low', '生命值低于 ' + a + '%')); },
    hints: { low: '提高重击伤害，普攻不受影响' },
  },
  12302: { // 沐浴龙血的剑
    apply: shared.pyroElectro,
    aura: ['pyro', 'electro'],
  },
  12303: { inactive: 'utility' }, // 白铁大剑
  12305: { proc: { param: 1 } }, // 以理服人
  12306: { // 飞天大御剑
    hints: { layers: '普攻或重击命中后提高攻击力，最多 4 层' },
    defaults: { layers: 4 },
    apply({ a, layers, add }) { add('atkPct', a * layers('普攻或重击命中层数', 4)); },
  },
  12401: { inactive: 'utility' }, // 西风大剑
  12402: { // 钟剑
    apply({ c, extra, shield }) { extra('all', c * shield()); },
    shieldHint: '护盾下获得伤害加成',
  },
  12403: { inactive: 'utility' }, // 祭礼大剑
  12404: { apply: shared.royal, hints: { layers: '命中后逐层提高暴击率，暴击后清除' } }, // 宗室大剑
  12405: { // 雨裁
    apply: shared.hydroElectro,
    aura: ['hydro', 'electro'],
  },
  12406: { proc: { param: 1 } }, // 试作古华
  12407: { // 白影剑
    hints: { layers: '普攻或重击命中后提高攻击力和防御力' },
    defaults: { layers: 4 },
    apply: shared.whiteblind,
  },
  12408: { apply: shared.blackcliff, hints: { layers: '击败敌人后提高攻击力，最多 3 层' } }, // 黑岩斩刀
  12409: { // 螭骨剑
    hints: { layers: '在场时逐层提高伤害，受伤时失去 1 层' },
    defaults: { layers: 5 },
    apply({ a, b, layers, extra }) {
      const n = layers('在场增益层数', 5);
      extra('all', a * n);
      extra('受到的伤害', b * n);
    },
  },
  12410: { // 千岩古剑
    apply: shared.lithic,
    party: 'liyue',
  },
  12411: { proc: { param: 2, cryoParam: 3 } }, // 雪葬的星银
  12412: { // 衔珠海皇
    apply({ a, persistent }) { persistent('burst', a); },
    proc: { param: 2 },
  },
  12414: { apply: shared.skillBonus }, // 桂木斩长正
  12415: { apply: shared.masteryToAttack }, // 玛海菈的水色
  12416: { // 恶王丸
    apply: shared.wavewalker,
    party: 'totalEnergy',
  },
  12417: { // 森林王器
    defaults: ({ noelle, dendroReaction }) => ({ leaf: +(!noelle && dendroReaction) }),
    apply: shared.forest,
    hints: { leaf: '元素精通提高，持续 12 秒' },
  },
  12418: { // 饰铁之花
    defaults: { trigger: 1 },
    apply: shared.eventBonus,
    hints: { trigger: '攻击力和元素精通提高，持续 8 秒' },
  },
  12424: { // 聊聊棒
    apply({ a, b, toggle, add, all }) {
      add('atkPct', a * toggle('pyro', '已承受火元素附着'));
      all(b * toggle('other', '已承受水、冰、雷或草附着'));
    },
    hints: {
      pyro: '攻击力提高，持续 15 秒',
      other: '所有元素伤害提高，持续 15 秒',
    },
  },
  12425: { // 浪影阔剑
    defaults: ({ noelle }) => ({ heal: +noelle }),
    apply({ a, toggle, add }) { add('atkPct', a * toggle('heal', '已受到治疗')); },
    hints: { heal: '攻击力提高 8 秒，后台也能触发' },
  },
  12426: { // 「究极霸王超级魔剑」
    hints: { support: '按已帮助的美露莘进度额外提高攻击力' },
    accountKey: () => 'support',
    apply({ a, b, field, add }) { add('atkPct', a + b * field('support', '美露莘声援进度', 100, undefined, '%') / 100); },
  },
  12427: { // 便携动力锯
    hints: { layers: '治疗或受治疗获得标记，施放战技或爆发后消耗并提高精通' },
    defaults: ({ noelle }) => ({ layers: noelle ? 3 : 0 }),
    apply: shared.endurance,
  },
  12430: { // 硕果钩
    defaults: { plunge: 1 },
    apply({ a, b, toggle, extra, persistent }) {
      persistent('plungeCr', a);
      extra('attacks', b * toggle('plunge', '下落攻击已命中'));
    },
    hints: { plunge: '普攻、重击和下落攻击伤害提高，持续 10 秒' },
  },
  12431: { // 撼地者
    defaults: ({ hasAura, character }) => ({ pyro: +(character.element === '火' || hasAura('pyro')) }),
    apply({ a, toggle, extra }) { extra('skill', a * toggle('pyro', '队伍触发火元素相关反应')); },
    hints: { pyro: '元素战技伤害提高，持续 8 秒' },
  },
  12432: { // 拾慧铸熔
    defaults: ({ noelle }) => ({ reaction: +noelle }),
    apply({ b, toggle, add }) { add('em', b * toggle('reaction', '已触发感电、绽放、结晶或对应月曜反应')); },
    hints: { reaction: '元素精通提高，持续 15 秒' },
  },
  12433: { // 万能钥匙
    defaults: { reaction: 1 },
    apply: shared.gleam,
    party: 'moon',
    hints: { reaction: '元素精通提高 12 秒，满辉时加成翻倍' },
  },
  12435: { // 金律铸影
    hints: { song: '当前乐章每 10 秒轮换一次', repeat: '触发星烁时额外保留当时的乐章，持续 12 秒' },
    stellar: { type: 'all' },
    apply({ triggered, a, b, c, select, add, extra }) {
      const songs = ['攻击力', '元素精通', '星烁伤害'];
      const song = select('song', '谐律乐章', songs);
      const repeat = select('repeat', '复调', ['未触发', ...songs]);
      if (!triggered) return;
      for (const mode of [song, repeat - 1]) {
        if (mode === 0) add('atkPct', a);
        if (mode === 1) add('em', b);
        if (mode === 2) extra('star', c);
      }
    },
  },
  12436: { // 救赎之斩
    stellar: { type: 'all', defaults: { star: 1 } },
    defaults: { reaction: 1 },
    apply({ a, b, add, reaction, star }) {
      add('em', a * reaction());
      add('atkPct', b * star());
    },
    hints: {
      reaction: '元素精通提高，持续 12 秒',
      star: '攻击力提高，持续 12 秒',
    },
  },
  12438: { // 炎烈狮牙
    defaults: { spark: 1 },
    apply({ a, toggle, add }) { add('atkPct', a * toggle('spark', '焕生星火已生效')); },
    fieldHint: '后台不触发武器追击',
    hints: { spark: '后台满 5 秒后提高攻击力，上场时追加范围伤害' },
    proc: { param: 2, when: ({ values, scene }) => !!values.spark && !scene.values.backstage },
  },
  12501: { // 天空之傲
    apply({ a, persistent }) { persistent('all', a); },
    proc: { param: 2 },
  },
  12502: { // 狼的末路
    apply({ a, b, toggle, add }) { add('atkPct', a + b * toggle('wolf', '已命中生命值低于 30% 的敌人')); },
    hints: { wolf: '全队攻击力提高 12 秒，每 30 秒最多触发一次' },
  },
  12503: { // 松籁响起之时
    defaults: { song: 1 },
    apply({ a, b, c, toggle, add, extra }) {
      add('atkPct', a);
      if (toggle('song', '揭旗之歌已生效')) { add('atkPct', c); extra('普攻速度', b); }
    },
    hints: { song: '消耗 4 枚低语之符，全队攻击力提高 12 秒' },
  },
  12504: { // 无工之剑
    hints: { layers: '命中后逐层提高攻击力，受护盾保护时加成翻倍' },
    defaults: { layers: 5 },
    apply: shared.shielded,
    shieldHint: '护盾下命中叠层的攻击力加成翻倍',
  },
  12510: { // 赤角石溃杵
    apply({ a, b, add, persistent }) {
      add('defPct', a);
      persistent('normalChargedDef', b);
    },
  },
  12511: { // 苇海信标
    display: { external: '无护盾时' },
    defaults: { skillHit: 1 },
    apply({ a, b, c, toggle, add, hit }) {
      add('atkPct', a * hit() + b * toggle('hurt', '已受到伤害'));
      add('hpPct', c * toggle('unshielded', '未受护盾庇护'));
    },
    shieldHint: '无护盾时提高生命上限',
    hints: {
      hurt: '攻击力提高 8 秒，可与战技命中的加成叠加',
      skillHit: '攻击力提高 8 秒，可与受伤的加成叠加',
    },
  },
  12512: { // 裁断
    defaults: ({ id, value }) => ({ layers: id === '10000091' ? Math.min(2, value('shrapnel', 6)) : 0 }),
    hints: { layers: '拾取晶片或触发月结晶后提高下一次战技伤害' },
    apply({ a, b, layers, add, extra }) {
      add('atkPct', a);
      extra('skill', b * layers('约印层数', 2));
    },
  },
  12513: { // 山王长牙
    hints: { layers: '战技命中叠 1 层，触发燃烧或烈绽放叠 3 层' },
    defaults: ({ dendroReaction, id }) => ({ layers: id === '10000016' || id === '10000101' ? (dendroReaction ? 6 : 3) : 1 }),
    apply({ a, layers, extra }) { extra('skills', a * layers('悬木祝赐', 6)); },
  },
  12514: { // 焚曜千阳
    defaults: ({ id, value }) => ({ blaze: 1, night: +(id === '10000106' && !!value('armament', 2) || id === '10000101') }),
    apply({ a, b, toggle, add }) {
      if (toggle('blaze', '焚光已生效')) {
        const factor = 1 + .75 * toggle('night', '处于夜魂加持状态');
        add('cd', a * factor); add('atkPct', b * factor);
      }
    },
    hints: {
      blaze: '施放战技或爆发后提高攻击力和暴击伤害',
      night: '焚光的暴击伤害与攻击力加成提高 75%',
    },
  },
  12515: { // 狼的武功歌
    defaults: { layers: 4 },
    apply({ a, b, layers, add, extra, hex }) {
      const n = layers('四风诗系', 4);
      extra('攻击速度', 10);
      extra('all', a * n);
      add('cd', b * n * hex());
    },
    hints: { layers: '普攻命中叠 1 层，施放战技或开始重击叠 2 层', hex: '每层四风诗系额外提高暴击伤害' },
  },
  12516: { // 超越之匙
    stellar: { type: 'all', defaults: { layers: 3 } },
    hints: { layers: '重击命中后提高星超导和星扩散伤害，持续 5 秒' },
    apply({ a, b, layers, add, extra }) {
      add('atkPct', a);
      extra('starBoth', b * layers('超越层数', 3));
    },
    exclusion: { fields: ['layers'], note: '当前角色单人试算无星超导或星扩散伤害。' },
  },
  12517: { // 春潮
    defaults: ({ id, value }) => ({ oath: id === '10000147' ? (value('radiance') ? 2 : 1) : 0 }),
    hints: { oath: '雷伤命中后提高场上星超导伤害，触发星超导后进一步强化' },
    stellar: { type: 'starSuperconduct', fieldHint: '后台不享受侍者的律准的星超导增伤' },
    apply({ a, b, c, d, select, add, extra }) {
      const mode = select('oath', '侍者的律准', ['未触发', '已触发', '已强化']);
      add('atkPct', a + (mode === 2 ? c : 0));
      if (mode) extra('activeStarSuperconduct', b + (mode === 2 ? d : 0));
    },
  },
}

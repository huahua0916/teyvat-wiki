import { moonOptions, moonSetTrials } from '../damage/config/artifacts/ganyu.ts';
import { gildedCounts, teammateOptions } from '../damage/config/artifacts/gilded.ts';
import { daybreakLevel } from '../damage/config/weapons/daybreak.ts';

export function daybreakLevels(gear, triggers) {
  const keys = ['dayNormal', 'daySkill', 'dayBurst'],
    hit = triggers.ptDayHit || 0;
  return Object.fromEntries(keys.map((key, i) => [key, daybreakLevel(gear[key], i + 1, hit, triggers.ptHex)]));
}
function passiveTable(title, headers, labels, current, cells) {
  return {
    title,
    headers,
    current,
    rows: labels.map((label, i) => [label, ...cells(i)])
  };
}
export function passiveBreakdown(weapon, rank, v, party, em, arrowHits) {
  const description = weapon.refinements[rank - 1];
  const pct = [...description.matchAll(/(\d+(?:\.\d+)?(?:\/\d+(?:\.\d+)?)*)%/g)].flatMap(m => m[1].split('/').map(Number));
  const pts = [...description.matchAll(/(\d+(?:\.\d+)?)点/g)].map(m => Number(m[1]));
  const fmt = n => Number(n.toFixed(2)).toString();
  const plus = n => '+' + fmt(n),
    percent = n => plus(n) + '%';
  const multiply = (values, n = 1) => values.map(value => percent(value * n));
  const levels = (max, unit = '层') => Array.from({
    length: max + 1
  }, (_, i) => i + ' ' + unit);
  function perLayer(title, headers, max, key, cell, unit) {
    return [passiveTable(title, headers, levels(max, unit), v[key], cell)];
  }
  switch (weapon.id) {
    case 15511:
      {
        const flat = em == null ? '精通 × ' + pct[1] + '%' : plus(em * pct[1] / 100);
        return [passiveTable('重击基础伤害', ['箭矢', '绽发'], ['未触发', '本箭触发', '命中前已生效'], v.hunter, i => [i === 2 ? flat : '+0', i === 2 || i === 1 && arrowHits ? flat : '+0'])];
      }
    case 15502:
      return perLayer('飞行层数', ['箭矢增伤', '绽发增伤'], 5, 'amos', i => [percent(pct[0] + i * pct[1]), percent(pct[0] + Math.min(5, i + 3) * pct[1])]);
    case 15507:
      return perLayer('白夜极星', ['攻击力'], 4, 'polar', i => [percent(i ? pct[i] : 0)]);
    case 15509:
      return perLayer('飞雷之巴印', ['普攻伤害'], 3, 'pulse', i => [percent(i ? pct[i] : 0)]);
    case 15404:
      return perLayer('专注', ['暴击率'], 5, 'royal', i => [percent(pct[0] * i)]);
    case 15407:
      return perLayer('注能之矢', ['攻击力', '普攻速度'], 4, 'compound', i => multiply(pct, i));
    case 15408:
      return perLayer('击败敌人', ['攻击力'], 3, 'blackcliff', i => [percent(pct[0] * i)]);
    case 15410:
      return perLayer('后台累积', ['伤害加成'], 10, 'ptAlley', i => [percent(pct[0] * i)]);
    case 15411:
      return [passiveTable('当前状态', ['伤害加成'], ['夕暮', '流霞', '朝晖'], v.twilight, i => [percent(pct[i])])];
    case 15414:
      return [passiveTable('元素能量', ['普攻伤害', '重击伤害'], ['未充满', '已充满'], v.fullEnergy, i => multiply(pct.slice(0, 2), i ? 2 : 1))];
    case 15415:
      return [passiveTable('冰伤命中', ['普攻与重击'], levels(2), v.playstation ? v.predator : null, i => [percent(i * pct[0])])];
    case 15419:
      return perLayer('重击命中', ['元素精通'], 2, 'ibis', i => [plus(pts[0] * i)]);
    case 15426:
      return perLayer('能量减少', ['元素精通'], 2, 'cloudforged', i => [plus(pts[0] * i)]);
    case 15427:
      return perLayer('已消耗标记', ['攻击力', '元素伤害'], 3, 'rangeGauge', i => multiply(pct, i), '枚');
    case 15430:
      return perLayer('瞄准层数', ['重击伤害'], 6, 'feathers', i => [percent(pct[1] * i)]);
    case 15431:
      return [passiveTable('符合条件的队友', ['攻击力', '元素精通'], levels(3, '人'), party.chain, i => [percent(pct[0] * i), plus(i === 3 ? pts[0] : 0)])];
    case 15433:
      return [passiveTable('反应触发后', ['元素精通'], ['未触发', '未达满辉', '满辉'], v.snare ? party.moon === 2 ? 2 : 1 : 0, i => [plus(i ? pts[0] + (i === 2 ? pts[1] : 0) : 0)])];
    case 15435:
      return [passiveTable('同元素队友', ['元素精通'], levels(3, '人'), party.same, i => [plus(pts[0] * i)]), passiveTable('异元素队友', ['攻击力'], levels(3, '人'), party.other, i => [percent(pct[0] * i)])];
    case 15512:
      return [passiveTable('手法', ['攻击力'], ['1 层', '2 层', '3 层及以上'], Math.min(2, party.same), i => [percent(pct[1 + i])]), passiveTable('演技', ['移动速度'], levels(3), Math.min(3, party.other), i => [percent(i ? pct[3 + i] : 0)])];
    case 15513:
      {
        const layers = v.heartSkill + v.heartBond + v.heartHeal;
        return [passiveTable('疗护', ['生命值上限', '爆发暴击率'], levels(3), layers, i => [percent(i ? pct[i - 1] : 0), percent(i === 3 || i === layers && v.heartGrace ? pct[3] : 0)])];
      }
    case 15514:
      return [passiveTable('异元素队友', ['重击伤害', '爆发伤害'], ['0 人', '1 人', '2 人及以上'], Math.min(2, party.other), i => [percent(i ? pct[i] : 0), percent(i ? pct[i + 2] : 0)])];
    case 15515:
      return [passiveTable('增伤档数', ['对应攻击增伤'], levels(6, '档'), null, i => [percent(i * pct[1])])];
    case 15517:
      return [passiveTable('白冕的遗礼', ['攻击力'], ['未触发', '生效中'], v.silverDawn, i => [percent(i * pct[0])])];
    case 15503:
      return [passiveTable('追思之符', ['额外精通', '攻击力'], ['0–3 枚', '集齐并消耗 4 枚'], v.elegy, i => [plus(i * pts[1]), percent(i * pct[0])])];
    case 15437:
      return [passiveTable('纯净者的圣咏', ['星烁反应伤害'], ['0–2 层', '集齐并清除 3 层'], null, i => [percent(i * pct[1])])];
    case 15304:
      return [passiveTable('命中时机', ['伤害变化'], ['超时', '中间区间', '近距离'], null, i => [['−' + fmt(pct[1]) + '%', '0%', percent(pct[0])][i]])];
    default:
      return [];
  }
}
export function artifactPassiveTables(set, v, party, enemy) {
  const pct = [...set.four.matchAll(/(\d+(?:\.\d+)?(?:\/\d+(?:\.\d+)?)*)%/g)].flatMap(m => m[1].split('/').map(Number));
  const points = [...set.four.matchAll(/(\d+(?:\.\d+)?)点/g)].map(m => Number(m[1]));
  const base = Number(set.two.match(/(\d+(?:\.\d+)?)%/)?.[1] || 0);
  const plus = n => '+' + Number(n.toFixed(2));
  const pc = n => plus(n) + '%';
  const levels = n => Array.from({
    length: n + 1
  }, (_, i) => i + ' 层');
  function each(name, header, n, key, step) {
    return [passiveTable(name, [header], levels(n), key == null ? null : v[key], i => [pc(i * step)])];
  }
  function moonTypes(step) {
    return passiveTable('月辉明光种类', ['月曜反应伤害'], ['0 种', '1 种', '2 种'], null, i => [pc(step * i)]);
  }
  switch (set.id) {
    case 'blizzard':
      return [passiveTable('箭矢命中前', ['暴击率'], ['无冰／冻结', '冰附着', '已冻结'], enemy.aura === 'frozen' ? 2 : enemy.aura === 'cryo' ? 1 : 0, i => [pc(i === 2 ? pct[0] + pct[1] : i * pct[0])])];
    case '15006':
      return each('施放战技', '额外火伤', 3, null, base * pct[2] / 100);
    case '15018':
      return [passiveTable('战技命中', ['攻击力', '额外物伤'], levels(2), v.pale, i => [pc(pct[0] * i), pc(i === 2 ? base * pct[1] / 100 : 0)])];
    case '15021':
      return [passiveTable('问答', ['额外防御力', '岩伤'], levels(4), v.ptHusk, i => [pc(pct[0] * i), pc(pct[1] * i)])];
    case '15023':
      return [passiveTable('潜光', ['额外攻击力'], ['未触发', ...levels(4)], v.vermillion ? 1 + v.vermillionStacks : 0, i => [pc(i ? pct[0] + (i - 1) * pct[1] : 0)])];
    case '15024':
      return [passiveTable('连续未触发', ['下次触发率'], ['0 次', '1 次', '2 次', '3 次', '4 次及以上'], null, i => [Math.min(100, pct[0] + i * pct[2]) + '%'])];
    case '15026': {
      const { same, other } = gildedCounts(v.ptGildedSame, v.ptGildedOther);
      return [
        passiveTable('同元素队友', ['攻击力'], teammateOptions, v.ptGilded ? same : null, i => [pc(i * pct[0])]),
        passiveTable('异元素队友', ['元素精通'], teammateOptions, v.ptGilded ? other : null, i => [plus(i * points[0])]),
      ];
    }
    case '15028':
      return [passiveTable('反应层数', ['绽放类伤害', '月绽放伤害'], levels(4), null, i => [pc(pct[0] * (1 + i * pct[2] / 100)), pc(pct[1] * (1 + i * pct[2] / 100))])];
    case '15029':
      return [passiveTable('镜中水仙', ['攻击力', '额外水伤'], ['0 层', '1 层', '2 层', '3 层及以上'], v.nymph, i => [pc(i ? pct[i - 1] : 0), pc(i ? pct[i + 2] : 0)])];
    case '15030':
      return [passiveTable('受伤层数', ['战技与爆发伤害'], levels(5), v.vourukasha, i => [pc(pct[0] * (1 + i * pct[1] / 100))])];
    case '15031':
      return each('生命变化', '暴击率', 3, 'marechaussee', pct[0]);
    case '15032':
      return [passiveTable('装备者状态', ['额外战技伤害'], ['前台超过 2 秒', '后台或刚登场'], v.ptTroupe, i => [pc(pct[0] + i * pct[1])])];
    case '15034':
      return [passiveTable('战技施放后', ['岩元素伤害'], ['未触发', '无结晶庇护', '结晶盾或月笼'], null, i => [pc(i === 0 ? 0 : pct[0] * (i === 2 ? 1 + pct[1] / 100 : 1))])];
    case '15035':
      return each('生命之契变化', '伤害加成', 3, 'whimsy', pct[0]);
    case '15036':
      return [passiveTable('当前增伤档位', ['伤害加成'], Array.from({
        length: 6
      }, (_, i) => i + ' 档'), v.reverie, i => [pc(i * pct[1])])];
    case '15037':
      return [passiveTable('触发相关反应', ['相关元素伤害'], ['未触发', '普通状态', '夜魂加持状态'], v.scroll ? 1 : 0, i => [pc(i === 2 ? pct[0] + pct[1] : i * pct[0])])];
    case '15039':
      return each('永照的流辉', '额外下落伤害', 5, 'longNight', pct[0]);
    case '15041':
    case '15042':
      {
        const moon = moonSetTrials[set.id],
          crit = moon.stat === 'cr', level = moon.level(v);
        return [passiveTable('触发后月兆等级', [crit ? '暴击率' : '元素精通'], moonOptions, !level || v[moon.trigger] ? level : null, i => [crit ? pc(i ? pct[i - 1] : 0) : plus(i ? points[i - 1] : 0)]), moonTypes(crit ? pct[2] : pct[0])];
      }
    case '15043':
      return [passiveTable('装备者状态', ['月曜反应伤害'], ['前台满 3 秒', '后台效果 · 未满辉', '后台效果 · 满辉'], null, i => [pc(i === 2 ? pct[0] + pct[1] : i * pct[0])])];
    case '15049':
      return [passiveTable('不灭明光', ['冰元素伤害暴击率'], ['未持有星火', '持有星火'], v.epochalSpark, i => [pc(i * pct[0])])];
    default:
      return [];
  }
}

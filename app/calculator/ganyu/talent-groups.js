import { setCounts } from '../engine.ts';
import { equipmentParty } from './combat.js';

export const damageTalents = [
  {
    group: '普通攻击',
    key: 'normal',
    title: '流天射术',
    rows: [
      {
        id: 'normal1',
        label: '一段伤害',
      },
      {
        id: 'normal2',
        label: '二段伤害',
      },
      {
        id: 'normal3',
        label: '三段伤害',
      },
      {
        id: 'normal4',
        label: '四段伤害',
      },
      {
        id: 'normal5',
        label: '五段伤害',
      },
      {
        id: 'normal6',
        label: '六段伤害',
      },
      {
        id: 'aimed',
        label: '瞄准射击',
      },
      {
        id: 'charge1',
        label: '一段蓄力瞄准射击',
      },
      {
        id: 'arrow',
        label: '霜华矢命中伤害',
      },
      {
        id: 'bloom',
        label: '霜华矢·霜华绽发伤害',
      },
      {
        id: 'plunge',
        label: '下坠期间伤害',
      },
      {
        id: 'lowPlunge',
        label: '低空坠地冲击伤害',
      },
      {
        id: 'highPlunge',
        label: '高空坠地冲击伤害',
      },
    ],
  },
  {
    group: '元素战技',
    key: 'skill',
    title: '山泽麟迹',
    rows: [
      {
        id: 'skillCast',
        label: '技能伤害 · 施放',
      },
      {
        id: 'skillBloom',
        label: '技能伤害 · 冰莲绽放',
      },
    ],
  },
  {
    group: '元素爆发',
    key: 'burst',
    title: '降众天华',
    rows: [
      {
        id: 'burst',
        label: '冰棱伤害',
      },
    ],
  },
];

export function partyRequirementsFor(builds, snapshot) {
  const weapons = builds.map((b) => b.weaponId);
  const sets = builds.map((b) => setCounts(b));
  const four = (id) => sets.some((counts) => counts[id] >= 4);
  return {
    elements:
      weapons.some((id) => [15512, 15435, 15514, 15431].includes(id)) || four('15026') || four('10003'),
    natlan: weapons.includes(15431) && equipmentParty(snapshot).same > 0,
    energy: weapons.includes(15416),
    moon: weapons.includes(15433) || four('15041') || four('15042'),
  };
}

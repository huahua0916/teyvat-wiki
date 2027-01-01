import { ascensionRanges } from '../engine.ts';

export const levels = ascensionRanges
  .flatMap(([min, max], ascension) =>
    Array.from({ length: max - min + 1 }, (_, i) => {
      const level = min + i,
        promoted = ascension > 0 && level === min;
      return { key: level + '/' + max, level, max, ascension, promoted, common: level === min || level === max };
    })
  )
  .reverse();
levels.unshift(
  ...[100, 95].map((level) => ({
    key: level + '/' + level,
    level,
    max: level,
    ascension: 6,
    promoted: false,
    common: true,
  }))
);
export const levelGroups = [
  { name: '常用等级', items: levels.filter((x) => x.common) },
  ...ascensionRanges
    .map(([min, max], i) => ({
      name: '突破 ' + i + ' 阶 · ' + (min + 1) + '–' + (max - 1) + ' 级',
      items: levels.filter((x) => !x.common && x.ascension === i),
    }))
    .reverse(),
];
export function rankOptions(groups, maxAscension) {
  return groups.flatMap(({ name, items }) =>
    items.map((l) => ({
      group: name,
      value: l.key,
      label:
        'Lv.' +
        l.key +
        (l.promoted ? ' · 已突破' : l.level === l.max && l.ascension < maxAscension ? ' · 未突破' : ''),
    }))
  );
}
export const actorOptions = rankOptions(levelGroups, 6);
export const sections = [
  ['actor', '角色', 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-1a7 6 0 0 1 7-6h2a7 6 0 0 1 7 6v1'],
  ['weapon', '武器', 'm8 14 8-10 5-1-1 5-10 8m-5-5 8 8m-5-3-5 5M3 19l2 2'],
  [
    'artifact',
    '圣遗物',
    'M12 11C3 2 18-1 13 10 19-1 27 14 14 12 27 14 16 26 13 14 17 27 2 22 11 14 1 23-3 7 10 12-3 7 11-2 12 11ZM14.5 12A2.5 2.5 0 1 1 9.5 12a2.5 2.5 0 1 1 5 0Z',
  ],
  [
    'party',
    '队伍',
    'M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM6 20v-1a6 6 0 0 1 12 0v1M5.5 6a3 3 0 0 0 0 6M18.5 6a3 3 0 0 1 0 6M1.5 19a5 5 0 0 1 3.5-5M22.5 19a5 5 0 0 0-3.5-5',
  ],
  [
    'enemy',
    '敌人',
    'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 1v5m0 12v5M1 12h5m12 0h5M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  ],
  [
    'reaction',
    '元素反应',
    'M10 3c.9 6.5 2 7.8 8 9-6 1-7.2 2.5-8 9-1.1-6.5-2-8-8-9 6-1.4 7-2.5 8-9ZM19 2v6m-3-3h6m-3 11v5m-2.5-2.5h5',
  ],
];

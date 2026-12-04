import artifactCatalog from '../../domain/artifact-catalog.json' with { type: 'json' };
export const relicEntries = Object.fromEntries(artifactCatalog.map(set => [set.id, {
  names: set.pieces.map(p => p?.name),
  pictures: set.pieces.map(p => p?.image),
  ranks: set.rarities,
  exceptions: set.rarityExceptions
}]));

export const shortStats = {
  hp: '生命',
  hpPct: '生命',
  atk: '攻击',
  atkPct: '攻击',
  def: '防御',
  defPct: '防御',
  em: '精通',
  er: '充能',
  cr: '暴击',
  cd: '暴伤',
  healing: '治疗',
  physical: '物伤',
  pyro: '火伤',
  hydro: '水伤',
  electro: '雷伤',
  cryo: '冰伤',
  anemo: '风伤',
  geo: '岩伤',
  dendro: '草伤'
};

export const equipped = p => p.set !== 'none' || p.main.value > 0 || p.subs.some(x => x.value > 0);

const relicSetAliases = {
  "冰风迷途的勇士": "冰套",
  "平息鸣雷的尊者": "平雷",
  "渡过烈火的贤人": "渡火",
  "被怜爱的少女": "少女",
  "流浪大地的乐团": "乐团",
  "如雷的盛怒": "如雷",
  "炽烈的炎之魔女": "魔女",
  "昔日宗室之仪": "宗室",
  "悠古的磐岩": "磐岩",
  "逆飞的流星": "流星",
  "沉沦之心": "沉沦",
  "来歆余响": "余响",
  "深林的记忆": "草套",
  "沙上楼阁史话": "楼阁",
  "乐园遗落之花": "乐园",
  "水仙之梦": "水仙",
  "逐影猎人": "猎人",
  "黄金剧团": "剧团",
  "昔时之歌": "昔时",
  "回声之林夜话": "回声",
  "谐律异想断章": "谐律",
  "未竟的遐思": "遐思",
  "烬城勇者绘卷": "勇者",
  "长夜之誓": "长夜",
  "深廊终曲": "深廊",
  "穹境示现之夜": "穹境",
  "晨星与月的晓歌": "晓歌",
  "天之美赐": "天美",
  "影中沉凝的幻灭": "幻灭"
};
export function relicSetShortName(name) {
  return relicSetAliases[name] || Array.from(name).slice(0, 2).join('');
}

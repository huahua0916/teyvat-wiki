// Weapon, four-piece set (or pair of two-piece sets), sands, goblet, circlet,
// and two useful substats. Traveler variants have separate saved builds.
export const bladeSamples = {
  // 单手剑
  '10000143': [11522, '15047', 'atkPct', 'anemo', 'cd', 'atkPct', 'em'], // 薇斯纳
  '10000150': [11520, '15048', 'atkPct', 'cryo', 'cr', 'atkPct', 'er'], // 奥黛塔
  '10000126': [11519, '15041', 'defPct', 'defPct', 'cr', 'defPct', 'em'], // 兹白
  '10000123': [11518, '15045', 'atkPct', 'pyro', 'cd', 'atkPct', 'er'], // 杜林
  '10000114': [11517, '15040', 'atkPct', 'cryo', 'cr', 'atkPct', 'atk'], // 丝柯克
  '10000103': [11516, '15037', 'defPct', 'defPct', 'healing', 'defPct', 'er'], // 希诺宁
  '10000098': [11515, '15035', 'atkPct', 'electro', 'cd', 'atkPct', 'em'], // 克洛琳德
  '10000094': [11514, '15021', 'defPct', 'geo', 'cr', 'defPct', 'er'], // 千织
  '10000089': [11513, '15032', 'hpPct', 'hpPct', 'cr', 'hpPct', 'er'], // 芙宁娜
  '10000078': [11512, '15026', 'em', 'dendro', 'cr', 'em', 'er'], // 艾尔海森
  '10000070': [11511, ['15017', '15030'], 'hpPct', 'hpPct', 'hpPct', 'hpPct', 'em'], // 妮露
  '10000066': [11510, '15024', 'atkPct', 'hydro', 'cd', 'atkPct', 'er'], // 神里绫人
  '10000002': [11509, 'blizzard', 'atkPct', 'cryo', 'cd', 'atkPct', 'er'], // 神里绫华
  '10000047': [11503, '15002', 'em', 'em', 'em', 'em', 'er'], // 枫原万叶
  '10000038': [11514, '15032', 'defPct', 'geo', 'cr', 'defPct', 'atkPct'], // 阿贝多
  '10000042': [11509, '15005', 'atkPct', 'electro', 'cr', 'atkPct', 'em'], // 刻晴
  '10000035': [11502, '15022', 'atkPct', 'atkPct', 'healing', 'atkPct', 'er'], // 七七
  '10000003': [11502, '15002', 'atkPct', 'anemo', 'healing', 'atkPct', 'er'], // 琴
  '10000137': [11509, '15005', 'atkPct', 'electro', 'cr', 'atkPct', 'er'], // 瓦列里
  '10000115': [11511, 'noblesse', 'er', 'hpPct', 'hpPct', 'hpPct', 'er'], // 塔利雅
  '10000083': [11502, '15002', 'atkPct', 'anemo', 'cr', 'er', 'atkPct'], // 琳妮特
  '10000061': [11511, ['15017', '15030'], 'hpPct', 'hpPct', 'hpPct', 'hpPct', 'er'], // 绮良良
  '10000074': [11511, '15017', 'hpPct', 'hpPct', 'hpPct', 'hpPct', 'er'], // 莱依拉
  '10000065': [11503, '15028', 'em', 'em', 'em', 'em', 'hpPct'], // 久岐忍
  '10000032': [11509, 'noblesse', 'er', 'pyro', 'cr', 'er', 'atkPct'], // 班尼特
  '10000025': [11505, 'emblem', 'er', 'hydro', 'cd', 'er', 'atkPct'], // 行秋
  '10000015': [11509, 'blizzard', 'atkPct', 'cryo', 'cd', 'atkPct', 'er'], // 凯亚

  // 旅行者
  '10000005-风': [11521, '15002', 'atkPct', 'anemo', 'cd', 'er', 'em'], // 空（风）
  '10000007-风': [11521, '15002', 'atkPct', 'anemo', 'cd', 'er', 'em'], // 荧（风）
  '10000005-岩': [11521, '15050', 'atkPct', 'geo', 'cd', 'atkPct', 'er'], // 空（岩）
  '10000007-岩': [11521, '15050', 'atkPct', 'geo', 'cd', 'atkPct', 'er'], // 荧（岩）
  '10000005-雷': [11521, 'emblem', 'er', 'electro', 'cd', 'er', 'atkPct'], // 空（雷）
  '10000007-雷': [11521, 'emblem', 'er', 'electro', 'cd', 'er', 'atkPct'], // 荧（雷）
  '10000005-草': [11521, '15025', 'er', 'dendro', 'cd', 'er', 'em'], // 空（草）
  '10000007-草': [11521, '15025', 'er', 'dendro', 'cd', 'er', 'em'], // 荧（草）
  '10000005-水': [11521, '15032', 'atkPct', 'hydro', 'cd', 'atkPct', 'hpPct'], // 空（水）
  '10000007-水': [11521, '15032', 'atkPct', 'hydro', 'cd', 'atkPct', 'hpPct'], // 荧（水）
  '10000005-火': [11521, '15037', 'atkPct', 'pyro', 'cd', 'atkPct', 'em'], // 空（火）
  '10000007-火': [11521, '15037', 'atkPct', 'pyro', 'cd', 'atkPct', 'em'], // 荧（火）
  '10000005-冰': [11521, '15048', 'atkPct', 'cryo', 'cd', 'atkPct', 'em'], // 空（冰）
  '10000007-冰': [11521, '15048', 'atkPct', 'cryo', 'cd', 'atkPct', 'em'], // 荧（冰）

  // 双手剑
  '10000147': [12517, '15048', 'atkPct', 'atkPct', 'cr', 'atkPct', 'er'], // 达妮卡
  '10000133': [12516, '15049', 'atkPct', 'cryo', 'cd', 'atkPct', 'em'], // 桑多涅
  '10000128': [12515, '15044', 'atkPct', 'atkPct', 'cd', 'atkPct', 'er'], // 法尔伽
  '10000106': [12514, '15038', 'atkPct', 'pyro', 'cd', 'em', 'atkPct'], // 玛薇卡
  '10000101': [12513, '15038', 'atkPct', 'dendro', 'cd', 'atkPct', 'er'], // 基尼奇
  '10000091': [12512, '15034', 'atkPct', 'geo', 'cd', 'atkPct', 'er'], // 娜维娅
  '10000079': [12511, 'emblem', 'er', 'pyro', 'cd', 'atkPct', 'hpPct'], // 迪希雅
  '10000057': [12510, '15021', 'defPct', 'geo', 'cr', 'defPct', 'er'], // 荒泷一斗
  '10000051': [12503, '15018', 'atkPct', 'physical', 'cr', 'atkPct', 'er'], // 优菈
  '10000016': [12502, '15006', 'atkPct', 'pyro', 'cr', 'atkPct', 'em'], // 迪卢克
  '10000121': [12501, '15042', 'er', 'em', 'em', 'er', 'em'], // 爱诺
  '10000092': [12511, '15039', 'em', 'pyro', 'cd', 'atkPct', 'er'], // 嘉明
  '10000085': [12503, '15018', 'atkPct', 'physical', 'cr', 'atkPct', 'er'], // 菲米尼
  '10000081': [12501, '15025', 'er', 'em', 'em', 'em', 'er'], // 卡维
  '10000068': [12501, 'noblesse', 'er', 'hpPct', 'healing', 'er', 'hpPct'], // 多莉
  '10000053': [12502, '15002', 'er', 'atkPct', 'healing', 'atkPct', 'em'], // 早柚
  '10000044': [12510, ['15008', '15018'], 'atkPct', 'physical', 'cr', 'atkPct', 'defPct'], // 辛焱
  '10000036': [12502, 'noblesse', 'atkPct', 'cryo', 'cr', 'atkPct', 'er'], // 重云
  '10000034': [12510, '15021', 'defPct', 'geo', 'cr', 'defPct', 'er'], // 诺艾尔
  '10000024': [12502, 'emblem', 'er', 'electro', 'cr', 'er', 'atkPct'], // 北斗
  '10000020': [12503, '15018', 'atkPct', 'physical', 'cr', 'atkPct', 'er'], // 雷泽
}

import { rule, stacks, toggle, type GanyuPartyContext, type GanyuSetEffects, type Rule } from '../gear.ts'
import { gildedBonuses, gildedHints } from './gilded.ts'
import { clamRate, echoRate, emblemBonus, finaleBonuses, fixedBuffs, glowBase, stackEffects } from './scaling.ts'
import { fullMoonLevel, moonBuffs } from './moon.ts'
export { moonOptions } from './moon.ts'

export const setRules: Record<string, Rule> = {
  none: rule("仅计算输入的主、副词条。"),
  wanderer: rule("两件精通、四件重击增伤自动生效。"),
  blizzard: rule("依据右侧敌人命中前的冰附着或冻结状态自动计算暴击率。"),
  shimenawa: rule("两件攻击力常驻；四件使用下方追忆开关。"),
  gladiator: rule("两件攻击力生效；弓角色不享受四件普攻加成。"),
  noblesse: rule("两件爆发增伤常驻；四件在下方分别设置当前与施放时状态。"),
  emblem: rule("两件充能常驻；四件按充能效率计算爆发增伤，上限 75%。"),
  "10001": rule("攻击力与重击暴击率自动生效。"),
  "10002": rule(
    "两件攻击力常驻。",
    toggle("brave", "勇士之心 · 目标生命值高于 50%"),
  ),
  "10003": rule("两件防御力生效；四件是自身抗性，不提升对敌伤害。"),
  "10004": rule("元素抗性只改变承伤，不增加对敌伤害。"),
  "10005": rule(
    "两件暴击率常驻。",
    toggle("berserker", "战狂 · 自身生命值低于 70%"),
  ),
  "10006": rule(
    "两件普攻和重击增伤常驻。",
    toggle("martial", "武人 · 施放战技后的增益"),
  ),
  "10007": rule(
    "两件精通常驻；触发反应后的四件增益不倒推到触发反应。",
    toggle("instructor", "教官 · 此前已触发反应"),
  ),
  "10008": rule("两件战技增伤常驻；四件重置冷却不改变单次伤害。"),
  "10009": rule("两件充能生效；四件排除装备者，单人队伍无额外回能。"),
  "10010": rule(
    "两件生命值生效；开宝箱治疗本身无直接伤害，可作为自身治疗来源。",
  ),
  "10011": rule("两件固定防御力生效；拾取摩拉治疗本身无直接伤害。"),
  "10012": rule("两件充能生效；四件回能不改变单次伤害。"),
  "10013": rule("受治疗加成与自身回复不直接提高伤害；四件可作为自身治疗来源。"),
  "14002": rule("雷抗不提升伤害；雷附着、感电、激化带雷目标自动享受四件增伤。"),
  "14003": rule("火抗不提升伤害；火附着或燃烧目标自动享受四件增伤。"),
  "14004": rule("两件套提升治疗加成，四件套提升全队受治疗加成。", toggle("maiden", "施放战技或爆发后 10 秒内")),
  "15002": rule("甘雨无法触发扩散，风伤、扩散增伤与减抗均不作用于本计算。"),
  "15005": rule(
    "两件雷伤不影响甘雨；四件超导反应加成 40% 自动计入反应附加伤害。",
  ),
  "15006": rule("两件火伤不影响甘雨；四件融化反应加成 15% 自动计入融化乘区。"),
  "15008": rule(
    "两件物伤常驻。",
    toggle("bloodstained", "染血的骑士道 · 击败敌人后的重击增益"),
  ),
  "15009": rule("仅减少自身火附着时间，不改变对敌伤害；只有理之冠。"),
  "15010": rule("仅减少自身水附着时间，不改变对敌伤害；只有理之冠。"),
  "15011": rule("仅减少自身雷附着时间，不改变对敌伤害；只有理之冠。"),
  "15013": rule("仅减少自身冰附着时间，不改变对敌伤害；只有理之冠。"),
  "15014": rule(
    "甘雨不能产生结晶；可拾取环境产生的冰结晶，四件仅按明确设置生效。",
    toggle("petra", "悠古的磐岩 · 已拾取冰元素晶片"),
  ),
  "15015": rule(
    "甘雨自身没有护盾技能；可设置来自环境晶片的护盾，不默认队友。",
    toggle("bolide", "逆飞的流星 · 处于护盾庇护下"),
  ),
  "15016": rule(
    "两件水伤不影响甘雨。",
    toggle("depth", "沉沦之心 · 战技后普攻与重击增益"),
  ),
  "15017": rule(
    "两件生命常驻；战技命中后的攻击增益可作用于自身。",
    toggle("tenacity", "千岩牢固 · 战技命中增益已生效"),
  ),
  "15018": rule(
    "两件物伤常驻；两层时再加 25% 物伤。",
    stacks("pale", "苍白之火 · 战技命中层数", 2),
  ),
  "15021": rule("两件防御生效，四件可设置在后台获得的问答层数。"),
  "15022": rule(
    "仅自身装备产生的治疗可记录；输入实际记录量（含溢出）。泡沫独立结算，不暴击、不经过防御。",
    stacks("clamHeal", "海染砗磲 · 本次记录治疗量", 30000),
  ),
  "15023": rule(
    "两件攻击常驻；潜光生效时按生命降低次数额外提高攻击力。",
    toggle("vermillion", "辰砂往生录 · 潜光已生效"),
    { ...stacks("vermillionStacks", "辰砂往生录 · 生命降低次数", 4), options: ['0 次', '1 次', '2 次', '3 次', '4 次'] },
  ),
  "15024": rule(
    "两件攻击常驻；四件按本次普攻是否触发计算，不假设固定触发概率。",
    toggle("echoes", "来歆余响 · 本次普攻触发幽谷祝祀"),
  ),
  "15025": rule("两件草伤与四件草减抗均不影响甘雨的冰／物理伤害。"),
  "15026": rule("两件精通常驻，四件按独立设置的同元素和异元素队友人数计算，不含甘雨。"),
  "15027": rule(
    "两件风伤不影响甘雨。",
    toggle("desert", "沙上楼阁史话 · 重击命中后增益已生效"),
  ),
  "15028": rule("两件精通生效；甘雨单人不触发绽放类反应，四件无收益。"),
  "15029": rule(
    "两件水伤不影响甘雨；四件攻击力按层数生效。",
    stacks("nymph", "水仙之梦 · 镜中水仙层数", 3),
  ),
  "15030": rule(
    "两件生命、四件战技与爆发基础 10% 增伤常驻。",
    stacks("vourukasha", "花海甘露之光 · 受伤层数", 5),
  ),
  "15031": rule(
    "两件普攻和重击增伤常驻。",
    stacks("marechaussee", "逐影猎人 · 生命变化层数", 3),
  ),
  "15032": rule(
    "两件与四件常驻战技增伤共 45%，后台或登场后 2 秒内额外提高 25%。",
  ),
  "15033": rule(
    "仅记录自身装备产生的治疗量，浪潮生效时按单次命中计算。",
    { ...toggle("songWave", "昔时之歌 · 本次命中享受彼时的浪潮"), default: 1 },
    stacks("songHeal", "昔时之歌 · 已记录治疗量", 15000),
  ),
  "15034": rule("两件攻击生效；四件岩伤不影响甘雨。"),
  "15035": rule(
    "两件攻击常驻；生命之契可来自敌人机制，不默认存在队友。",
    stacks("whimsy", "谐律异想断章 · 生命之契变化层数", 3),
  ),
  "15036": rule(
    "两件攻击常驻；按当前增伤档数计算，可来自脱战或环境燃烧。",
    stacks("reverie", "未竟的遐思 · 增伤档数（每档 10%）", 5),
  ),
  "15037": rule(
    "单人甘雨无夜魂；仅可通过此前的冰相关反应获得 12% 冰伤，不计夜魂额外 28%。",
    toggle("scroll", "烬城勇者绘卷 · 冰相关反应增益已生效"),
  ),
  "15038": rule("甘雨无夜魂加持与夜魂值，两件和四件均无法触发。"),
  "15039": rule(
    "两件下落伤害常驻；四件仅增益下落攻击。",
    stacks("longNight", "长夜之誓 · 永照的流辉层数", 5),
  ),
  "15040": rule(
    "两件冰伤常驻；需能量为 0，且对应伤害类型未被 6 秒互斥状态禁止。",
    toggle("finaleZero", "深廊终曲 · 元素能量为 0"),
    toggle("finaleNormal", "深廊终曲 · 普攻增益可用"),
    toggle("finaleBurst", "深廊终曲 · 爆发增益可用"),
  ),
  "15041": rule("两件精通常驻，四件按套装月兆等级和蓄念状态计算暴击率。"),
  "15042": rule("两件充能常驻，四件按套装月兆等级和元素伤害命中状态计算精通。"),
  "15043": rule("两件精通生效；甘雨单人不造成月曜伤害，四件无收益。"),
  "15044": rule(
    "两件攻击常驻；命中后四件攻击增益可生效，甘雨没有魔女课业，不计额外暴击率。",
    toggle("winds", "风起之日 · 命中后攻击增益已生效"),
  ),
  "15045": rule("两件充能生效；甘雨没有魔女课业与魔导秘仪，四件无收益。"),
  "15046": rule(
    "两件攻击、四件超导伤害 +80% 自动计入；暴击率需目标此前已受超导影响（敌人页签设置）。",
  ),
  "15047": rule("两件攻击生效；甘雨无法触发星扩散，四件无收益。"),
  "15048": rule("两件攻击生效；甘雨无法触发星烁，四件无收益。"),
  "15049": rule(
    "持有星火时冰元素伤害暴击率提高 20%。单人甘雨无法触发星烁反应。",
    toggle("epochalSpark", "肇史之遗 · 持有星火"),
  ),
  "15050": rule("两件提高 20% 元素充能效率，四件提高 25% 战技和爆发伤害。"),
};

export const setHints = {
  // Artifact sets
  maiden: '全队受治疗加成提高 20%',
  brave: '对该目标造成的伤害 +30%',
  berserker: '额外暴击率 +24%',
  martial: '8 秒内普攻与重击伤害 +25%',
  instructor: '后续 8 秒内元素精通 +120',
  noblesse: '12 秒内攻击力 +20%，本次爆发不享受',
  bloodstained: '10 秒内重击伤害 +50%，包括霜华绽发',
  petra: '拾取后 10 秒内冰伤 +35%',
  bolide: '护盾持续期间，普攻与重击伤害 +40%',
  depth: '施放后 15 秒内普攻与重击伤害 +30%',
  tenacity: '命中后 3 秒内攻击力 +20%',
  pale: '每层攻击力 +9%，持续 7 秒，满层时额外物伤 +25%',
  shimenawa: '10 秒内普攻、重击与下落伤害 +50%',
  ptHusk: '甘雨在后台每 3 秒获得 1 层，每层防御力 +6%，最多 4 层',
  clamHeal: '记录 3 秒内的治疗量（含溢出），泡沫按其 90% 独立结算，仅受物抗与免疫影响',
  vermillion: '施放爆发后 16 秒内攻击力 +8%',
  vermillionStacks: '每次攻击力再提高 10%，最多 4 次',
  echoes: '本次普攻增加相当于攻击力 70% 的基础伤害',
  ptGilded: gildedHints.reaction,
  ptGildedSame: gildedHints.same,
  ptGildedOther: gildedHints.other,
  desert: '15 秒内普攻、重击与下落伤害 +40%',
  nymph: '不同攻击各叠 1 层，持续 8 秒，1/2/3 层分别提高 7/16/25% 攻击力',
  vourukasha: '战技和爆发伤害基础提高 10%，受伤后 5 秒内每层再提高 8%',
  marechaussee: '每层暴击率 +12%，持续 5 秒',
  ptTroupe: '额外提高 25% 战技伤害，包括冰莲绽放',
  songWave: '按记录治疗量的 8% 强化场上角色，最多 5 次或 10 秒',
  songHeal: '记录 6 秒内的治疗量，含溢出部分',
  whimsy: '每层增伤 18%，持续 6 秒',
  reverie: '脱战 3 秒后满档，附近有燃烧敌人时逐档恢复',
  scroll: '触发后 15 秒内冰伤 +12%',
  longNight: '下落攻击命中叠 1 层，重击或战技命中叠 2 层，每层下落攻击增伤 15%，持续 6 秒',
  finaleZero: '普攻和爆发增伤均要求能量耗尽，分开计算',
  finaleNormal: '普攻伤害 +60%，爆发造成伤害后失效 6 秒',
  finaleBurst: '爆发伤害 +60%，普攻造成伤害后失效 6 秒',
  ptMoonCritLevel: moonBuffs[15041].hint,
  ptMoonCrit: '在场时队伍触发月曜反应，提高暴击率',
  ptMoonEMLevel: moonBuffs[15042].hint,
  ptMoonEM: '提高元素精通，后台也可触发',
  winds: '攻击力 +25%，持续 6 秒，下落攻击无法触发',
  epochalSpark: '冰伤暴击率 +20%，星火数量不影响加成',
}

// The trigger retains its saved key. Each four-piece set owns a separate
// trial level, independent of the bow, team and other sets in a comparison.
function moonTrial(trigger: string, id: keyof typeof moonBuffs) {
  const { label, stat, step } = moonBuffs[id]
  const key = trigger + 'Level'
  const level = (values: Record<string, number> = {}) => values[key] ?? fullMoonLevel
  const bonus = (values: Record<string, number>) => values[trigger] ? step * level(values) : 0
  return {
    key, trigger, label, stat, level, bonus,
    apply({add, triggers}: GanyuPartyContext) {
      if (triggers[trigger]) add(stat, bonus(triggers))
    },
  }
}
const night = moonTrial('ptMoonCrit', 15041)
const serenade = moonTrial('ptMoonEM', 15042)
export const moonSetTrials: Record<string, ReturnType<typeof moonTrial>> = { 15041: night, 15042: serenade }

// The original six sets additionally have hit- or cast-specific rules.
export const ganyuSets: Record<string, GanyuSetEffects> = {
  wanderer: {
    panel: ['em', 80],
    bonus: ({ isCharged }) => isCharged ? .35 : 0,
  },
  blizzard: {
    panel: ['cryo', .15],
    frozenCrit: (frozen, cryo) => frozen ? .4 : cryo ? .2 : 0,
  },
  shimenawa: {
    panel: ['atkPct', .18],
    bonus: ({ c, isNormal, isCharged, isPlunge }) => c.shimenawa && (isNormal || isCharged || isPlunge) ? fixedBuffs.shimenawa.value : 0,
  },
  gladiator: { panel: ['atkPct', .18] },
  emblem: {
    panel: ['er', .2],
    bonus: ({ isBurst, er }) => isBurst ? emblemBonus(er) : 0,
  },
  noblesse: { twoBurst: .2, castAtk: state => state.noblesse ? fixedBuffs.noblesse.value : 0 },
  '14002': { aura: (_, electro) => electro ? .35 : 0 },
  '14003': { aura: pyro => pyro ? .35 : 0 },
  '10013': { selfHeal: true },
  '10001': {
    two({ add }) { add("atkPct", 0.18); },
    four({ result }) { result.chargedCR += 0.3; },
  },
  '10002': {
    two({ add }) { add("atkPct", 0.18); },
    four({ result, v }) { result.all += v("brave") * fixedBuffs.brave.value; },
  },
  '10003': {
    two({ add }) { add("defPct", 0.3); },
  },
  '10005': {
    two({ add }) { add("cr", 0.12); },
    four({ add, v }) { add("cr", v("berserker") * fixedBuffs.berserker.value); },
  },
  '10006': {
    two({ result }) {
      result.normal += 0.15;
      result.charged += 0.15;
    },
    four({ result, v }) {
      result.normal += v("martial") * fixedBuffs.martial.value;
      result.charged += v("martial") * fixedBuffs.martial.value;
    },
  },
  '10007': {
    two({ add }) { add("em", 80); },
    four({ add, v }) { add("em", v("instructor") * fixedBuffs.instructor.value); },
  },
  '10008': {
    two({ result }) { result.skill += 0.2; },
  },
  '10009': {
    two({ add }) { add("er", 0.2); },
  },
  '10010': {
    selfHeal: true,
    two({ add }) { add("hp", 1000); },
  },
  '10011': {
    selfHeal: true,
    two({ add }) { add("def", 100); },
  },
  '10012': {
    two({ add }) { add("er", 0.2); },
  },
  '14004': {
    two({ add }) { add("healing", 0.15); },
  },
  '15005': {
    four({ result }) { result.superconduct += 0.4; },
  },
  '15006': {
    four({ result }) { result.melt += 0.15; },
  },
  '15008': {
    two({ add }) { add("physical", 0.25); },
    four({ result, v }) { result.charged += v("bloodstained") * fixedBuffs.bloodstained.value; },
  },
  '15014': {
    four({ add, v }) { add("cryo", v("petra") * fixedBuffs.petra.value); },
  },
  '15015': {
    four({ result, v }) {
      result.normal += v("bolide") * fixedBuffs.bolide.value;
      result.charged += v("bolide") * fixedBuffs.bolide.value;
    },
  },
  '15016': {
    four({ result, v }) {
      result.normal += v("depth") * fixedBuffs.depth.value;
      result.charged += v("depth") * fixedBuffs.depth.value;
    },
  },
  '15017': {
    two({ add }) { add("hpPct", 0.2); },
    four({ add, v }) { add("atkPct", v("tenacity") * fixedBuffs.tenacity.value); },
  },
  '15018': {
    two({ add }) { add("physical", 0.25); },
    four({ add, v }) {
      const { atkPct, physical } = stackEffects[15018](v("pale"))
      add("atkPct", atkPct)
      if (physical) add("physical", physical)
    },
  },
  '15021': {
    two({ add }) { add("defPct", 0.3); },
    team({ add, triggers }) { if (triggers.ptHusk) add("defPct", stackEffects[15021](triggers.ptHusk).defPct); },
  },
  '15022': {
    proc(proc) {
      proc(
        "set-clam",
        "海染砗磲 · 泡沫爆炸",
        clamRate,
        "输入记录治疗量 × 90%，只经过物理抗性，不暴击、不经过防御或普通伤害加成",
        { scaling: "治疗量", clam: true },
      );
    },
    two({ add }) { add("healing", 0.15); },
  },
  '15023': {
    two({ add }) { add("atkPct", 0.18); },
    four({ add, v }) { if (v("vermillion")) add("atkPct", stackEffects[15023](v("vermillionStacks")).atkPct); },
  },
  '15024': {
    two({ add }) { add("atkPct", 0.18); },
    four({ result, v }) { if (v("echoes")) result.normalAtkFlat = echoRate; },
  },
  '15026': {
    two({ add }) { add("em", 80); },
    team({ add, triggers }) {
      const { atkPct, em } = gildedBonuses(triggers.ptGilded ?? 0, triggers.ptGildedSame, triggers.ptGildedOther)
      add('atkPct', atkPct)
      add('em', em)
    },
  },
  '15027': {
    four({ result, v }) {
      result.normal += v("desert") * fixedBuffs.desert.value;
      result.charged += v("desert") * fixedBuffs.desert.value;
      result.plunge += v("desert") * fixedBuffs.desert.value;
    },
  },
  '15028': {
    two({ add }) { add("em", 80); },
  },
  '15029': {
    four({ add, v }) { add("atkPct", stackEffects[15029](v("nymph")).atkPct); },
  },
  '15030': {
    two({ add }) { add("hpPct", 0.2); },
    four({ result, v }) {
      result.skill += glowBase + stackEffects[15030](v("vourukasha")).skills;
      result.burst += glowBase + stackEffects[15030](v("vourukasha")).skills;
    },
  },
  '15031': {
    two({ result }) {
      result.normal += 0.15;
      result.charged += 0.15;
    },
    four({ add, v }) { add("cr", stackEffects[15031](v("marechaussee")).cr); },
  },
  '15032': {
    two({ result }) { result.skill += 0.2; },
    four({ result }) { result.skill += 0.25; },
    team({ result, triggers }) { if (triggers.ptTroupe) result.skill += fixedBuffs.ptTroupe.value; },
  },
  '15033': {
    two({ add }) { add("healing", 0.15); },
    four({ result, v, canSelfHeal, b }) { if (canSelfHeal(b) && v("songWave")) result.flat += stackEffects[15033](v("songHeal")).flat; },
  },
  '15034': {
    two({ add }) { add("atkPct", 0.18); },
  },
  '15035': {
    two({ add }) { add("atkPct", 0.18); },
    four({ result, v }) { result.all += stackEffects[15035](v("whimsy")).bonus; },
  },
  '15036': {
    two({ add }) { add("atkPct", 0.18); },
    four({ result, v }) { result.all += stackEffects[15036](v("reverie")).bonus; },
  },
  '15037': {
    four({ add, v }) { add("cryo", v("scroll") * fixedBuffs.scroll.value); },
  },
  '15039': {
    two({ result }) { result.plunge += 0.25; },
    four({ result, v }) { result.plunge += stackEffects[15039](v("longNight")).plunge; },
  },
  '15040': {
    two({ add }) { add("cryo", 0.15); },
    four({ result, v }) {
      if (v("finaleZero")) {
        const { normal, burst } = finaleBonuses(v("finaleNormal"), v("finaleBurst"))
        result.normal += normal
        result.burst += burst
      }
    },
  },
  '15041': {
    two({ add }) { add("em", 80); },
    team: night.apply,
  },
  '15042': {
    two({ add }) { add("er", 0.2); },
    team: serenade.apply,
  },
  '15043': {
    two({ add }) { add("em", 80); },
  },
  '15044': {
    two({ add }) { add("atkPct", 0.18); },
    four({ add, v }) { add("atkPct", v("winds") * fixedBuffs.winds.value); },
  },
  '15045': {
    two({ add }) { add("er", 0.2); },
  },
  '15046': {
    superconductCrit: .16,
    two({ add }) { add("atkPct", 0.18); },
    four({ result, e }) {
      result.superconduct += 0.8;
      if (e.superconductActive) result.targetCR += 0.16;
    },
  },
  '15047': {
    two({ add }) { add("atkPct", 0.18); },
  },
  '15048': {
    two({ add }) { add("atkPct", 0.18); },
  },
  '15049': {
    two({ add }) { add("atkPct", 0.18); },
    four({ result, v }) { result.cryoCR += v("epochalSpark") * fixedBuffs.epochalSpark.value; },
  },
  '15050': {
    two({ add }) { add("er", 0.2); },
    four({ result }) {
      result.skill += 0.25;
      result.burst += 0.25;
    },
  },
}

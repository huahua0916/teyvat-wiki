import { display,
  A, E, Q, active, bonus, chargedAction, choice, copy, field, flat, gate, gated, hide, infuse,
  independentPolestar, inPolarField, mod, note, passive, scale, shred, stacks, stat, stellarStrike, strike, talent, toggle, unlock,
  when, type Condition, type Effect, type State,
} from '../schema.ts'
import type { Element, Stellar } from '../../contract.ts'

// The account unlock also controls the permanent resonance bonuses in the
// loadout panel. An old saved blade switch must never bypass that unlock.
const unlocked = (s: State) =>
  (s.scene.values['party.travelerUnlocked'] ?? s.scene.partyTraits?.travelerUnlocked) === 1
const onField = (s: State) => !s.scene.values.backstage
const charged = [A(6), A(7)]
function blade(name: string, hint: string, element: Element, ratio: number, ...effects: Effect[]) {
  return active(unlocked, toggle('blade', '重击 · ' + name, hint,
    infuse(element, charged), flat(charged, scale('atk', ratio)), ...effects))
}
function followUp(key: string, label: string, element: Element, ratio: number) {
  return strike('normal.' + key, label, 'normal', element, ratio, 'atk', 'charged')
}

const absorption = ['pyro', 'hydro', 'electro', 'cryo'] as const
const elements = ['火', '水', '雷', '冰']
const blades = ['无', '火水', '火雷', '火冰', '水雷', '水冰', '雷冰', '火水雷', '火水冰', '火雷冰', '水雷冰', '火水雷冰']
const wind: Condition[] = [
  active(unlocked, choice('windBlades', '重击 · 风旋', '每段风伤额外附加 60% 攻击力，每种晨风之刃追加一道剑风', blades, 1,
    when(s => !!s.n, infuse('anemo', charged)), flat(charged, s => s.n ? .6 * s.panel.atk : 0),
    ...absorption.map((el, i) => when(s => blades[s.n]!.includes(elements[i]!),
      followUp('wind.' + el, '风旋 · ' + elements[i] + '元素剑风', el, .5))))),
  gated('a1', '裂空之风', strike('normal.wind', '普攻末段 · 风刃', 'normal', 'anemo', .6)),
  // https://wiki.biligame.com/ys/旅行者/风 (风涡剑，注 1): absorption uses 25% of each Anemo ratio.
  // KQM Palm Vortex, https://library.keqingmains.com/characters/anemo/traveler-anemo
  // T9: 5.10/7.14/74.80/81.60% vs 20.4/28.56/299.2/326.4%.
  choice('skillElement', '风涡剑 · 元素转化', '切割与爆风分别附加对应风伤倍率的 25%', ['无', ...elements], 0,
    ...absorption.flatMap((el, i) => ['初始切割', '最大切割', '初始爆风', '最大爆风'].map((label, index) =>
      when(s => s.n === i + 1 && (index > 0 || !!s.get('firstCut')),
        strike('skill.absorb' + (index + 1), label + ' · 附加元素伤害', 'skill', el,
          talent('skill', index + 1, .25)))))),
  active(s => !!s.get('skillElement'), toggle('firstCut', '初始切割期间已转化', '本次初始切割附加相应元素伤害')),
  choice('burstElement', '风息激荡 · 元素转化', '龙卷风附加对应元素伤害，期间只能转化一次', ['无', ...elements], 0,
    ...absorption.map((el, i) => when(s => s.n === i + 1,
      strike('burst.absorb', '龙卷风 · 附加元素伤害', 'burst', el, talent('burst', 2))))),
  unlock('c6', toggle('gust', '六命 · 风息激荡已命中', '降低 20% 风抗，转化后也降低对应元素抗性',
    shred('anemo', .2), ...absorption.map((el, i) => when(s => s.get('burstElement') === i + 1, shred(el, .2))))),
]

const rock: Condition[] = [
  blade('岩坠', '消耗 3 层古岩之刃，每段岩伤额外附加 120% 攻击力', 'geo', 1.2),
  gated('a4', '狂乱的崩岩', strike('normal.rock', '普攻末段 · 崩毁', 'normal', 'geo', .6)),
  unlock('c1', toggle('walls', '一命 · 处于岩嶂包围中', '暴击率提高 10%', stat('cr', .1))),
  unlock('c2', toggle('destroyed', '二命 · 荒星被摧毁', '额外爆炸造成等同于星陨剑的岩伤',
    copy(E(1), 'skill.explosion', '荒星 · 摧毁爆炸'))),
]

const thunder: Condition[] = [
  blade('雷岚', '消耗 3 层万雷之刃，每段附加 100% 攻击力，3 秒后追加落雷', 'electro', 1,
    followUp('thunder', '雷岚 · 追加落雷', 'electro', 2)),
  toggle('amulet', '已拾取丰穰勾玉', '提高充能效率，解锁回响的轰雷后额外计入原充能效率的 10%',
    stat('er', s => s.param('skill', 4) + (s.a >= 4 ? .1 * s.panel.er : 0), 'late')),
  unlock('c2', toggle('lightning', '二命 · 威光落雷已命中', '8 秒内降低敌人 15% 雷抗', shred('electro', .15))),
  gated('c6', '六命 · 每第三次威光落雷', copy(Q(2), 'burst.strong', '六命 · 强化威光落雷', 2)),
]

const lotus: Condition[] = [
  blade('草惠', '消耗 3 层兰草之刃，每段附加 80% 攻击力，第 4 和 8 秒各触发一次莲台，按重击计算', 'dendro', .8,
    followUp('lotus', '蔓草莲台', 'dendro', 1.2)),
  choice('lotus', '草灯莲 · 莲光幻变', '雷转化提高攻击频率，火转化后激烈爆发并消失', ['无', '水', '雷', '火'], 2,
    when(s => s.n !== 3, hide(Q(2)))),
  active(onField, unlock('a1', stacks('lotusLight', '莲光遍照层数', c => '每层提高 6 点精通，至多 10 层' + (c >= 4 ? '，四命幻变后额外获得 5 层' : ''), 10,
    display(stat('em', s => 6 * Math.min(10, s.n + (s.c >= 4 && s.get('lotus') ? 5 : 0))), '精通', 60),
    gate('c6', when(s => !!s.n || !!s.get('lotus'), stat('dendro', .12))),
    ...(['hydro', 'electro', 'pyro'] as const).map((el, i) =>
      gate('c6', when(s => s.get('lotus') === i + 1, stat(el, .12))))))),
  gated('a4', '繁庑的丛草', bonus('skill', scale('em', .0015)), bonus('burst', scale('em', .001))),
]

const water: Condition[] = [
  blade('水狱', '消耗 3 层众水之刃，每段水伤额外附加 150% 攻击力', 'hydro', 1.5),
  active(s => !!s.get('blade'), toggle('waterHalf', '水狱 · 生命值不低于 50%', '消耗 10% 生命上限，每段再附加 100% 攻击力',
    flat(charged, scale('atk', 1)))),
  toggle('torrent', '长按水纹剑', '长按时持续发射露滴，松开时释放喷发激流'),
  active(s => !s.get('torrent'), passive('点按水纹剑', hide(E(1)))),
  active(s => !!s.get('torrent'), toggle('surplus', '露滴 · 生命值高于 50%', '触发充盈，基于生命上限提高本次露滴伤害',
    flat(E(1), s => s.panel.hp * s.param('skill', 6)))),
  active(s => !!s.get('torrent'), unlock('a4', field('drain', '充盈耗血次数',
    '按本次累计耗血的 45% 提高喷发激流伤害，至多 5000 点', 6, 6, [
      display(flat(E(2), s => Math.min(5000, .45 * s.n * s.param('skill', 5) * s.panel.hp)),'喷发激流附加值', 5000, undefined,
        {stat:'hp',full:s=>5000/(.45*s.n*s.param('skill',5))}),
    ], { unit: '次' }))),
]

const fire: Condition[] = [
  blade('火噬', '消耗 2 层圣火之刃，每段夜魂性质火伤额外附加 200% 攻击力', 'pyro', 2),
  unlock('c1', toggle('nightsoul', '夜魂加持', c=>'一命在场时增伤 15%'+(c>=6?'，六命时普攻、重击和下落转为火伤并提高 40% 暴伤':''),
    when(onField, bonus('all', .15)), gate('c6', infuse('pyro')), gate('c6', mod('attacks', 'cd', .4)))),
  unlock('c4', toggle('blaze', '四命 · 已施放灼火燎原', '9 秒内提高 20% 火伤', stat('pyro', .2))),
]

const frost = (s: State) => Math.min(s.param('burst', 5), s.get('frost') + 2 * s.get('blade'))
// Javelins have distinct template indexes for regular, Stellar-Conduct and
// Stellar Swirl. Freezing Ice retains the owner's normal attack level.
// https://library.keqingmains.com/characters/cryo/traveler-cryo
function starIce(variant: Stellar, label: string, param: number): Condition {
  const prefix = 'normal.' + variant
  return passive('辉映 · ' + label,
    hide(Q(1)), stellarStrike('burst.' + variant, label + ' · 投矛', 'burst', variant, 'cryo',
      s => s.param('burst', param) + frost(s) * s.param('burst', param + 1)),
    when(s => !!s.get('blade'), hide(charged)),
    ...[6, 7].map((n, i) => when(s => !!s.get('blade'),
      chargedAction(stellarStrike(prefix + n, label + ' · 冰凝第 ' + (i + 1) + ' 击', 'normal', variant, 'cryo',
        s => s.param('normal', n) + 1.4)))),
  )
}
const ice: Condition[] = [
  choice('radiance', '辉映状态', '星烁状态下投矛与冰凝改为对应星烁反应伤害', ['无', '星超导', '星扩散'], 0),
  blade('冰凝', '开启后投矛多计 2 层寒辉，冰凝重击另计 140% 攻击力', 'cryo', 1.4),
  ...independentPolestar(),
  active(inPolarField, unlock('a1', toggle('crystal', '自锐的凛冰 · 栗烈寒星存在',
    '普攻、重击和下落转为冰伤，并附加 80% 攻击力，冰凝除外', infuse('cryo'),
    flat(['normal', 'plunge'], scale('atk', .8)), when(s => !s.get('blade'), flat(charged, scale('atk', .8)))))),
  active(onField, unlock('c2', choice('iceHit', '二命 · 冰晶命中', '5 秒内提高 60 点精通，触发星烁后改为 120 点',
    ['未命中', '已命中', '已触发星烁'], 1, stat('em', s => 60 * s.n)))),
  stacks('frost', '冰晶积攒的寒辉', '每层按爆发倍率提高投矛单次伤害，冰凝额外计 2 层，合计至多 8 层', 8,
    flat(Q(1), s => frost(s) * s.param('burst', 2) * s.panel.atk)),
  active(s => s.get('radiance') === 1, starIce('starSuperconduct', '星超导', 8)),
  active(s => s.get('radiance') === 2, starIce('starSwirl', '星扩散', 10)),
  passive('星耀祝礼 · 幻变冰镜', mod('stellar', 'baseBonus', scale('atk', .000035, .07)),
    note('投矛与冰凝每次只结算一种伤害。极星辉域内可触发自锐的凛冰。')),
]

// Aether and Lumine share mechanics but not all normal attack coefficients.
// Hits and talent boosts always resolve through the exact variant key.
const variants = { 风: wind, 岩: rock, 雷: thunder, 草: lotus, 水: water, 火: fire, 冰: ice }
export const traveler: Record<string, Condition[]> = Object.fromEntries(
  ['10000005', '10000007'].flatMap(id => Object.entries(variants).map(([el, rules]) => [id + '-' + el, rules])),
)

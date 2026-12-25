export const partyElementTypes = ['火', '水', '雷', '冰', '风', '岩', '草'];
export interface PartyInput {
  teamEnabled?: boolean;
  partyElements?: string[];
  partyTraits?: Record<string, number>;
}

export function soloParty(input: PartyInput): PartyInput {
  const account = Object.entries(input.partyTraits ?? {}).filter(([key]) =>
    key === 'witch' || key === 'travelerUnlocked' || key.startsWith('visited'));
  return { teamEnabled: false, partyElements: [], partyTraits: Object.fromEntries(account) };
}

export function partyPresets(element: string) {
  const presets: Record<string, string> = {
    双火: element === '火' ? '火水风' : '火火风',
    双水: element === '水' ? '水火风' : '水水岩',
    双冰: element === '冰' ? '冰水风' : '冰冰水',
    双雷: element === '雷' ? '雷草风' : '雷雷草',
    双草: element === '草' ? '草水雷' : '草草水',
    双岩: element === '岩' ? '岩水风' : '岩岩水',
    双风: '风水火', 三冰: '冰冰风', 双水双火: element === '火' ? '水水火' : '火火水',
  };
  const choices: Record<string, string[]> = {
    火: ['双水', '双火', '双水双火'], 冰: ['双冰', '双火', '三冰'],
    水: ['双水', '双火', '双水双火'], 雷: ['双火', '双雷', '双草'],
    风: ['双风', '双火', '双水'], 岩: ['双岩', '双火', '双水'], 草: ['双草', '双雷', '双水'],
  };
  return (choices[element] ?? []).map(name => ({ name, elements: [...presets[name]!] }));
}

export function elementSlots(input?: string[]) {
  return Array.from({ length: 3 }, (_, i) => {
    const element = input?.[i] ?? '';
    return partyElementTypes.includes(element) ? element : '';
  });
}

type ResonanceEffect = {
  name: string;
  bonuses?: { atkPct?: number; hpPct?: number; em?: number };
  other?: Record<string, number>;
  note?: string;
};
const resonances: Record<string, ResonanceEffect> = {
  火: { name: '热诚之火', bonuses: { atkPct: .25 } },
  水: { name: '愈疗之水', bonuses: { hpPct: .25 } },
  雷: { name: '强能之雷', note: '产球效果需要触发元素反应' },
  冰: { name: '粉碎之冰', note: '仅对冰附着或冻结目标增加暴击率' },
  风: { name: '迅捷之风', other: { '移动速度': 10, '体力消耗': -15, '技能冷却时间': -5 } },
  岩: { name: '坚定之岩', other: { '护盾强效': 15 } },
  草: { name: '蔓生之草', bonuses: { em: 50 } },
  异: { name: '交织之护', other: { '所有元素抗性': 15, '物理抗性': 15 } },
};

// Each resonance can occur only once, even with four identical elements.
function elementalResonance(team: string[]) {
  const active = team.length === 4
    ? partyElementTypes.filter(el => team.filter(member => member === el).length >= 2)
    : [];
  if (new Set(team).size === 4) active.push('异');
  const effects = active.map(el => resonances[el]!);
  return { effects, cryo: active.includes('冰') };
}
export type Resonance = ReturnType<typeof elementalResonance>;

// Counts refer only to teammates. A passive that includes the wearer adds them once.
export function equipmentParty(input: PartyInput, wearer = '冰') {
  const elements = elementSlots(input.partyElements).filter(Boolean);
  const same = elements.filter(el => el === wearer).length;
  const other = elements.length - same;
  function value(key: string, max: number) {
    const n = input.partyTraits?.[key] ?? 0;
    return Number.isInteger(n) ? Math.max(0, Math.min(max, n)) : 0;
  }
  return {
    count: elements.length, same, other,
    resonance: elementalResonance([wearer, ...elements]),
    liyue: value('liyue', elements.length),
    fontaine: value('fontaine', elements.length),
    chain: other + value('natlan', same),
    energy: value('energy', 300),
    moon: value('moon', 2),
    elements: [...new Set([wearer, ...elements])],
  };
}

type Team = Pick<ReturnType<typeof equipmentParty>, 'same' | 'other' | 'chain'>;
export function bowPartyEffects(id: number, rank: number, party: Team, natlanWearer = false) {
  const scale = 1 + (rank - 1) * .25;
  const effect = { atkPct: 0, em: 0, charged: 0, burst: 0, speed: 0, hand: 0, stage: 0 };
  switch (id) {
    case 15512: // 最初的大魔术
      effect.hand = Math.min(3, party.same + 1);
      effect.stage = Math.min(3, party.other);
      effect.atkPct = effect.hand * .16 * scale;
      if (effect.stage) effect.speed = ([4, 7, 10][effect.stage - 1]! + 2 * (rank - 1)) / 100;
      break;
    case 15435:
      effect.em = 64 * scale * party.same;
      effect.atkPct = .12 * scale * party.other;
      break;
    case 15514:
      effect.charged = [0, .2, .48][Math.min(2, party.other)]! * scale;
      effect.burst = [0, .1, .24][Math.min(2, party.other)]! * scale;
      break;
    case 15431: {
      const count = party.chain + Number(natlanWearer);
      effect.atkPct = count * .048 * scale;
      if (count >= 3) effect.em = 24 * scale;
      break;
    }
  }
  return effect;
}

// Traveler progression is independent of the three active teammates.
export function travelerElements(input: PartyInput, current: string) {
  return partyElementTypes.filter(el => el === current || input.partyTraits?.['visited' + el] === 1);
}

// The wearer's own Moon Sign is known. Teammates' elements alone do not
// identify their Moon Signs, so only offer levels the current party can reach.
const moonCharacters = new Set(['10000116', '10000119', '10000120', '10000121', '10000122',
  '10000124', '10000125', '10000126', '10000127', '10000130']);
export function loadoutMoonSign(id: string, party: ReturnType<typeof equipmentParty>) {
  const min = Number(moonCharacters.has(id));
  const max = Math.min(2, min + party.count);
  return { min, max, level: Math.max(min, Math.min(max, party.moon)) };
}

import catalog from '../data/catalog.json' with {type:'json'};
import { artifactCatalog, artifactLevelCap } from './my-artifacts.ts';
import { mainStats, subStats, type Affix, type Stat } from './artifact-stats.ts';

export const panelPropertyIds = {
  hp:2000, atk:2001, def:2002, em:28, cr:20, cd:22, er:23,
  physical:30, pyro:40, electro:41, hydro:42, dendro:43, anemo:44, geo:45, cryo:46,
} as const;
export type PanelStat = keyof typeof panelPropertyIds;
export type ShowcasePanel = Partial<Record<PanelStat, number>>;
export interface ShowcasePiece {
  set: string;
  rarity: number;
  level: number;
  main: Affix;
  subs: (Affix & {shown: number; precision: 'uid' | 'flat'; upgrades?: number})[];
}
export interface CharacterShowcase {
  uid: string;
  nickname?: string;
  at: string;
  uidAddedAt?: number;
  rosterPosition?: number;
  offShowcase?: boolean;
  level: number;
  ascension: number;
  con: number;
  weaponId: number;
  weaponLevel: number;
  weaponAscension: number;
  refine: number;
  artifacts: (ShowcasePiece | null)[];
  talents?: number[];
  panel?: ShowcasePanel;
  weaponStats?: Affix[];
  travelerElement?: string;
}
// Read time, nickname, showcase position, panel and substat order can all change
// independently of the equipment. Only editable loadout data identifies a set.
export function showcaseBuildKey(g: CharacterShowcase) {
  return JSON.stringify([
    g.travelerElement, g.level, g.ascension, g.con, g.talents,
    g.weaponId, g.weaponLevel, g.weaponAscension, g.refine,
    g.artifacts.map(p => p && [
      p.set, p.rarity, p.level, p.main.stat, p.main.value,
      p.subs.map(s => [s.stat, s.value]).sort(),
    ]),
  ]);
}

export interface ShowcaseMember {
  id: string;
  name: string;
  gear: CharacterShowcase | null;
  issue?: string;
}
export interface CharacterShowcaseResult { uid: string; nickname?: string; members: ShowcaseMember[]; public: boolean }

export function showcaseNickname(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 128) return;
  return value.trim() || undefined;
}

export const showcaseWeapons = new Map(catalog.entries.filter(e => e.kind === 'weapons').map(e => [Number(e.id), e]));
const validInt = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi;
const validValue = (n: number) => Number.isFinite(n) && n > 0 && n <= 100000;
export function validateShowcase(value: unknown): CharacterShowcase {
  const p = value as CharacterShowcase;
  const fail = () => { throw new Error('展柜角色或装备数据不完整。'); };
  if (!p || typeof p.uid !== 'string' || !/^\d{9,10}$/.test(p.uid) ||
      typeof p.at !== 'string' || !p.at.length || p.at.length > 64 ||
      !validInt(p.level,1,100) || !validInt(p.ascension,0,6) || !validInt(p.con,0,6) ||
      !showcaseWeapons.has(p.weaponId) || !validInt(p.weaponLevel,1,100) ||
      !validInt(p.weaponAscension,0,6) || !validInt(p.refine,1,5) ||
      !Array.isArray(p.artifacts) || p.artifacts.length !== 5) return fail();
  if (p.talents !== undefined && (!Array.isArray(p.talents) || p.talents.length !== 3 || !p.talents.every(n => validInt(n,1,20)))) return fail();
  let panel: ShowcasePanel | undefined;
  if (p.panel !== undefined) {
    if (!p.panel || typeof p.panel !== 'object' || Array.isArray(p.panel)) return fail();
    panel = {};
    for (const key of Object.keys(panelPropertyIds) as PanelStat[]) {
      const n = p.panel[key];
      if (n === undefined) continue;
      if (!Number.isFinite(n)) return fail();
      panel[key] = n;
    }
  }
  const weaponStats = p.weaponStats;
  if (weaponStats !== undefined && (!Array.isArray(weaponStats) || weaponStats.length > 2 ||
      !weaponStats.every((row, i) => row && (i === 0 ? row.stat === 'atk' : [...subStats, 'physical' as Stat].includes(row.stat)) && validValue(row.value)))) return fail();
  if (p.travelerElement !== undefined && !['风','火','水','雷','草','冰','岩','无'].includes(p.travelerElement)) return fail();
  const artifacts = p.artifacts.map((piece, slot) => {
    if (piece === null) return null;
    const set = artifactCatalog.find(s => s.id === piece?.set);
    if (!piece || !set?.slots.includes(slot) ||
        !(set.rarities.includes(piece.rarity) || set.rarityExceptions?.some(x => x.slot === slot && x.rarity === piece.rarity)) ||
        !validInt(piece.level,0,artifactLevelCap(piece.rarity)) || !mainStats[slot]?.includes(piece.main?.stat) ||
        !validValue(piece.main.value) || !Array.isArray(piece.subs) || piece.subs.length > 4) return fail();
    const seen = new Set([piece.main.stat]);
    const subs = piece.subs.map(row => {
      if (!row || !subStats.includes(row.stat) || seen.has(row.stat) || !validValue(row.value) ||
          !validValue(row.shown) || !['uid','flat'].includes(row.precision)) return fail();
      if (row.upgrades !== undefined && !validInt(row.upgrades,0,5)) return fail();
      seen.add(row.stat);
      return {stat:row.stat, value:row.value, shown:row.shown, precision:row.precision, ...(row.upgrades !== undefined ? {upgrades:row.upgrades} : {})};
    });
    return {set:piece.set, rarity:piece.rarity, level:piece.level, main:{stat:piece.main.stat,value:piece.main.value}, subs};
  });
  const nickname = showcaseNickname(p.nickname);
  return {uid:p.uid, at:p.at, level:p.level, ascension:p.ascension, con:p.con, weaponId:p.weaponId,
    weaponLevel:p.weaponLevel, weaponAscension:p.weaponAscension, refine:p.refine, artifacts,
    ...(nickname ? {nickname} : {}),
    ...(Number.isSafeInteger(p.uidAddedAt) && p.uidAddedAt! >= 0 ? {uidAddedAt:p.uidAddedAt} : {}),
    ...(Number.isSafeInteger(p.rosterPosition) && p.rosterPosition! >= 0 ? {rosterPosition:p.rosterPosition} : {}),
    ...(p.offShowcase === true ? {offShowcase:true} : {}),
    ...(panel && Object.keys(panel).length ? {panel} : {}),
    ...(weaponStats?.length ? {weaponStats:weaponStats.map(({stat,value}) => ({stat,value}))} : {}),
    ...(p.travelerElement ? {travelerElement:p.travelerElement} : {}),
    ...(p.talents ? {talents:[...p.talents]} : {})};
}

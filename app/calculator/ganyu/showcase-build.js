import { defaultBuild, subStats, validateBuild } from '../engine.ts';
import { manualRow, renderedNumber, fillMaxMain } from './precision.js';
import { restoreEnemy } from './combat.js';

export const showcaseSetId = -3;

export function buildFromShowcase(c, record = c, avatarKey = 'ganyu') {
  const b = defaultBuild('当前配装');
  b.talentMode = 'effective';
  Object.assign(b, {
    avatarKey,
    level: c.level,
    ascension: c.ascension,
    constellation: c.con,
    talents: {
      normal: c.talents[0],
      skill: c.talents[1],
      burst: c.talents[2]
    },
    weaponId: c.weaponId ?? c.bow,
    weaponLevel: c.weaponLevel,
    weaponAscension: c.weaponAscension,
    refinement: c.refine,
    showcase: {
      uid: record.uid,
      at: record.at,
      ...(c.panel ? {panel: structuredClone(c.panel)} : {})
    }
  });
  c.artifacts.forEach((piece, i) => {
    if (!piece) return;
    const p = structuredClone(piece);
    p.subs = p.subs.map(row => row.precision === 'uid' || row.precision == null && p.rollsVerified ? {
      stat: row.stat,
      value: row.value,
      shown: row.shown ?? renderedNumber(row.stat, row.value),
      precision: 'uid'
    } : manualRow(p, row.stat, row.shown ?? row.value));
    delete p.rollsVerified;
    fillMaxMain(p, i);
    for (const key of subStats) {
      if (p.subs.length >= 4) break;
      if (key !== p.main.stat && !p.subs.some(row => row.stat === key)) p.subs.push({
        stat: key,
        value: 0
      });
    }
    b.artifacts[i] = p;
  });
  return b;
}
export function showcaseLoadout(gear, profile) {
  if (!gear?.talents) return null;
  if (profile?.character.variantElement && gear.travelerElement !== profile.character.variantElement) return null;
  const a = buildFromShowcase(gear, gear, profile?.avatarKey);
  if (validateBuild(a, profile).length) return null;
  return {id:showcaseSetId, version:1, name:'展柜配装', snapshot:{a, enemy:restoreEnemy()}};
}

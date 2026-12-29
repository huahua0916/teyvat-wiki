import values from '../../domain/artifact-values.json' with { type: 'json' };
import { ascensionRanges, type Artifact, type Build } from '../engine.ts';

export function levelKey(level: number, ascension: number) {
  return level + '/' + (level > 90 ? level : ascensionRanges[ascension]![1]);
}

// Legacy builds saved base talent levels. Only convert them on entry, so changing
// a constellation in the trial never edits any of the three user-selected levels.
export function trialActor(build: Build) {
  const bonus = (threshold: number) =>
    build.talentMode !== 'effective' && build.constellation >= threshold ? 3 : 0;
  return {
    rank: levelKey(build.level, build.ascension),
    constellation: build.constellation,
    normal: build.talents.normal,
    skill: build.talents.skill + bonus(5),
    burst: build.talents.burst + bonus(3),
  };
}

const names = {
  cr: '暴击率',
  cd: '暴击伤害',
  atkPct: '攻击力 %',
  em: '元素精通',
  er: '元素充能效率',
  hpPct: '生命值 %',
  defPct: '防御力 %',
  atk: '固定攻击力',
  hp: '固定生命值',
  def: '固定防御力',
};
type RollKey = keyof typeof names;
const rollTypes = (Object.keys(names) as RollKey[]).map((k) => {
  const tiers = values.sub[5][k];
  const avg = tiers.reduce((a, b) => a + b, 0) / (tiers.length * 100);
  return { k, label: names[k], avg, percent: !['atk', 'hp', 'def', 'em'].includes(k) };
});

export function trialRolls(artifacts: Artifact[], counts: Partial<Record<RollKey, number>>) {
  return rollTypes.map(({ k, label, avg, percent }) => {
    const total = artifacts.reduce(
      (sum, piece) => sum + piece.subs.reduce((acc, r) => acc + (r.stat === k ? r.value : 0), 0),
      0
    );
    const min = -Math.floor((total + 1e-8) / avg);
    const req = counts[k] ?? 0;
    const n = Math.max(min, req);
    const value = n * avg;
    const abs = Math.abs(value);
    const formatted = percent
      ? (Math.round(abs * 10 + 1e-8) / 10).toFixed(1) + '%'
      : String(Math.round(abs + 1e-8));
    return { k, label, avg, percent, value, n, req, min, delta: (n > 0 ? '+' : n < 0 ? '−' : '') + formatted };
  });
}

import { mainStats, type Stat } from './artifact-stats.ts';
import { validateArtifact, type ArtifactInput } from './my-artifacts.ts';

// In-game displayed values at +16 / +20. Flat values, including EM, use integer display.
// Reference: https://gacha-data.com/genshin-impact/artifact_main_stats/
const maxMainValues: Record<4 | 5, Partial<Record<Stat, number>>> = {
  4: { hp: 3571, atk: 232, hpPct: 34.8, atkPct: 34.8, defPct: 43.5, em: 139,
    er: 38.7, cr: 23.2, cd: 46.4, healing: 26.8, physical: 43.5,
    pyro: 34.8, hydro: 34.8, cryo: 34.8, electro: 34.8, anemo: 34.8, geo: 34.8, dendro: 34.8 },
  5: { hp: 4780, atk: 311, hpPct: 46.6, atkPct: 46.6, defPct: 58.3, em: 187,
    er: 51.8, cr: 31.1, cd: 62.2, healing: 35.9, physical: 58.3,
    pyro: 46.6, hydro: 46.6, cryo: 46.6, electro: 46.6, anemo: 46.6, geo: 46.6, dendro: 46.6 },
};
export function fullLevelMainValue(rarity: number, slot: number, stat: Stat): number {
  if ((rarity !== 4 && rarity !== 5) || !mainStats[slot]?.includes(stat))
    throw new Error('仅支持四星、五星圣遗物，请选择有效的主词条。');
  return maxMainValues[rarity][stat]!;
}

// Entry-only validation: old backups and existing records remain readable and lockable.
export function prepareFullLevelArtifact(input: ArtifactInput): ArtifactInput {
  const value = fullLevelMainValue(input.rarity, input.slot, input.main.stat);
  if (input.subs.length !== 4) throw new Error('请填写四条副词条。');
  return validateArtifact({ ...input, level: input.rarity === 5 ? 20 : 16, main: { stat: input.main.stat, value } });
}

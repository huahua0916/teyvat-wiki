import type { Artifact, Build, Enemy } from '../engine';

export interface LoadoutSnapshot {
  a: Build;
  enemy: Enemy;
  partyElements?: string[];
  partyTraits?: Record<string, number>;
}

export function mountGanyuCalculator(
  root: HTMLElement,
  onArtifacts: (artifacts: Artifact[]) => void,
  imageUrl: (src: string) => string,
  apiUrl: string,
  options?: { initial?: LoadoutSnapshot; readOnly?: boolean; managed?: boolean; startOnDamage?: boolean; hasOriginal?: boolean; onDraftChange?: () => void },
): {
  isDamage(): boolean;
  snapshot(): LoadoutSnapshot;
  applyArtifacts(artifacts: Artifact[]): void;
  destroy(): void;
};

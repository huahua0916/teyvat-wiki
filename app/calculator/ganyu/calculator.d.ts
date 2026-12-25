import type { Artifact, Build, Enemy } from '../engine';
import type { LoadoutProfile } from '../loadout';

export interface LoadoutSnapshot {
  a: Build;
  enemy: Enemy;
  partyElements?: string[];
  partyTraits?: Record<string, number>;
  teamEnabled?: boolean;
  inactiveParty?: Pick<LoadoutSnapshot, 'partyElements' | 'partyTraits'>;
}

export function mountGanyuCalculator(
  root: HTMLElement,
  imageUrl: (src: string) => string,
  options: {
    profile: LoadoutProfile;
    initial?: LoadoutSnapshot;
    readOnly?: boolean;
    managed?: boolean;
    startOnDamage?: boolean;
    onDraftChange?: () => void;
  },
): {
  isDamage(): boolean;
  snapshot(): LoadoutSnapshot;
  applyArtifacts(artifacts: Artifact[]): void;
  destroy(): void;
};

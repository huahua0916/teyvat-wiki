import type { Artifact } from '../engine';
import type { LoadoutProfile } from '../loadout';
import type { SavedLoadout } from './loadout-store.js';

export function mountLoadoutWorkspace(
  root: HTMLElement,
  options: {
    owner: string;
    uid: string;
    profile: LoadoutProfile;
    records: SavedLoadout[];
    showcase: SavedLoadout | null;
    imageUrl: (src: string) => string;
    navigate: (page: string, id?: number) => void;
    onScreen: (page: string) => void;
  },
): {
  show(page: string, id?: number): void;
  canLeave(page?: string): boolean | Promise<boolean>;
  updateShowcase(record: SavedLoadout | null): void;
  applyArtifacts(pieces: Artifact[]): void;
  destroy(): void;
};

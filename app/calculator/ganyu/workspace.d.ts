import type { Artifact } from '../engine';
import type { SavedLoadout } from './loadout-store.js';

export function mountLoadoutWorkspace(
  root: HTMLElement,
  options: {
    owner: string;
    records: SavedLoadout[];
    showcase: SavedLoadout | null;
    imageUrl: (src: string) => string;
    apiUrl: string;
    navigate: (page: string, id?: number, replace?: boolean, session?: string) => void;
    editorParent: () => 'directory' | 'home';
    onArtifacts: (artifacts: Artifact[]) => void;
    onScreen: (page: string) => void;
  },
): {
  show(page: string, id?: number, session?: string): void;
  canLeave(page?: string, session?: string): boolean | Promise<boolean>;
  updateShowcase(record: SavedLoadout | null): void;
  applyArtifacts(pieces: Artifact[]): void;
  destroy(): void;
};

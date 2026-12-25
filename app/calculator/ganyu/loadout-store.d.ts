import type { LoadoutSnapshot } from './calculator.js';

export function loadoutArtifactSummary(build: LoadoutSnapshot['a']): string;

export interface SavedLoadout {
  id: number;
  uid?: string;
  version: number;
  name: string;
  snapshot: LoadoutSnapshot;
}
type Edit = Omit<SavedLoadout, 'id' | 'version'> & Partial<Pick<SavedLoadout, 'id' | 'version'>>;
type Assignment = Pick<SavedLoadout, 'id' | 'version'> & { assign: true };
export function loadoutUid(record: SavedLoadout): string;
export function savedLoadoutCounts(owner: string, uid: string): Promise<Map<string, number>>;
export function updateLoadouts(library: SavedLoadout[], changes: (Edit | Assignment)[], avatarKey: string, uid?: string): SavedLoadout[];
export function loadoutLibrary(
  owner: string,
  changes?: (Edit | Assignment)[],
  avatarKey?: string,
  uid?: string,
): Promise<SavedLoadout[]>;

import type { LoadoutSnapshot } from './calculator.js';

export interface SavedLoadout {
  id: number;
  version: number;
  name: string;
  snapshot: LoadoutSnapshot;
}
export function loadoutLibrary(
  owner: string,
  changes?: Array<Omit<SavedLoadout, 'id' | 'version'> & Partial<Pick<SavedLoadout, 'id' | 'version'>>>,
): Promise<SavedLoadout[]>;

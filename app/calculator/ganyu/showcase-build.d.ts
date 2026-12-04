import type { CharacterShowcase } from '../../domain/character-showcase';
import type { SavedLoadout } from './loadout-store.js';

export const showcaseSetId: number;
export function showcaseLoadout(gear?: CharacterShowcase): SavedLoadout | null;

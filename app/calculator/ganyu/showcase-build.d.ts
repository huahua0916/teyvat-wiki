import type { CharacterShowcase } from '../../domain/character-showcase';
import type { SavedLoadout } from './loadout-store.js';
import type { LoadoutProfile } from '../loadout';

export const showcaseSetId: number;
export function showcaseLoadout(gear?: CharacterShowcase, profile?: LoadoutProfile): SavedLoadout | null;

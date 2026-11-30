import { createCharacterStore } from '../lib/character-store';
import { readAuthConfig } from '../lib/auth';
let instance: ReturnType<typeof createCharacterStore> | undefined;
export function getCharacterStore() {
    return instance ??= createCharacterStore(readAuthConfig()).catch(error => { instance = undefined; throw error; });
}

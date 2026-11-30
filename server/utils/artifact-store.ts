import { createArtifactStore } from '../lib/artifact-store';
import { readAuthConfig } from '../lib/auth';
let instance: ReturnType<typeof createArtifactStore> | undefined;
export function getArtifactStore() {
    return instance ??= createArtifactStore(readAuthConfig()).catch(error => { instance = undefined; throw error; });
}

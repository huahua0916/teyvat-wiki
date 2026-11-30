import { getAccountAuth } from '../../utils/account-auth';
import { getArtifactStore } from '../../utils/artifact-store';
import { handleArtifactRequest } from '../../lib/artifact-request';
export default defineEventHandler(async (event) => {
    setHeader(event, 'Cache-Control', 'private, no-store');
    setHeader(event, 'Vary', 'Cookie');
    const { auth } = await getAccountAuth();
    return handleArtifactRequest(auth, await getArtifactStore(), toWebRequest(event));
});

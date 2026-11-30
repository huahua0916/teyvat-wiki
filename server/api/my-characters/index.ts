import { getAccountAuth } from '../../utils/account-auth';
import { getCharacterStore } from '../../utils/character-store';
import { handleCharacterRequest } from '../../lib/character-request';
export default defineEventHandler(async (event) => {
    setHeader(event, 'Cache-Control', 'private, no-store');
    setHeader(event, 'Vary', 'Cookie');
    const { auth } = await getAccountAuth();
    return handleCharacterRequest(auth, await getCharacterStore(), toWebRequest(event));
});

import { readAuthConfig } from '../lib/auth';
import { createWishStore } from '../lib/wish-store';
import { handleWishRequest } from '../lib/wish-request';
import { getAccountAuth } from '../utils/account-auth';

let store: ReturnType<typeof createWishStore> | undefined;
export default defineEventHandler(async event => {
  setHeader(event, 'Cache-Control', 'private, no-store');
  setHeader(event, 'Vary', 'Cookie');
  const { auth } = await getAccountAuth();
  store ??= createWishStore(readAuthConfig()).catch(error => { store = undefined; throw error; });
  return handleWishRequest(auth, await store, toWebRequest(event));
});

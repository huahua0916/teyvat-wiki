import type { AccountAuth } from './auth.ts';
import { BodyLimitError, readWishJson } from './wish-json.ts';
import type { WishStore } from './wish-store.ts';
import { readWishes, WishError, WISH_FILE_LIMIT, type WishChange } from '../../app/domain/wishes.ts';

const reply = (data: unknown, status = 200) => Response.json(data, {
  status, headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' },
});

async function readChange(request: Request) {
  const body = await readWishJson(request, WISH_FILE_LIMIT);
  if (!body || typeof body.revision !== 'string' || typeof body.owner !== 'string')
    throw new WishError('请重新载入抽卡记录。');
  let change: WishChange;
  if (request.method === 'DELETE') {
    if (typeof body.remove !== 'string' || !/^\d{9,10}$/.test(body.remove)) throw new WishError('UID 无效。');
    change = { remove: body.remove };
  } else {
    // Validate again and persist only UID, timezone and normalized wish fields.
    change = { add: readWishes({ hk4e: body.add }) };
  }
  return { owner: body.owner, revision: body.revision, change };
}

export async function handleWishRequest(auth: AccountAuth, store: WishStore, request: Request) {
  const { method, headers } = request;
  if (!['GET', 'POST', 'DELETE'].includes(method)) return reply({ message: '请求方式不支持。' }, 405);
  if (method !== 'GET') {
    if (headers.get('origin') !== auth.options.baseURL) return reply({ message: '请刷新页面后重试。' }, 403);
    if (headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json')
      return reply({ message: '请使用 JSON 格式。' }, 415);
  }
  const session = await auth.api.getSession({ headers });
  if (!session?.user.id) return reply({ message: '请先登录月海亭。' }, 401);
  const owner = session.user.id;
  if (method === 'GET') return reply({ owner, ...await store.get(owner) });
  try {
    const input = await readChange(request);
    if (input.owner !== owner) return reply({ message: '账号已切换，请刷新后再试。' }, 409);
    return reply({ owner, ...await store.update(owner, input.revision, input.change) });
  } catch (e) {
    if (e instanceof BodyLimitError) return reply({ message: '请将记录分批导入。' }, 413);
    if (e instanceof SyntaxError) return reply({ message: '记录格式错误。' }, 400);
    if (e instanceof WishError) return reply({ message: e.message }, 409);
    throw e;
  }
}

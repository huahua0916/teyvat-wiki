import { validateCharacter, CHARACTER_LIMIT, CharacterValidationError } from '../../app/domain/my-characters.ts';
import { showcaseNickname } from '../../app/domain/character-showcase.ts';
import { CharacterStoreError, type CharacterStore } from './character-store.ts';
import type { AccountAuth } from './auth.ts';
export async function handleCharacterRequest(auth: AccountAuth, store: CharacterStore, request: Request) {
    const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'Vary': 'Cookie' } });
    if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method))
        return reply({ message: '请求方式不支持。' }, 405);
    if (request.method !== 'GET') {
        if (request.headers.get('origin') !== auth.options.baseURL)
            return reply({ message: '访问地址不匹配，请刷新后重试。' }, 403);
        if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json')
            return reply({ message: '请求格式不正确。' }, 415);
    }
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user?.id)
        return reply({ message: '登录已过期，请重新登录。' }, 401);
    const userId = session.user.id;
    try {
        if (request.method === 'GET')
            return reply({ items: await store.list(userId) });
        const reader = request.body?.getReader();
        let size = 0;
        const chunks: Uint8Array[] = [];
        if (reader)
            while (true) {
                const part = await reader.read();
                if (part.done)
                    break;
                size += part.value.byteLength;
                if (size > 16000000) {
                    await reader.cancel();
                    return reply({ message: '提交的数据过大。' }, 413);
                }
                chunks.push(part.value);
            }
        const bytes = new Uint8Array(size);
        let offset = 0;
        for (const chunk of chunks) {
            bytes.set(chunk, offset);
            offset += chunk.length;
        }
        let body;
        try {
            body = JSON.parse(new TextDecoder().decode(bytes));
        }
        catch {
            return reply({ message: '请求数据格式不正确。' }, 400);
        }
        if (request.method === 'PATCH') {
            // A background lookup can outlive a login change in another tab.
            if (body?.owner !== userId) return reply({ message: '账号已切换。' }, 409);
            const input = body.nicknames;
            if (!input || typeof input !== 'object' || Array.isArray(input))
                return reply({ message: '展柜昵称无效。' }, 400);
            const names = new Map<string, string>();
            for (const [uid, value] of Object.entries(input)) {
                const name = showcaseNickname(value);
                if (!/^\d{9,10}$/.test(uid) || !name) return reply({ message: '展柜昵称无效。' }, 400);
                names.set(uid, name);
            }
            if (!names.size) return reply({ message: '展柜昵称无效。' }, 400);
            await store.fillNicknames(userId, names);
            return reply({ success: true });
        }
        if (request.method === 'POST') {
            if (!Array.isArray(body?.items) || body.items.length > CHARACTER_LIMIT)
                return reply({ message: '提交的角色数量超出上限。' }, 400);
            const items = body.items.map(validateCharacter);
            if (new Set(items.map((a: {
                id: string;
            }) => a.id)).size !== items.length)
                return reply({ message: '存在重复的角色编号。' }, 400);
            const importShowcase = body.mode === 'showcase';
            if (importShowcase && items.some((item: ReturnType<typeof validateCharacter>) => !item.showcase || item.plans.length))
                return reply({ message:'请选择有效的展柜角色。' }, 400);
            if (body.uid !== undefined && (!importShowcase || typeof body.uid !== 'string'))
                return reply({message:'展柜 UID 无效。'}, 400);
            return reply(await store.add(userId, items, importShowcase, body.uid));
        }
        if (request.method === 'DELETE' && Array.isArray(body?.uids)) {
            if (!body.uids.length || !body.uids.every((uid: unknown) => typeof uid === 'string' && /^\d{9,10}$/.test(uid)))
                return reply({ message: '展柜 UID 无效。' }, 400);
            await store.removeShowcases(userId, body.uids);
            return reply({ success: true });
        }
        if (!Number.isSafeInteger(body?.version) || body.version < 1)
            return reply({ message: '数据版本无效，请刷新后重试。' }, 400);
        if (request.method === 'PUT')
            return reply({ item: await store.update(userId, validateCharacter(body.item), body.version) });
        if (typeof body.id !== 'string')
            return reply({ message: '角色编号无效。' }, 400);
        await store.remove(userId, body.id, body.version);
        return reply({ success: true });
    }
    catch (error) {
        if (error instanceof CharacterStoreError)
            return reply({ message: error.message }, error.status);
        // Only known input errors may be exposed; never return SQL or infrastructure errors.
        if (error instanceof CharacterValidationError)
            return reply({ message: error.message }, 400);
        return reply({ message: '角色配装保存服务暂时不可用，请稍后重试。' }, 503);
    }
}

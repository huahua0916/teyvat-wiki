import { validateArtifact, ARTIFACT_LIMIT, ArtifactValidationError } from '../../app/domain/my-artifacts.ts';
import { ArtifactStoreError, type ArtifactStore } from './artifact-store.ts';
import type { AccountAuth } from './auth.ts';
export async function handleArtifactRequest(auth: AccountAuth, store: ArtifactStore, request: Request) {
    const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'Vary': 'Cookie' } });
    if (!['GET', 'POST', 'PUT', 'DELETE'].includes(request.method))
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
                if (size > 4000000) {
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
        if (request.method === 'POST') {
            if (!Array.isArray(body?.items) || body.items.length > ARTIFACT_LIMIT)
                return reply({ message: '每次最多保存 2000 件圣遗物。' }, 400);
            const items = body.items.map(validateArtifact);
            if (new Set(items.map((a: {
                id: string;
            }) => a.id)).size !== items.length)
                return reply({ message: '存在重复的圣遗物编号。' }, 400);
            return reply(await store.add(userId, items));
        }
        if (!Number.isSafeInteger(body?.version) || body.version < 1)
            return reply({ message: '数据版本无效，请刷新后重试。' }, 400);
        if (request.method === 'PUT')
            return reply({ item: await store.update(userId, validateArtifact(body.item), body.version) });
        if (typeof body.id !== 'string')
            return reply({ message: '圣遗物编号无效。' }, 400);
        await store.remove(userId, body.id, body.version);
        return reply({ success: true });
    }
    catch (error) {
        if (error instanceof ArtifactStoreError)
            return reply({ message: error.message }, error.status);
        // Only known input errors may be exposed; never return SQL or infrastructure errors.
        if (error instanceof ArtifactValidationError)
            return reply({ message: error.message }, 400);
        return reply({ message: '圣遗物保存服务暂时不可用，请稍后重试。' }, 503);
    }
}

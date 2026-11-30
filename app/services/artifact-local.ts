import { ARTIFACT_LIMIT, type ArtifactInput, type OwnedArtifact } from '../domain/my-artifacts';
let database: Promise<IDBDatabase> | undefined;
function open() {
    return database ??= new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('teyvat-my-artifacts', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('guest-artifacts', { keyPath: 'id' });
        request.onsuccess = () => { const db = request.result; db.onversionchange = () => { db.close(); database = undefined; }; resolve(db); };
        request.onerror = () => { database = undefined; reject(new Error('无法打开本机仓库，请检查浏览器存储设置。')); };
        request.onblocked = () => { database = undefined; reject(new Error('请关闭其他旧版页面后重试。')); };
    });
}
function request<T>(req: IDBRequest<T>): Promise<T> { return new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); }); }
async function transaction<T>(write: boolean, work: (store: IDBObjectStore) => Promise<T>): Promise<T> {
    const db = await open();
    const tx = db.transaction('guest-artifacts', write ? 'readwrite' : 'readonly');
    const done = new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(new Error('本机保存失败，可能存储空间不足。请导出备份后重试。')); tx.onabort = () => reject(new Error('本机操作未完成。')); });
    try {
        const result = await work(tx.objectStore('guest-artifacts'));
        await done;
        return result;
    }
    catch (e) {
        try {
            tx.abort();
        }
        catch { }
        await done.catch(() => { });
        throw e;
    }
}
export const guestArtifacts = {
    list: () => transaction(false, s => request(s.getAll()) as Promise<OwnedArtifact[]>),
    add: (items: ArtifactInput[]) => transaction(true, async (s) => {
        const all = await request(s.getAllKeys());
        const ids = new Set(all);
        const added = items.filter(x => !ids.has(x.id));
        if (all.length + added.length > ARTIFACT_LIMIT)
            throw new Error('仓库最多保存 2000 件，请先整理或导出备份。');
        const now = new Date().toISOString();
        await Promise.all(added.map(a => request(s.add({ ...a, version: 1, createdAt: now, updatedAt: now }))));
        return { added: added.length, skipped: items.length - added.length };
    }),
    update: (a: ArtifactInput, version: number) => transaction(true, async (s) => {
        const old = await request(s.get(a.id)) as OwnedArtifact | undefined;
        if (!old || old.version !== version)
            throw new Error('这件圣遗物已被修改或删除，请刷新后重新编辑。');
        const item = { ...a, version: version + 1, createdAt: old.createdAt, updatedAt: new Date().toISOString() };
        await request(s.put(item));
        return item;
    }),
    remove: (a: OwnedArtifact) => transaction(true, async (s) => {
        const old = await request(s.get(a.id)) as OwnedArtifact | undefined;
        if (!old || old.version !== a.version)
            throw new Error('这件圣遗物已被修改或删除，请刷新后重试。');
        if (old.locked)
            throw new Error('请先解除锁定再删除。');
        await request(s.delete(a.id));
    }),
};

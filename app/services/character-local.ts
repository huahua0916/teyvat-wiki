import { CHARACTER_LIMIT, fillShowcaseNicknames, prepareShowcaseRoster, withoutShowcaseUids, mergeCharacterShowcase, type CharacterInput, type OwnedCharacter } from '../domain/my-characters';
let database: Promise<IDBDatabase> | undefined;
function open() {
    return database ??= new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('teyvat-my-characters', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('guest-characters', { keyPath: 'id' });
        request.onsuccess = () => { const db = request.result; db.onversionchange = () => { db.close(); database = undefined; }; resolve(db); };
        request.onerror = () => { database = undefined; reject(new Error('无法打开本机角色库，请检查浏览器存储设置。')); };
        request.onblocked = () => { database = undefined; reject(new Error('请关闭其他旧版页面后重试。')); };
    });
}
function request<T>(req: IDBRequest<T>): Promise<T> { return new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); }); }
async function transaction<T>(write: boolean, work: (store: IDBObjectStore) => Promise<T>): Promise<T> {
    const db = await open();
    const tx = db.transaction('guest-characters', write ? 'readwrite' : 'readonly');
    const done = new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(new Error('本机保存失败，可能存储空间不足。请导出备份后重试。')); tx.onabort = () => reject(new Error('本机操作未完成。')); });
    try {
        const result = await work(tx.objectStore('guest-characters'));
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
function changeShowcases(change: (record: CharacterInput) => CharacterInput | null) {
    return transaction(true, async s => {
        const records: OwnedCharacter[] = await request(s.getAll());
        const updatedAt = new Date().toISOString();
        for (const record of records) {
            const item = change(record);
            if (item) await request(s.put({...item, version:record.version + 1, createdAt:record.createdAt, updatedAt}));
        }
    });
}
export const guestCharacters = {
    list: () => transaction(false, s => request(s.getAll()) as Promise<OwnedCharacter[]>),
    add: (items: CharacterInput[], importShowcase = false, uid?: string) => transaction(true, async (s) => {
        if (uid !== undefined) items = prepareShowcaseRoster(await request(s.getAll()), items, uid);
        const all = await request(s.getAllKeys());
        const ids = new Set(all);
        const added = items.filter(x => !ids.has(x.id));
        if (all.length + added.length > CHARACTER_LIMIT)
            throw new Error('角色数量已达上限。');
        const now = new Date().toISOString();
        await Promise.all(added.map(a => request(s.add({ ...a, version: 1, createdAt: now, updatedAt: now }))));
        let updated = 0;
        if (importShowcase) for (const item of items.filter(item => ids.has(item.id))) {
            const old = await request(s.get(item.id)) as OwnedCharacter;
            const merged = mergeCharacterShowcase(old,item);
            if (!merged) continue;
            await request(s.put({...merged, createdAt:old.createdAt, version:old.version+1, updatedAt:now}));
            updated++;
        }
        return { added:added.length, skipped:items.length-added.length-updated, ...(importShowcase ? {updated} : {}) };
    }),
    update: (a: CharacterInput, version: number) => transaction(true, async (s) => {
        const old = await request(s.get(a.id)) as OwnedCharacter | undefined;
        if (!old || old.version !== version)
            throw new Error('该角色配装已被修改或删除，请刷新后重新编辑。');
        const item = { ...old, ...a, version: version + 1, createdAt: old.createdAt, updatedAt: new Date().toISOString() };
        await request(s.put(item));
        return item;
    }),
    fillNicknames: (names: ReadonlyMap<string, string>) => changeShowcases(record => fillShowcaseNicknames(record, names)),
    removeShowcases: (uids: string[]) => {
        const selected = new Set(uids);
        return changeShowcases(record => withoutShowcaseUids(record, selected));
    },
    remove: (a: OwnedCharacter) => transaction(true, async (s) => {
        const old = await request(s.get(a.id)) as OwnedCharacter | undefined;
        if (!old || old.version !== a.version)
            throw new Error('该角色配装已被修改或删除，请刷新后重试。');
        await request(s.delete(a.id));
    }),
};

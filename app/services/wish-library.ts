import { changeWishes, WishError, type WishChange, type WishShelf } from '../domain/wishes';

function localShelf(revision: string, change?: WishChange): Promise<WishShelf> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('teyvat-wishes', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('archives');
    open.onerror = () => reject(new WishError('无法打开本机存档，请检查浏览器存储权限。'));
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('archives', change ? 'readwrite' : 'readonly');
      const store = tx.objectStore('archives');
      let shelf: WishShelf;
      tx.oncomplete = () => resolve(shelf);
      tx.onabort = () => reject(new WishError('本机存取失败，请检查浏览器可用空间。'));
      const get = store.get('local');
      get.onsuccess = () => {
        try {
          shelf = get.result ?? { revision: '', library: [] };
          if (change) {
            shelf = changeWishes(shelf, revision, change);
            store.put(shelf, 'local');
          }
        } catch (error) {
          reject(error);
          tx.abort();
        }
      };
      db.close();
    };
  });
}

export async function wishShelf(owner: string, revision = '', change?: WishChange): Promise<WishShelf> {
  if (!owner) return localShelf(revision, change);
  try {
    const result = await $fetch<WishShelf & { owner: string }>('/api/my-wishes', {
      method: !change ? 'GET' : 'remove' in change ? 'DELETE' : 'POST',
      body: change ? { ...change, revision, owner } : undefined,
      cache: 'no-store', credentials: 'same-origin', retry: 0, timeout: 20000,
    });
    if (!result || result.owner !== owner || !Array.isArray(result.library))
      throw new WishError('账号存档不可用，请刷新登录状态或切到本机。');
    return { revision: result.revision, library: result.library };
  } catch (error) {
    if (error instanceof WishError) throw error;
    const message = (error as { data?: { message?: string } }).data?.message;
    throw new WishError(message || '暂时无法访问账号存档，请稍后重试。');
  }
}

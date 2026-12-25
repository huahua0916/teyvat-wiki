import { isStoredBuild } from '../engine.ts';
import { prepareBuild } from './precision.js';
import { activeArtifactSets, restoreEnemy } from './combat.js';
import { equipped } from './artifact-display.js';

export function loadoutArtifactSummary(build) {
  const active = activeArtifactSets(build)
    .sort((a, b) => b.count - a.count)
    .map(({ set, effects }) => set.name + ' ' + effects.at(-1).pieces + '件');
  if (active.length) return active.join(' / ');
  const pieces = build.artifacts.filter(equipped).length;
  return pieces ? '已装配 ' + pieces + ' 件圣遗物' : '未装配圣遗物';
}

let database;

function openDatabase() {
  if (!database) {
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open('teyvat-ganyu-loadouts', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('libraries');
      request.onerror = () => reject(new Error('无法打开套装库，请检查浏览器存储设置。'));
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          database = undefined;
        };
        resolve(db);
      };
    }).catch((error) => {
      database = undefined;
      throw error;
    });
  }
  return database;
}

function previousLoadouts() {
  try {
    const previous = JSON.parse(localStorage.getItem('teyvat.calculator.ganyu.v1'));
    if (!isStoredBuild(previous?.a)) return [];
    const builds = [previous.a];
    if (isStoredBuild(previous.b)) {
      // The previous comparison used the active character's levels for both sets.
      const { level, ascension, constellation, talents } = previous.a;
      builds.push({ ...previous.b, level, ascension, constellation, talents });
    }
    return builds.map((a, index) => ({
      id: index + 1,
      version: 1,
      name: '套装' + (index + 1),
      snapshot: {
        a: prepareBuild(a),
        enemy: restoreEnemy(previous.enemy),
        partyElements: previous.partyElements,
        partyTraits: previous.partyTraits,
      },
    }));
  } catch {
    return [];
  }
}

// Older snapshots only recorded where the equipment came from. An explicit
// owner UID stays fixed even if another showcase is imported into the build.
export function loadoutUid(record) {
  const value = record.uid ?? record.snapshot.a.showcase?.uid;
  return /^\d{9,10}$/.test(value) ? String(value) : '';
}

export function updateLoadouts(library, changes, avatarKey, uid) {
  let lastId = library.reduce((max, item) => Math.max(max, item.id), 0);
  for (const edit of changes) {
    const index = library.findIndex(item => item.id === edit.id);
    const existing = library[index];
    if (edit.assign && (!uid || !existing || loadoutUid(existing)))
      throw new Error('旧套装已关联其他 UID，请刷新后重试。');
    if (edit.id && (!existing || existing.version !== edit.version ||
        (uid && !edit.assign && loadoutUid(existing) !== uid)))
      throw new Error('这套配装已在其他页面更新，请重新打开后编辑。');
    const change = edit.assign ? existing : edit;
    if ((change.snapshot.a.avatarKey ?? 'ganyu') !== avatarKey)
      throw new Error('配装角色已切换，请重新打开后保存。');
    const ownerUid = uid || loadoutUid(existing ?? change);
    if (library.some(item => item.name === change.name && item.id !== change.id &&
        (!uid || loadoutUid(item) === uid)))
      throw new Error('这个套装名称已在使用，请换一个。');
    const saved = { ...change, uid: ownerUid, id: change.id || ++lastId, version: (change.version || 0) + 1 };
    if (index < 0) library.push(saved);
    else library[index] = saved;
  }
  return uid ? library.filter(item => loadoutUid(item) === uid) : library;
}

// Keep the original keys and stable set IDs for bookmarks and the damage calculator.
// Read, validate and commit edits in one transaction so two tabs can save independently.
export async function loadoutLibrary(owner, changes = [], avatarKey = 'ganyu', uid) {
  const db = await openDatabase();
  const key = avatarKey === 'ganyu' ? owner : [owner, avatarKey];
  return new Promise((resolve, reject) => {
    const tx = db.transaction('libraries', 'readwrite');
    const store = tx.objectStore('libraries');
    const request = store.get(key);
    let library, problem;
    request.onsuccess = () => {
      try {
        const all = request.result ?? (owner === 'guest' && avatarKey === 'ganyu' ? previousLoadouts() : []);
        library = updateLoadouts(all, changes, avatarKey, uid);
        if (changes.length || !request.result) store.put(all, key);
      } catch (error) {
        problem = error;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(library);
    tx.onabort = () => reject(problem || new Error('套装未能保存，请检查浏览器存储空间后重试。'));
  });
}

// Include characters with a local set even if they have never been on this showcase.
export async function savedLoadoutCounts(owner, uid) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('libraries', 'readonly');
    const store = tx.objectStore('libraries');
    const counts = new Map();
    const count = (key, rows) => {
      const total = rows.filter(item => loadoutUid(item) === uid).length;
      if (total) counts.set(key, total);
    };
    const ganyu = store.get(owner);
    ganyu.onsuccess = () => {
      count('ganyu', ganyu.result ?? (owner === 'guest' ? previousLoadouts() : []));
    };
    const cursor = store.openCursor(IDBKeyRange.bound([owner], [owner, []]));
    cursor.onsuccess = () => {
      const row = cursor.result;
      if (!row) return;
      count(row.key[1], row.value);
      row.continue();
    };
    tx.oncomplete = () => resolve(counts);
    tx.onabort = () => reject(new Error('未能读取本机配装角色。'));
  });
}

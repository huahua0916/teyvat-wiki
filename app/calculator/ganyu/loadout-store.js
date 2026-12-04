import { isStoredBuild } from '../engine.ts';
import { prepareBuild } from './precision.js';
import { restoreEnemy } from './combat.js';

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

// Read, validate and commit edits in one transaction so two tabs can save independently.
export async function loadoutLibrary(owner, changes = []) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('libraries', 'readwrite');
    const store = tx.objectStore('libraries');
    const request = store.get(owner);
    let library, problem;
    request.onsuccess = () => {
      try {
        library = request.result ?? (owner === 'guest' ? previousLoadouts() : []);
        let lastId = library.reduce((max, item) => Math.max(max, item.id), 0);
        for (const change of changes) {
          const index = library.findIndex((item) => item.id === change.id);
          if (change.id && (index < 0 || library[index].version !== change.version))
            throw new Error('这套配装已在其他页面更新，请重新打开后编辑。');
          if (library.some((item) => item.name === change.name && item.id !== change.id))
            throw new Error('这个套装名称已在使用，请换一个。');
          const saved = { ...change, id: change.id || ++lastId, version: (change.version || 0) + 1 };
          if (index < 0) library.push(saved);
          else library[index] = saved;
        }
        if (changes.length || !request.result) store.put(library, owner);
      } catch (error) {
        problem = error;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(library);
    tx.onabort = () => reject(problem || new Error('套装未能保存，请检查浏览器存储空间后重试。'));
  });
}

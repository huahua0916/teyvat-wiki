import type { AuthConfig } from './auth.ts';
import { queueCollectionTransaction } from './collection-queue.ts';
import { CHARACTER_LIMIT, fillShowcaseNicknames, prepareShowcaseRoster, withoutShowcaseUids, mergeCharacterShowcase, type CharacterInput, type OwnedCharacter } from '../../app/domain/my-characters.ts';
import { resolve } from 'node:path';
export class CharacterStoreError extends Error {
    status: number;
    constructor(status: number, message: string) { super(message); this.status = status; }
}
interface SQL {
    query(sql: string, params?: unknown[]): Promise<Record<string, unknown>[]>;
}
export async function createCharacterStore(config: AuthConfig) {
    let transaction: <T>(fn: (sql: SQL) => Promise<T>) => Promise<T>;
    let close: () => Promise<void>;
    if (config.databaseURL) {
        const { Pool } = await import('pg');
        const pool = new Pool({ connectionString: config.databaseURL, max: 5, connectionTimeoutMillis: 5000 });
        transaction = async (fn) => {
            const client = await pool.connect();
            try {
                await client.query('BEGIN');
                const result = await fn({ query: async (s, p) => (await client.query(s, p)).rows });
                await client.query('COMMIT');
                return result;
            }
            catch (e) {
                await client.query('ROLLBACK');
                throw e;
            }
            finally {
                client.release();
            }
        };
        close = () => pool.end();
    }
    else {
        const { DatabaseSync } = await import('node:sqlite');
        const databasePath = config.sqlitePath === ':memory:' ? ':memory:' : resolve(config.sqlitePath || '.data/accounts.sqlite');
        const db = new DatabaseSync(databasePath);
        db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
        let queue: Promise<unknown> = Promise.resolve();
        transaction = fn => {
            const task = queueCollectionTransaction(databasePath, async () => {
                db.exec('BEGIN IMMEDIATE');
                try {
                    const result = await fn({ query: async (s, p = []) => db.prepare(s.replace(/\$\d+/g, '?')).all(...p as (string | number | null)[]) as Record<string, unknown>[] });
                    db.exec('COMMIT');
                    return result;
                }
                catch (e) {
                    db.exec('ROLLBACK');
                    throw e;
                }
            });
            queue = task.catch(() => { });
            return task;
        };
        close = async () => { await queue; db.close(); };
    }
    await transaction(async (sql) => {
        await sql.query(`CREATE TABLE IF NOT EXISTS user_characters (
      user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      id TEXT NOT NULL, version INTEGER NOT NULL, payload TEXT NOT NULL,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
      PRIMARY KEY(user_id,id))`);
    });
    const decode = (r: Record<string, unknown>): OwnedCharacter => ({ ...JSON.parse(String(r.payload)), version: Number(r.version), createdAt: String(r.created_at), updatedAt: String(r.updated_at) });
    // Serialize a user's writes across processes too, including quota checks/imports.
    async function lock(sql: SQL, userId: string) {
        if (config.databaseURL)
            await sql.query('SELECT id FROM "user" WHERE id=$1 FOR UPDATE', [userId]);
    }
    function changeShowcases(userId: string, change: (record: CharacterInput) => CharacterInput | null) {
        return transaction(async sql => {
            await lock(sql, userId);
            const rows = await sql.query('SELECT payload FROM user_characters WHERE user_id=$1', [userId]);
            const now = new Date().toISOString();
            for (const row of rows) {
                const item = change(JSON.parse(String(row.payload)));
                if (item) await sql.query('UPDATE user_characters SET payload=$1,version=version+1,updated_at=$2 WHERE user_id=$3 AND id=$4', [JSON.stringify(item), now, userId, item.id]);
            }
        });
    }
    return {
        close,
        list: (userId: string) => transaction(async (sql) => (await sql.query('SELECT * FROM user_characters WHERE user_id=$1 ORDER BY updated_at DESC,id', [userId])).map(decode)),
        add: (userId: string, items: CharacterInput[], importShowcase = false, uid?: string) => transaction(async (sql) => {
            await lock(sql, userId);
            const existing = await sql.query(importShowcase ? 'SELECT id,payload FROM user_characters WHERE user_id=$1' : 'SELECT id FROM user_characters WHERE user_id=$1', [userId]);
            if (uid !== undefined) items = prepareShowcaseRoster(existing.map(r => JSON.parse(String(r.payload))), items, uid);
            const ids = new Set(existing.map(x => x.id));
            const added = items.filter(x => !ids.has(x.id));
            if (existing.length + added.length > CHARACTER_LIMIT)
                throw new CharacterStoreError(400, '角色数量已达上限。');
            const now = new Date().toISOString();
            for (const a of added)
                await sql.query('INSERT INTO user_characters(user_id,id,version,payload,created_at,updated_at) VALUES($1,$2,1,$3,$4,$5)', [userId, a.id, JSON.stringify(a), now, now]);
            let updated = 0;
            if (importShowcase) for (const item of items) {
                const row = existing.find(r => r.id === item.id);
                if (!row) continue;
                const merged = mergeCharacterShowcase(JSON.parse(String(row.payload)), item);
                if (!merged) continue;
                await sql.query('UPDATE user_characters SET payload=$1,version=version+1,updated_at=$2 WHERE user_id=$3 AND id=$4', [JSON.stringify(merged),now,userId,item.id]);
                updated++;
            }
            return { added:added.length, skipped:items.length-added.length-updated, ...(importShowcase ? {updated} : {}) };
        }),
        update: (userId: string, a: CharacterInput, version: number) => transaction(async (sql) => {
            await lock(sql, userId);
            // Older plan editors submit just the id and plans.
            if (!a.showcase) {
                const [row] = await sql.query('SELECT payload FROM user_characters WHERE user_id=$1 AND id=$2', [userId,a.id]);
                const previous = row && JSON.parse(String(row.payload));
                if (previous?.showcase) a = {...a, showcase:previous.showcase, otherShowcases:previous.otherShowcases};
            }
            const rows = await sql.query('UPDATE user_characters SET payload=$1,version=version+1,updated_at=$2 WHERE user_id=$3 AND id=$4 AND version=$5 RETURNING *', [JSON.stringify(a), new Date().toISOString(), userId, a.id, version]);
            if (!rows[0])
                throw new CharacterStoreError(409, '该角色的配装已被修改或删除，请刷新后重新编辑。');
            return decode(rows[0]);
        }),
        fillNicknames: (userId: string, names: ReadonlyMap<string, string>) => changeShowcases(userId, record => fillShowcaseNicknames(record, names)),
        removeShowcases: (userId: string, uids: string[]) => {
            const selected = new Set(uids);
            return changeShowcases(userId, record => withoutShowcaseUids(record, selected));
        },
        remove: (userId: string, id: string, version: number) => transaction(async (sql) => {
            await lock(sql, userId);
            const rows = await sql.query('SELECT * FROM user_characters WHERE user_id=$1 AND id=$2', [userId, id]);
            const row = rows[0];
            if (!row || Number(row.version) !== version)
                throw new CharacterStoreError(409, '该角色的配装已被修改或删除，请刷新后重试。');
            await sql.query('DELETE FROM user_characters WHERE user_id=$1 AND id=$2', [userId, id]);
        }),
    };
}
export type CharacterStore = Awaited<ReturnType<typeof createCharacterStore>>;

import type { AuthConfig } from './auth.ts';
import { queueCollectionTransaction } from './collection-queue.ts';
import { resolve } from 'node:path';
export interface SQL {
    query(sql: string, params?: unknown[]): Promise<Record<string, unknown>[]>;
}
export async function openCollectionDatabase(config: AuthConfig) {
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
    return { transaction, close };
}

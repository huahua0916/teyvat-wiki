import type { AuthConfig } from './auth.ts';
import { openCollectionDatabase, type SQL } from './collection-database.ts';
import { ARTIFACT_LIMIT, type ArtifactInput, type OwnedArtifact } from '../../app/domain/my-artifacts.ts';
export class ArtifactStoreError extends Error {
    status: number;
    constructor(status: number, message: string) { super(message); this.status = status; }
}
export async function createArtifactStore(config: AuthConfig) {
    const { transaction, close } = await openCollectionDatabase(config);
    await transaction(async (sql) => {
        await sql.query(`CREATE TABLE IF NOT EXISTS user_artifacts (
      user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      id TEXT NOT NULL, version INTEGER NOT NULL, payload TEXT NOT NULL,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
      PRIMARY KEY(user_id,id))`);
    });
    const decode = (r: Record<string, unknown>): OwnedArtifact => ({ ...JSON.parse(String(r.payload)), version: Number(r.version), createdAt: String(r.created_at), updatedAt: String(r.updated_at) });
    // Serialize a user's writes across processes too, including quota checks/imports.
    async function lock(sql: SQL, userId: string) {
        if (config.databaseURL)
            await sql.query('SELECT id FROM "user" WHERE id=$1 FOR UPDATE', [userId]);
    }
    return {
        close,
        list: (userId: string) => transaction(async (sql) => (await sql.query('SELECT * FROM user_artifacts WHERE user_id=$1 ORDER BY updated_at DESC,id', [userId])).map(decode)),
        add: (userId: string, items: ArtifactInput[]) => transaction(async (sql) => {
            await lock(sql, userId);
            const existing = await sql.query('SELECT id FROM user_artifacts WHERE user_id=$1', [userId]);
            const ids = new Set(existing.map(x => x.id));
            const added = items.filter(x => !ids.has(x.id));
            if (existing.length + added.length > ARTIFACT_LIMIT)
                throw new ArtifactStoreError(400, '仓库最多保存 2000 件圣遗物，请先整理或导出备份。');
            const now = new Date().toISOString();
            for (const a of added)
                await sql.query('INSERT INTO user_artifacts(user_id,id,version,payload,created_at,updated_at) VALUES($1,$2,1,$3,$4,$5)', [userId, a.id, JSON.stringify(a), now, now]);
            return { added: added.length, skipped: items.length - added.length };
        }),
        update: (userId: string, a: ArtifactInput, version: number) => transaction(async (sql) => {
            await lock(sql, userId);
            const rows = await sql.query('UPDATE user_artifacts SET payload=$1,version=version+1,updated_at=$2 WHERE user_id=$3 AND id=$4 AND version=$5 RETURNING *', [JSON.stringify(a), new Date().toISOString(), userId, a.id, version]);
            if (!rows[0])
                throw new ArtifactStoreError(409, '这件圣遗物已被修改或删除，请刷新仓库后重新编辑。');
            return decode(rows[0]);
        }),
        remove: (userId: string, id: string, version: number) => transaction(async (sql) => {
            await lock(sql, userId);
            const rows = await sql.query('SELECT * FROM user_artifacts WHERE user_id=$1 AND id=$2', [userId, id]);
            const row = rows[0];
            if (!row || Number(row.version) !== version)
                throw new ArtifactStoreError(409, '这件圣遗物已被修改或删除，请刷新后重试。');
            if (decode(row).locked)
                throw new ArtifactStoreError(400, '请先解除锁定再删除。');
            await sql.query('DELETE FROM user_artifacts WHERE user_id=$1 AND id=$2', [userId, id]);
        }),
    };
}
export type ArtifactStore = Awaited<ReturnType<typeof createArtifactStore>>;

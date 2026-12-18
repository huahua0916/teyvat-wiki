import type { AuthConfig } from './auth.ts';
import { openCollectionDatabase, type SQL } from './collection-database.ts';
import { changeWishes, type WishChange, type WishShelf } from '../../app/domain/wishes.ts';

export async function createWishStore(config: AuthConfig) {
  const { transaction, close } = await openCollectionDatabase(config);
  await transaction(async sql => {
    await sql.query(`CREATE TABLE IF NOT EXISTS user_wishes (
      user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
      revision TEXT NOT NULL, payload TEXT NOT NULL)`);
  });
  async function read(sql: SQL, userId: string): Promise<WishShelf> {
    const [row] = await sql.query('SELECT revision, payload FROM user_wishes WHERE user_id=$1', [userId]);
    return row ? { revision: String(row.revision), library: JSON.parse(String(row.payload)) }
      : { revision: '', library: [] };
  }
  return {
    close,
    get: (userId: string) => transaction(sql => read(sql, userId)),
    update: (userId: string, revision: string, change: WishChange) => transaction(async sql => {
      if (config.databaseURL) await sql.query('SELECT id FROM "user" WHERE id=$1 FOR UPDATE', [userId]);
      const next = changeWishes(await read(sql, userId), revision, change);
      await sql.query(`INSERT INTO user_wishes (user_id,revision,payload) VALUES ($1,$2,$3)
        ON CONFLICT(user_id) DO UPDATE SET revision=excluded.revision, payload=excluded.payload`,
      [userId, next.revision, JSON.stringify(next.library)]);
      return next;
    }),
  };
}
export type WishStore = Awaited<ReturnType<typeof createWishStore>>;

import type { WishArchive } from './wishes';

export type WishRole = { uid: string; nickname: string; server: string };
export type SyncCommand =
  | { action: 'start' }
  | { action: 'poll' | 'cancel'; flow: string }
  | { action: 'read'; flow: string; uid: string };

export type SyncResult =
  | { state: 'disabled' | 'cancelled' }
  | { state: 'ready'; host: string }
  | { state: 'scan'; flow: string; url: string; code: string; lifetime: number; wait: number }
  | { state: 'pending'; wait: number }
  | { state: 'select'; roles: WishRole[]; lifetime: number }
  | { state: 'preview'; archive: WishArchive };

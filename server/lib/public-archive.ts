import { createError } from "h3";
import type { Detail, ResourceDetail, ResourceEntry, WeeklyBossDetail } from "../../app/types.ts";

export type ArchiveKind = "characters" | "weapons" | "artifacts" | "materials" | "enemies";
type ReadDetail = (kind: ArchiveKind, id: string) => Promise<Detail | ResourceDetail | null>;
const kinds = new Set<string>(["characters", "weapons", "artifacts", "materials", "enemies"]);
const notFound = () => createError({ statusCode: 404, statusMessage: "Archive entry not found", message: "没有找到这条资料" });

export async function readPublicArchive(
  kind: string,
  id: string,
  read: ReadDetail,
  families: Pick<ResourceEntry, "weeklyBoss" | "members">[],
): Promise<Detail | ResourceDetail | WeeklyBossDetail> {
  // Never allow URL parameters to become arbitrary asset paths.
  if (!/^[1-9]\d{0,9}$/.test(id)) throw notFound();
  if (kind === "weekly-bosses") {
    const family = families.find(item => item.weeklyBoss?.id === id);
    if (!family?.members?.length) throw notFound();
    const [boss, ...materials] = await Promise.all([
      read("enemies", id),
      ...family.members.map(member => read("materials", member.id)),
    ]);
    if (!boss || materials.some(item => !item)) throw notFound();
    return { boss: boss as ResourceDetail, materials: materials as ResourceDetail[] };
  }
  if (!kinds.has(kind)) throw notFound();
  const detail = await read(kind as ArchiveKind, id);
  if (!detail) throw notFound();
  return detail;
}

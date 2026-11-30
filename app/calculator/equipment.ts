import {
  sets,
  defaultBuild,
  defaultEnemy,
  restoreSession,
  isStoredBuild,
  validateBuild,
  validateEnemy,
} from "./engine.ts";
import type { Build, Enemy } from "./engine.ts";

export interface SavedEquipment {
  id: number;
  build: Build;
}
export interface EquipmentLibrary {
  version: 2;
  draft: Build;
  editingId: number | null;
  saved: SavedEquipment[];
  deleted?: SavedEquipment[];
  nextId: number;
  enemy: Enemy;
}
export const cloneBuild = (build: Build): Build =>
  JSON.parse(JSON.stringify(build));
export const newLibrary = (): EquipmentLibrary => ({
  version: 2,
  draft: defaultBuild(""),
  editingId: null,
  saved: [],
  nextId: 1,
  enemy: defaultEnemy(),
});
export function saveEquipment(
  library: EquipmentLibrary,
  asNew: boolean,
): EquipmentLibrary {
  if (validateBuild(library.draft).length)
    throw new Error("请先修正配装输入。");
  const original = library.saved.find((item) => item.id === library.editingId);
  if (!asNew && !original) throw new Error("请先载入一套已保存套装。");
  const copy = cloneBuild(library.draft);
  const id = asNew ? library.nextId : original!.id;
  copy.name = copy.name.trim();
  if (!copy.name || (asNew && original?.build.name === copy.name))
    copy.name = `套装${id}`;
  if (copy.name.length > 40) throw new Error("套装名称不能超过 40 个字。");
  return {
    ...library,
    draft: cloneBuild(copy),
    editingId: id,
    nextId: asNew ? id + 1 : library.nextId,
    saved: asNew
      ? [...library.saved, { id, build: copy }]
      : library.saved.map((item) =>
          item.id === id ? { id, build: copy } : item,
        ),
  };
}
export function removeEquipment(
  library: EquipmentLibrary,
  id: number,
): EquipmentLibrary {
  const item = library.saved.find((item) => item.id === id);
  if (!item) return library;
  return {
    ...library,
    saved: library.saved.filter((item) => item.id !== id),
    deleted: [
      ...(library.deleted ?? []),
      { id: item.id, build: cloneBuild(item.build) },
    ],
    editingId: library.editingId === id ? null : library.editingId,
  };
}
export function undoEquipmentRemoval(
  library: EquipmentLibrary,
): EquipmentLibrary {
  const deleted = library.deleted ?? [];
  const item = deleted.at(-1);
  if (!item) return library;
  return {
    ...library,
    saved: [
      ...library.saved,
      { id: item.id, build: cloneBuild(item.build) },
    ].sort((a, b) => a.id - b.id),
    deleted: deleted.slice(0, -1),
  };
}
export function restoreLibrary(raw: string): EquipmentLibrary | null {
  try {
    const value = JSON.parse(raw) as EquipmentLibrary;
    if (
      value.version !== 2 ||
      !Array.isArray(value.saved) ||
      !Number.isSafeInteger(value.nextId) ||
      value.nextId < 1 ||
      !isStoredBuild(value.draft)
    )
      return null;
    if (value.deleted !== undefined && !Array.isArray(value.deleted))
      return null;
    const ids = new Set<number>();
    for (const item of [...value.saved, ...(value.deleted ?? [])]) {
      if (
        !Number.isSafeInteger(item.id) ||
        item.id < 1 ||
        item.id >= value.nextId ||
        ids.has(item.id) ||
        !isStoredBuild(item.build) ||
        !item.build.name.trim()
      )
        return null;
      ids.add(item.id);
    }
    if (
      value.editingId !== null &&
      !value.saved.some((item) => item.id === value.editingId)
    )
      return null;
    if (
      validateEnemy(value.enemy).length ||
      typeof value.enemy.cryoImmune !== "boolean"
    )
      return null;
    // Rename only old automatically generated labels; preserve custom names.
    for (const item of [...value.saved, ...(value.deleted ?? [])])
      if (item.build.name === `装备${item.id}`)
        item.build.name = `套装${item.id}`;
    if (
      value.editingId !== null &&
      value.draft.name === `装备${value.editingId}`
    )
      value.draft.name = `套装${value.editingId}`;
    return value;
  } catch {
    return null;
  }
}
export function migrateLegacyLibrary(raw: string): EquipmentLibrary | null {
  const legacy = restoreSession(raw);
  if (!legacy) return null;
  const saved = legacy.builds.map((build, i) => ({
    id: i + 1,
    build: {
      ...cloneBuild(build),
      name: ["配装 A", "配装 B"].includes(build.name)
        ? `套装${i + 1}`
        : build.name.trim() || `套装${i + 1}`,
    },
  }));
  return {
    version: 2,
    saved,
    nextId: 3,
    draft: cloneBuild(saved[legacy.active]!.build),
    editingId: legacy.active + 1,
    enemy: legacy.enemy,
  };
}

// Only switch set membership; preserve the goblet and every manually entered affix.
export function applyTwoPieceSets(
  build: Build,
  first: string,
  second: string,
): Build {
  if (
    first === second ||
    ![first, second].every((id) =>
      sets.some(
        (set) =>
          set.id === id &&
          set.id !== "none" &&
          !!set.two &&
          set.slots.length === 5,
      ),
    )
  )
    throw new Error("请选择两套不同、具有两件套效果的圣遗物。");
  const copy = {
    ...build,
    artifacts: build.artifacts.map((artifact) => ({
      ...artifact,
      main: { ...artifact.main },
      subs: artifact.subs.map((affix) => ({ ...affix })),
    })),
  };
  for (const index of [0, 1]) copy.artifacts[index]!.set = first;
  for (const index of [2, 4]) copy.artifacts[index]!.set = second;
  return copy;
}

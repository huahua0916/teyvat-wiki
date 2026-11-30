import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readPublicArchive, type ArchiveKind } from "../server/lib/public-archive.ts";
import type { Detail, ResourceDetail, ResourceEntry, WeeklyBossDetail } from "../app/types.ts";

const catalog = JSON.parse(await readFile(new URL("../app/data/catalog.json", import.meta.url), "utf8"));
const resources = JSON.parse(await readFile(new URL("../app/data/resource-catalog.json", import.meta.url), "utf8"));
const families = resources.materialFamilies as ResourceEntry[];
const read = async (kind: ArchiveKind, id: string): Promise<Detail | ResourceDetail | null> => {
  const directory = kind === "materials" || kind === "enemies" ? "resources" : "details";
  try {
    return JSON.parse(await readFile(new URL(`../app/data/${directory}/${kind}/${id}.json`, import.meta.url), "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
};

test("all five public archive kinds return the original detail contract", async () => {
  for (const kind of ["characters", "weapons", "artifacts", "materials", "enemies"] as const) {
    const entry = [...catalog.entries, ...resources.entries].find(item => item.kind === kind);
    assert.deepEqual(await readPublicArchive(kind, entry.id, read, families), await read(kind, entry.id));
  }
});

test("unknown kinds and path-like IDs are rejected before storage access", async () => {
  let reads = 0;
  const reader = async () => { reads++; return null; };
  for (const [kind, id] of [
    ["auth", "1"], ["users", "1"], ["characters", "../accounts"],
    ["materials", "%2e%2e"], ["weapons", "1.json"], ["characters", ""],
  ]) {
    await assert.rejects(readPublicArchive(kind!, id!, reader, families), { statusCode: 404 });
  }
  assert.equal(reads, 0);
});

test("nonexistent IDs return 404 rather than a successful empty response", async () => {
  await assert.rejects(readPublicArchive("characters", "9999999999", read, families), { statusCode: 404 });
  await assert.rejects(readPublicArchive("weekly-bosses", "9999999999", read, families), { statusCode: 404 });
});

test("weekly boss and its materials are delivered together in one response", async () => {
  for (const family of families.filter(item => item.weeklyBoss)) {
    const result = await readPublicArchive("weekly-bosses", family.weeklyBoss!.id, read, families) as WeeklyBossDetail;
    assert.equal(result.boss.id, family.weeklyBoss!.id);
    assert.deepEqual(result.materials.map(item => item.id), family.members!.map(item => item.id));
  }
});

import type { EnemyDropSeries, ResourceDetail, ResourceEntry } from "../../app/types.ts";

export function buildEnemyDropSeries(materials: ResourceDetail[], enemies: Map<string, ResourceEntry>): EnemyDropSeries {
  const sources = materials[0]!.sources || [];
  const sourceNames = sources.filter(s => s.endsWith("掉落")).map(s => s.replace(/(?:少量)?掉落$/, ""));
  const mapName = (name: string) => name.replaceAll("·", "");
  const sourceOrder = sourceNames.map(mapName);
  const locations = new Map(materials.flatMap(m => (m.dropLocations || []).map(l => [l.labelId, l] as const)));
  const groups: EnemyDropSeries["groups"] = Array.from(locations.values(), location => {
    const sourceIndex = sourceOrder.indexOf(mapName(location.name));
    const name = sourceNames[sourceIndex] || location.name;
    return {
      name,
      labelId: location.labelId,
      minor: sources.includes(name + "少量掉落"),
      enemies: [],
      targets: location.focusTargets.map(({ mapId, areaId, region, pointCount, url }) => ({ mapId, areaId, region, pointCount, url })),
    };
  });
  const rank = (name: string) => {
    const index = sourceNames.indexOf(name);
    return index < 0 ? sourceNames.length : index;
  };
  groups.sort((a, b) => rank(a.name) - rank(b.name));

  const drops = new Map(materials.flatMap(m => (m.enemies || []).map(e => [e.id, e] as const)));
  const enemyLinks = [...drops.values()];
  if (groups.length > 1) enemyLinks.sort((a, b) => Number(a.id) - Number(b.id));
  for (const { id, name, image } of enemyLinks) {
    const enemy = enemies.get(id);
    const group = groups.length === 1 ? groups[0]
      : groups.find(g => g.labelId === enemy?.location?.labelId) || groups.find(g => g.name === enemy?.family);
    if (!group) throw new Error(`Missing drop group for enemy ${id} in series ${materials[0]!.id}`);
    group.enemies.push({ id, name, image });
  }

  const uses = new Map<string, EnemyDropSeries["uses"][number]>();
  for (const material of materials) {
    for (const { id, kind, name, image } of material.usedBy || []) {
      const key = `${kind}/${id}`;
      const entry = uses.get(key) || { id, kind, name, image, grades: [] };
      entry.grades.push(material.id);
      uses.set(key, entry);
    }
  }
  return {
    materials: materials.map(({ id, name, rarity, image, description }) => ({ id, name, rarity, image, description })),
    groups,
    conditions: sources.filter(s => s.includes("状态下") && s.endsWith("掉落")),
    uses: [...uses.values()],
  };
}

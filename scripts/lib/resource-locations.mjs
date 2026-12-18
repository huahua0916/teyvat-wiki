import { focusPoints, mapUrl } from "./map-focus.mjs";
import field from "../data/enemy-field-records-7.3.json" with { type: "json" };
import patrols from "../data/enemy-patrols.json" with { type: "json" };
import { cleanResourceText } from "./resource-links.mjs";
// Explicit aliases, never fuzzy-match unrelated enemy variants.
const enemyAliases = {
  "愚人众·藏镜仕女": "藏镜仕女",
  "愚人众·冬国仕女": "藏镜仕女",
};
const weeklyEntrances = {
  裂空的魔龙: "深入风龙废墟",
  "「公子」": "进入「黄金屋」",
  若陀龙王: "「伏龙树」之底",
  "「女士」": "鸣神岛·天守",
  祸津御建鸣神命: "梦想乐土之殁",
  "「正机之神」": "净琉璃工坊",
  阿佩普的绿洲守望者: "肇始之乡",
  吞星之鲸: "异界余影",
  "「仆人」": "零落丘墟",
  蚀灭的源焰之主: "碑碣的记录",
  门扉前的弈局: "待解「弈局」",
  "「博士」": "赝月的研究所",
  多托雷: "万有涅槃缚境",
  永恒超验统辖矩阵: "独生者的移涌",
};
const normalize = (s) =>
  cleanResourceText(s)
    .replace(/菫/g, "堇")
    .replace(/[「」【】“”\s]/g, "");
export function createLocationResolver(snapshot) {
  const areaNames = new Map(snapshot.areas.map(a => [a.id, a.name]));
  const mapName = (id) =>
    id === 2
      ? "提瓦特"
      : snapshot.areas.find((a) => a.mapId === id)?.name || `地图 ${id}`;
  function fromLabels(matches) {
    if (!matches.length) return null;
    const focusTargets = matches
      .flatMap((l) =>
        l.focuses.map((f) => ({
          ...f,
          mapId: l.mapId,
          mapName: mapName(l.mapId),
          url: mapUrl({ mapId: l.mapId, labelId: l.id, ...f }),
        })),
      )
      .sort(
        (a, b) =>
          b.pointCount - a.pointCount ||
          a.mapId - b.mapId ||
          a.areaId - b.areaId,
      );
    if (!focusTargets.length) return null;
    const first = focusTargets[0],
      label = matches[0];
    return {
      labelId: label.id,
      mapId: first.mapId,
      name: label.name,
      kind: "distribution",
      pointCount: focusTargets.reduce((n, f) => n + f.pointCount, 0),
      regions: [...new Set(focusTargets.map((f) => f.region))],
      allAreas: false,
      url: first.url,
      focusTargets,
      routes: [
        ...new Map(
          matches.flatMap((l) => l.routes).map((r) => [r.url, r]),
        ).values(),
      ],
    };
  }
  function byName(name) {
    return fromLabels(
      snapshot.labels.filter((l) => l.name === name && l.focuses?.length),
    );
  }
  function entrance(name) {
    if (!name) return null;
    const target = normalize(name);
    const matches = snapshot.entrances.filter(
      (p) => normalize(p.name) === target || normalize(p.content).includes(target),
    );
    // Ambiguous textual matches must not become a confident coordinate.
    if (matches.length !== 1) return null;
    const p = matches[0],
      url = mapUrl(p);
    return {
      labelId: p.labelId,
      mapId: p.mapId,
      pointId: p.pointId,
      name,
      kind: "entrance",
      pointCount: 1,
      regions: [p.region],
      allAreas: false,
      url,
      focusTargets: [
        {
          ...p,
          content: undefined,
          mapName: mapName(p.mapId),
          pointCount: 1,
          url,
        },
      ],
      routes: [],
    };
  }
  function resolve(entry, kind) {
    const leaves = snapshot.labels.filter((l) => l.focuses?.length);
    if (kind === "materials") {
      const exact = leaves.filter((l) => l.item_id === entry.id);
      // The map indexes the cluster under its reward, and the fuel under its host plant.
      if (!exact.length && entry.id === 107033) return byName("技忆团块");
      if (!exact.length && entry.id === 120961) return byName("烛伞蘑菇");
      return fromLabels(
        exact.length ? exact : leaves.filter((l) => l.name === entry.name),
      );
    }
    const record = field.records[entry.id];
    if (record?.pointIds) {
      const matches = leaves.filter(l => l.name === record.mapLabel).map(label => {
        const points = patrols.encounterPoints.filter(p => p.mapId === label.mapId && p.labelId === label.id && record.pointIds.includes(p.id));
        return { ...label, name: entry.name, focuses: focusPoints(points, areaNames), routes: [] };
      });
      return fromLabels(matches);
    }
    return (
      byName(entry.name) ||
      byName(entry.investigation?.name) ||
      byName(record?.mapLabel) ||
      byName(
        enemyAliases[entry.name] || enemyAliases[entry.investigation?.name],
      ) ||
      entrance(weeklyEntrances[entry.name])
    );
  }
  function sourceLocations(sources = []) {
    return sources
      .map((s) => cleanResourceText(s).match(/^(?:\d+级以上)?(.+?)掉落$/)?.[1])
      .filter(Boolean)
      .map((name) => byName(name === "愚人众·先遣队" ? "愚人众先遣队" : name))
      .filter(Boolean);
  }
  return { resolve, byName, entrance, sourceLocations };
}

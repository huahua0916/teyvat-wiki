import { writeFile } from "node:fs/promises";
import { flattenLabels, recommendedMapRoutes } from "./lib/resource-links.mjs";
import { focusPoints } from "./lib/map-focus.mjs";
import { collectEnemyPatrols } from "./lib/enemy-patrols.mjs";
const patrols = { groups: {}, encounterPoints: [] };
const base = "https://waf-api-takumi.mihoyo.com/common/map_user/ys_obc";
// These two Teyvat markers omit the domain's name. Match the location
// maps in the two HoYoWiki entries while preserving the original point text.
const teyvatEntranceNames = new Map([
  [63738, "临瀑之城"], // https://baike.mihoyo.com/ys/obc/content/500466/detail
  [68346, "褪色的剧场"], // https://baike.mihoyo.com/ys/obc/content/501138/detail
]);
async function read(path, mapId = 2, extra = {}) {
  const query = new URLSearchParams({
    map_id: String(mapId),
    app_sn: "ys_obc",
    lang: "zh-cn",
    ...extra,
  });
  const response = await fetch(`${base}${path}?${query}`, {
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`Map HTTP ${response.status}`);
  const result = await response.json();
  if (result.retcode !== 0) throw new Error(result.message);
  return result.data;
}
const areaData = await read("/v1/map/get_area_pageLabel");
if (!areaData.list?.length)
  throw new Error("Empty map snapshot; retained existing data");
const areas = areaData.list.map(({ id, name, map_id }) => ({
  id,
  name,
  mapId: map_id,
}));
const areaNames = new Map(areas.map((a) => [a.id, a.name]));
const maps = [...new Set(areas.map((a) => a.mapId))];
const labels = [],
  entrances = [];
for (const mapId of maps) {
  const tree = await read("/v2/map/label/tree", mapId);
  if (!tree.tree?.length) throw new Error(`Empty label tree for map ${mapId}`);
  // Read public resource groups only, not player or marked-point endpoints.
  const roots = tree.tree.filter((x) =>
    [
      "传送点",
      "区域特产",
      "敌人",
      "背包/素材",
      "垂钓",
      "矿物",
      "动物",
      "木材",
      "地标",
      "贵重收集物",
      "见闻",
      "调查",
    ].includes(x.name),
  );
  const data = await read("/v3/map/point/list", mapId, {
    label_ids: roots.map((x) => x.id).join(","),
  });
  if (!data.point_list?.length)
    throw new Error(`Empty points for map ${mapId}`);
  const pointMap = new Map();
  for (const p of data.point_list) {
    if (!pointMap.has(p.label_id)) pointMap.set(p.label_id, []);
    pointMap.get(p.label_id).push(p);
  }
  for (const x of flattenLabels(tree.tree).filter((x) => x.node_type === 2)) {
    const points = pointMap.get(x.id) || [];
    labels.push({
      id: x.id,
      mapId,
      name: x.name,
      node_type: x.node_type,
      item_id: x.item_id,
      pointCount: points.length,
      allAreas: x.is_all_area,
      areaIds: [...new Set(x.area_label_list || [])],
      focuses: focusPoints(points, areaNames),
      routes: recommendedMapRoutes(x),
    });
  }
  const enemyLabels = new Set(flattenLabels(tree.tree.filter(root => root.name === "敌人")).map(label => label.id));
  collectEnemyPatrols(patrols, mapId, labels.filter(l => l.mapId === mapId && (enemyLabels.has(l.id) || l.name === "大伟丘")), data.point_list);
  const domainLabels = new Set(
    labels
      .filter((l) => l.mapId === mapId && l.name === "秘境")
      .map((l) => l.id),
  );
  const pending = data.point_list.filter((p) => domainLabels.has(p.label_id));
  // Keep entrance text/coordinates only; omit contributor identities and media.
  for (let start = 0; start < pending.length; start += 4) {
    const batch = await Promise.all(
      pending.slice(start, start + 4).map(async (p) => {
        const result = await read("/v1/map/point/info", mapId, {
          point_id: String(p.id),
        });
        if (!result.info) throw new Error(`Missing entrance ${p.id}`);
        return {
          pointId: p.id,
          labelId: p.label_id,
          mapId,
          areaId: p.area_id,
          region: areaNames.get(p.area_id) || "",
          name: mapId === 2 ? teyvatEntranceNames.get(p.id) : undefined,
          content: result.info.content,
          center: [p.y_pos, p.x_pos],
          zoom: 1,
        };
      }),
    );
    entrances.push(...batch);
  }
  console.log(
    `Map ${mapId}: ${data.point_list.length} public points, ${pending.length} entrances`,
  );
}
const data = {
  source: `${base}/v2/map/label/tree`,
  pointSource: `${base}/v3/map/point/list`,
  importedAt: new Date().toISOString(),
  areas,
  labels,
  entrances,
};
await writeFile("scripts/data/map-labels.json", JSON.stringify(data));
await writeFile("scripts/data/enemy-patrols.json", JSON.stringify(patrols));
console.log(
  `Saved ${labels.length} map categories across ${maps.length} maps; ${entrances.length} entrance descriptions.`,
);

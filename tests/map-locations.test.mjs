import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { focusPoints, mapUrl } from "../scripts/lib/map-focus.mjs";
import { createLocationResolver } from "../scripts/lib/resource-locations.mjs";
import { recommendedMapRoutes } from "../scripts/lib/resource-links.mjs";
const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const snapshot = read("scripts/data/map-labels.json");
const resolver = createLocationResolver(snapshot);
const detail = (id) => read(`app/data/resources/materials/${id}.json`);
test("philanemo and common mushrooms keep separate collection routes and point labels", () => {
  const common = detail("100011").location;
  const philanemo = detail("100025").location;
  assert.equal(common.labelId, 162);
  assert.equal(philanemo.labelId, 39);
  const path = philanemo.routes.find(route => route.name === "慕风蘑菇采集路线");
  assert.ok(path);
  assert.ok(!common.routes.some(route => route.url === path.url));
  for (const [id, location] of [[100011, common], [100025, philanemo]]) {
    assert.deepEqual(resolver.resolve({ id, name: location.name }, "materials"), location);
    assert.ok(location.focusTargets.length);
  }
  const own = { name: "蘑菇采集路线", url: path.url.split("#")[0] + "#/map/2?share_id=another" };
  assert.deepEqual(recommendedMapRoutes({ item_id: 100011, recommend_route_list: [path, own] }), [own]);
  assert.deepEqual(recommendedMapRoutes({ item_id: 100025, recommend_route_list: [path] }), [path]);
});
test("verified collection routes use the material's correct name in recommendations and detail pages", () => {
  for (const [id, original] of [[100022, "   落落梅采集路线"], [101214, "帕蒂莎兰采集路线"], [101255, "硫鳞石采集路线"]]) {
    const material = detail(String(id));
    const expected = material.name + "采集路线";
    const [route] = material.location.routes;
    assert.equal(route.name, expected);
    assert.deepEqual(resolver.resolve({ id, name: material.name }, "materials").routes, material.location.routes);
    const recommendation = { name: original, url: route.url };
    assert.deepEqual(recommendedMapRoutes({ item_id: id, recommend_route_list: [recommendation] }), [route]);
    assert.deepEqual(recommendedMapRoutes({ item_id: 0, recommend_route_list: [recommendation] }), [recommendation]);
  }
});
test("scene pickups link to the marked cluster or its host, without inheriting a shared model's locations", () => {
  const cluster = detail("107033").location;
  assert.equal(cluster.labelId, 791);
  assert.equal(cluster.name, "技忆团块");
  assert.equal(detail("120961").location.name, "烛伞蘑菇");
  for (const id of ["107002", "107011"]) assert.equal(detail(id).location, null);
});
test("coordinate order, map and zoom are encoded without losing zero values", () => {
  const url = mapUrl({
    mapId: 7,
    labelId: 333,
    center: [0, -1500.25],
    zoom: 0,
  });
  const parsed = new URL(url);
  assert(parsed.hash.startsWith("#/map/7?"));
  const q = new URLSearchParams(parsed.hash.split("?")[1]);
  assert.equal(q.get("center"), "0.00,-1500.25");
  assert.equal(q.get("zoom"), "0");
  assert.equal(q.get("shown_types"), "333");
});
test("focus uses a real point in a dense patch, separates regions and ignores invalid coordinates", () => {
  const points = [
    { id: 1, area_id: 1, x_pos: 10, y_pos: 10 },
    { id: 2, area_id: 1, x_pos: 20, y_pos: 20 },
    { id: 3, area_id: 1, x_pos: 8000, y_pos: 8000 },
    { id: 4, area_id: 2, x_pos: -400, y_pos: -800 },
    { id: 5, area_id: 1, x_pos: NaN, y_pos: 2 },
  ];
  const result = focusPoints(
    points,
    new Map([
      [1, "甲"],
      [2, "乙"],
    ]),
  );
  assert.equal(result.length, 2);
  assert.equal(result[0].pointCount, 3);
  assert([1, 2].includes(result[0].pointId));
  assert(result[0].center.every((v) => v < 100));
  assert.deepEqual(result[1].center, [-800, -400]);
});
test("all cultivation source groups have real location targets in this snapshot", () => {
  const entries = read("app/data/resource-catalog.json").entries;
  for (const e of entries.filter(
    (e) =>
      e.kind === "materials" &&
      ["天赋书", "武器突破", "首领材料", "周本材料", "敌人掉落"].includes(
        e.subcategory,
      ),
  )) {
    const d = detail(e.id);
    assert(
      d.location?.focusTargets.length ||
        d.dropLocations?.some((l) => l.focusTargets.length),
      e.name,
    );
  }
});
test("books, weekly bosses, aliases and explicit source text resolve to correct destinations", () => {
  assert.equal(detail("104313").location.name, "太山府");
  assert.equal(detail("104313").location.pointId, 7116);
  assert.equal(detail("113018").location.name, "「伏龙树」之底");
  assert.equal(detail("113018").location.pointId, 18048);
  assert.equal(detail("112050").location.name, "藏镜仕女");
  assert.equal(detail("112116").location.name, "深邃拟覆叶");
  assert.equal(resolver.entrance("菫色之庭").pointId, 12784);
  assert.equal(resolver.entrance("不存在的秘境"), null);
});
test("independent underground maps and cross-map distributions remain selectable", () => {
  const boss = resolver.resolve({ name: "深海龙蜥之群" }, "enemies");
  assert.equal(boss.mapId, 7);
  assert.equal(boss.pointCount, 1);
  const coral = resolver.resolve({ name: "珊瑚真珠", id: 101207 }, "materials");
  assert(coral.focusTargets.some((f) => f.mapId === 2));
  assert(coral.focusTargets.some((f) => f.mapId === 7));
  assert.equal(
    new Set(coral.focusTargets.map((f) => `${f.mapId}/${f.areaId}`)).size,
    coral.focusTargets.length,
  );
});
test("Fontaine artifact entrances with unnamed map markers resolve to their surface coordinates", () => {
  for (const [name, pointId, center] of [
    ["临瀑之城", 63738, "-143.94,-4700.08"],
    ["褪色的剧场", 68346, "1037.50,-4953.75"],
  ]) {
    const place = resolver.entrance(name);
    assert.equal(place.pointId, pointId);
    assert.equal(place.mapId, 2);
    assert.equal(place.labelId, 154);
    assert.deepEqual(place.regions, ["枫丹"]);
    const params = new URLSearchParams(new URL(place.url).hash.split("?")[1]);
    assert.equal(params.get("center"), center);
  }
});
test("zero-point categories are not advertised as map locations and ambiguous entrances are rejected", () => {
  const r = createLocationResolver({
    areas: [],
    labels: [{ id: 1, mapId: 2, name: "测试", item_id: 10, focuses: [] }],
    entrances: [{ content: "秘境：测试入口" }, { content: "另一个测试入口" }],
  });
  assert.equal(r.resolve({ name: "测试", id: 10 }, "materials"), null);
  assert.equal(r.entrance("测试入口"), null);
});

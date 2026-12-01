// Official map coordinates use Leaflet's [y, x] order.
export function mapUrl({ mapId = 2, labelId, center, zoom = 0 }) {
  const query = new URLSearchParams();
  if (labelId != null) query.set("shown_types", String(labelId));
  if (center?.length === 2 && center.every(Number.isFinite)) {
    query.set("center", center.map((n) => n.toFixed(2)).join(","));
    query.set("zoom", String(zoom));
  }
  return `https://act.mihoyo.com/ys/app/interactive-map/index.html?lang=zh-cn#/map/${mapId}?${query}`;
}
// Choose a real point in a dense local patch, never an average across islands.
export function focusPoints(points, areaNames = new Map()) {
  const groups = new Map();
  for (const p of points) {
    if (!Number.isFinite(p.x_pos) || !Number.isFinite(p.y_pos)) continue;
    const key = p.area_id || 0;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  return [...groups]
    .map(([areaId, ps]) => {
      const cells = new Map();
      for (const p of ps) {
        const key = `${Math.floor(p.x_pos / 400)},${Math.floor(p.y_pos / 400)}`;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(p);
      }
      const dense = [...cells.values()].sort(
        (a, b) => b.length - a.length || a[0].id - b[0].id,
      )[0];
      const x = dense.reduce((n, p) => n + p.x_pos, 0) / dense.length,
        y = dense.reduce((n, p) => n + p.y_pos, 0) / dense.length;
      const p = dense.reduce((best, p) =>
        (p.x_pos - x) ** 2 + (p.y_pos - y) ** 2 <
        (best.x_pos - x) ** 2 + (best.y_pos - y) ** 2
          ? p
          : best,
      );
      return {
        areaId,
        region: areaNames.get(areaId) || "当前地图",
        pointCount: ps.length,
        pointId: p.id,
        center: [p.y_pos, p.x_pos],
        zoom: ps.length === 1 ? 1 : 0,
      };
    })
    .sort((a, b) => b.pointCount - a.pointCount || a.areaId - b.areaId);
}

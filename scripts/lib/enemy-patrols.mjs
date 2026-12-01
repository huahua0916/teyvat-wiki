import { focusPoints } from "./map-focus.mjs";

// Sort map markers into a short local circuit. Keep regions, floors and map layers separate.
export function patrolStops(points, focusId) {
  const first = points.find(p => p.id === focusId);
  if (!first) return [];
  const floor = p => [p.z_level || 0, p.ext_attrs_map?.["2"] || ""].join("/");
  let rest = points.filter(p => p.area_id === first.area_id && floor(p) === floor(first));
  const stops = [first];
  let last = first;
  while (stops.length < 6) {
    rest = rest.filter(p => Math.hypot(p.x_pos - last.x_pos, p.y_pos - last.y_pos) > 4);
    const distance = p => Math.hypot(p.x_pos - last.x_pos, p.y_pos - last.y_pos);
    const next = rest.toSorted((a, b) => distance(a) - distance(b) || a.id - b.id)[0];
    if (!next) break;
    stops.push(next);
    rest = rest.filter(p => p.id !== next.id && p.id !== last.id);
    last = next;
  }
  return stops.length > 1 ? stops.map(p => ({ id: p.id, center: [p.y_pos, p.x_pos] })) : [];
}

export function collectEnemyPatrols(result, mapId, labels, points) {
  for (const label of labels) {
    const markers = points.filter(p => p.label_id === label.id && Number.isFinite(p.x_pos) && Number.isFinite(p.y_pos));
    if (label.id === 337 || label.id === 845) {
      for (const p of markers) result.encounterPoints.push({
        id: p.id, mapId, labelId: label.id, area_id: p.area_id, x_pos: p.x_pos, y_pos: p.y_pos, z_level: p.z_level,
      });
    }
    if (markers.length < 2 || label.routes?.length) continue;
    for (const focus of focusPoints(markers)) {
      const stops = patrolStops(markers, focus.pointId);
      if (stops.length) result.groups[[label.id, mapId, focus.areaId].join("/")] = stops;
    }
  }
}

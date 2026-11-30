function period(banner, linkNotice = false) {
  return {
    label: `${banner.version} 第${banner.phase === 1 ? "一" : "二"}期`,
    ...(linkNotice && banner.source ? { source: banner.source } : {}),
  };
}

export function weaponWishAcquisition(weapon, history) {
  const standard = history.standard.includes(weapon.id);
  const runs = history.banners.filter(b => b.featured.includes(weapon.id));
  const inPool = (ids) => ids && (ids.includes(weapon.id) || (standard && weapon.rarity < 5));
  const chronicled = history.banners.filter(b => inPool(b.chronicled));
  const gleaming = history.banners.filter(b => inPool(b.gleaming));
  const periods = [];
  if (standard) {
    periods.push({
      label: "常驻祈愿",
      values: [{ label: "自 1.0 第一期起可抽取", source: history.sources.standard }],
    });
  }
  if (runs.length) {
    const [first, ...later] = runs.map(b => period(b, true));
    periods.push({ label: standard ? "首次概率提升" : "首次登场", values: [first] });
    if (later.length) periods.push({ label: standard ? "后续概率提升" : "后续复刻", values: later });
  }
  if (chronicled.length) {
    periods.push({ label: "集录祈愿", values: chronicled.map(b => period(b, true)) });
  }
  if (gleaming.length) {
    periods.push({ label: "溯光祈愿", values: gleaming.map(b => period(b)) });
  }
  if (!periods.length) return [];
  return [{
    title: standard || chronicled.length || gleaming.length ? "祈愿" : "武器活动祈愿 · 神铸赋形",
    description: "",
    source: standard ? history.sources.standard : runs.length ? history.sources.event : chronicled.length ? history.sources.chronicled : history.sources.gleaming,
    periods,
  }];
}

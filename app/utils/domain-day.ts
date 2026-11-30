/** Server resets at 04:00. Region offsets use game server time, not the viewer's clock. */
export function domainDay(now: number, server: "asia" | "europe" | "america") {
  const offset = { asia: 8, europe: 1, america: -5 }[server];
  return ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][
    new Date(now + (offset - 4) * 3600000).getUTCDay()
  ]!;
}

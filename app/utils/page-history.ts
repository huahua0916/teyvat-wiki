export interface PageVisit {
  path: string;
  position: number;
}

// Keep one entry per page: changing a filter or chapter is not a new parent page.
export function recordPageVisit(
  visits: PageVisit[],
  visit: PageVisit,
): PageVisit[] {
  const previous = visits.filter((item) => item.position < visit.position);
  if (previous.at(-1)?.path === visit.path) previous.pop();
  return [...previous, visit];
}

import { bowKind, ganyu, ganyuTalents } from '../damage/config/pilots/ganyu.ts';

export const damageTalents = Object.entries(ganyuTalents).map(([key, title]) => ({
  group: bowKind[key],
  key,
  title,
  rows: ganyu.hits.filter(hit => hit.group === key).map(({ id, archiveLabel }) => ({ id, label: archiveLabel })),
}));

export function partyRequirementsFor() {
  // Bow and artifact trials select their own Moonsign levels.
  return { elements: true, moon: false };
}

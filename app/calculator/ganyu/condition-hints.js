import { ganyu } from '../damage/config/pilots/ganyu.ts';
import { bowHints } from '../damage/config/weapons/ganyu.ts';
import { setHints } from '../damage/config/artifacts/ganyu.ts';

// Single-build and comparison views use the same conditions. A comparison
// can include multiple refinements of one bow, so keep its amounts on the build.
export const conditionHints = {
  ...Object.fromEntries(ganyu.controls.map(c => [c.key, c.hint])),
  ...bowHints,
  ...setHints,
};

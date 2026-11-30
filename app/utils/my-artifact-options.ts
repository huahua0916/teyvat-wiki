import { artifactCatalog } from '../domain/my-artifacts';
import { compareReleaseVersions } from './catalog-sort';

// Match the archive: newer releases first, then higher maximum rarity.
export const sortedArtifactSets = [...artifactCatalog].sort((a, b) =>
  compareReleaseVersions(a.releaseVersion, b.releaseVersion) ||
  Math.max(...b.rarities) - Math.max(...a.rarities) ||
  b.catalogId - a.catalogId,
);

export function artifactSetOption(set: (typeof artifactCatalog)[number]) {
  return {
    value: set.id,
    label: set.name,
    image: set.pieces.find(piece => piece?.image)?.image,
  };
}

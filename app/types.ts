export type Kind = "characters" | "weapons" | "artifacts";
export interface Entry {
  id: string;
  kind: Kind;
  name: string;
  rarity: number;
  releaseVersion?: string;
  status?: string;
  hidden?: boolean;
  element: string;
  weaponType: string;
  secondary: string;
  description: string;
  image: string;
  tags: string[];
  variantElements?: string[];
  variantElement?: string;
}
export interface DescriptionTerm {
  text: string;
  tone:
    | "keyword"
    | "stat"
    | "physical"
    | "pyro"
    | "hydro"
    | "electro"
    | "cryo"
    | "anemo"
    | "geo"
    | "dendro";
}
export interface Block {
  resonanceLevel?: number;
  descriptionTerms?: DescriptionTerm[];
  title: string;
  description: string;
  image?: string;
  attributes?: { label: string; values: string[] }[];
}
export interface Material {
  id: string;
  name: string;
  count: number;
  image: string;
}
export interface MaterialGroup {
  label: string;
  type: "ascension" | "talent";
  level: number;
  complete: boolean;
  items: Material[];
}
export interface GrowthTalent {
  name: string;
  costs: MaterialGroup[];
}
export interface Variant {
  name: string;
  sections: { title: string; blocks: Block[] }[];
  materials: MaterialGroup[];
  growthTalents?: GrowthTalent[];
}
export interface Acquisition {
  periods?: { label: string; values: { label: string; source?: string }[] }[];
  title: string;
  description: string;
  url?: string;
  source?: string;
  image?: string;
}
export interface CraftRecipe {
  id: string;
  method?: "转化" | "尘歌壶制作";
  count: number;
  mora: number;
  rank: number;
  items: { id: string; name: string; count: number; image?: string }[];
}
export interface EnemyCombat {
  states: { name: string; resistances: Record<string, number | string>; description?: string }[];
  notes: string[];
  source: string;
  sources?: string[];
  sourceNote: string;
}
export interface ArchiveSprite {
  file: string;
  width: number;
  height: number;
  views: Record<string, string>;
}
export interface Detail extends Entry {
  talentSprite?: ArchiveSprite;
  artifactSprite?: ArchiveSprite;
  growthFamilies?: GrowthFamily[];
  weaponProgression?: "temporary" | "resonance";
  refinementMaterial?: Pick<Material, "id" | "name">;
  refinementNote?: string;
  enhancement?: { unlockRequired: boolean; source: string; version: string };
  acquisition?: Acquisition[];
  variants?: Variant[];
  subtitle: string;
  info: { label: string; value: string }[];
  stats: { label: string; resonanceLevel?: number; values: { label: string; value: string }[] }[];
  sections: { title: string; blocks: Block[] }[];
  materials: MaterialGroup[];
  growthTalents?: GrowthTalent[];
}

export type ResourceKind = "materials" | "enemies";
export interface WeeklyBossDetail {
  boss: ResourceDetail;
  materials: ResourceDetail[];
}
export interface ResourceLocation {
  labelId: number;
  mapId: number;
  pointId?: number;
  kind: "distribution" | "entrance";
  focusTargets: {
    areaId: number;
    region: string;
    mapId: number;
    mapName: string;
    pointCount: number;
    pointId: number;
    center: number[];
    zoom: number;
    url: string;
  }[];
  name: string;
  pointCount: number;
  regions: string[];
  allAreas: boolean;
  url: string;
  routes: { name: string; url: string }[];
}
export interface ResourceEntry extends Omit<Entry, "kind"> {
  kind: ResourceKind;
  category: string;
  subcategory?: string;
  hasMap?: boolean;
  familyName?: string;
  grouped?: boolean;
  grouping?: "weekly-boss";
  weeklyBoss?: ResourceLink;
  sortRank?: number;
  members?: {
    id: string;
    name: string;
    rarity: number;
    image: string;
    imageUnavailable?: boolean;
  }[];
  imageUnavailable?: boolean;
  typeText?: string;
  referenceImage?: { src: string; label: string; source: string };
  tier?: string;
  family?: string;
  location: (Pick<ResourceLocation, "labelId" | "kind" | "name" | "regions"> & {
    focusTargets: Pick<ResourceLocation["focusTargets"][number], "region" | "pointCount" | "url">[];
  }) | null;
}
/** Fields needed to group growth costs and link each grade to its archive. */
export type GrowthFamily = Pick<ResourceEntry, "id" | "name" | "familyName" | "category" | "subcategory" | "grouping"> & {
  members?: { id: string }[];
};
export interface ResourceLink {
  id: string;
  kind: Kind | ResourceKind;
  name: string;
  image: string;
  subtitle?: string;
  uses?: string[];
  travelerElements?: string[] | "all";
  talentUses?: {
    name: string;
    type: string;
    variant: string;
    levels: number[];
  }[];
}
export interface EnemyAttributes {
  hp: number;
  attack: number;
  defense: number;
}
export interface ResourceDetail extends ResourceEntry {
  location: ResourceLocation | null;
  effect?: string;
  recordNote?: string;
  recipes?: CraftRecipe[];
  acquisitionNote?: string;
  combat?: EnemyCombat | null;
  dropNote?: string;
  locationNote?: string;
  fieldMap?: {
    image: string;
    target: Pick<ResourceLocation["focusTargets"][number], "mapId" | "areaId" | "region" | "pointCount" | "url">;
  };
  patrolRoutes?: Record<string, { id: number; url: string }[]>;
  version: string;
  dropLocations?: ResourceLocation[];
  sources?: string[];
  days?: string[];
  domain?: { name: string; challenge: string; region: string } | null;
  enemies?: ResourceLink[];
  usedBy?: ResourceLink[];
  specialNames?: string[];
  investigation?: string;
  drops?: {
    id: string;
    kind: "materials" | "artifacts" | null;
    name: string;
    rarity: number;
    image?: string;
  }[];
  stats?: (EnemyAttributes & { level: number })[];
  overworldStats?: (EnemyAttributes & { world: number; level: number })[];
  domainStats?: { difficulty: number; level: number; forms: (EnemyAttributes & { name: string })[] }[];
  domainPlaces?: { name: string; region: string }[];
}

export interface EnemyDropSeries {
  materials: Pick<ResourceDetail, "id" | "name" | "rarity" | "image" | "description">[];
  groups: {
    name: string;
    labelId: number;
    minor: boolean;
    enemies: Pick<ResourceLink, "id" | "name" | "image">[];
    targets: Pick<ResourceLocation["focusTargets"][number], "mapId" | "areaId" | "region" | "pointCount" | "url">[];
  }[];
  conditions: string[];
  uses: (Pick<ResourceLink, "id" | "kind" | "name" | "image"> & {
    grades: string[];
    travelerElements?: string[] | "all";
  })[];
}

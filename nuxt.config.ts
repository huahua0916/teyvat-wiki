import catalog from "./app/data/catalog.json";
import resources from "./app/data/resource-catalog.json";
import type { Entry } from "./app/types";
import { expandTravelerEntries } from "./app/utils/traveler-variants";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const archiveCounts = {
  characters: 0,
  weapons: 0,
  artifacts: 0,
  materials: resources.materialFamilies.length,
  enemies: resources.entries.filter(entry => entry.kind === "enemies").length,
};
const visibleEntries = (catalog.entries as Entry[]).filter(entry => !entry.hidden);
for (const entry of expandTravelerEntries(visibleEntries)) archiveCounts[entry.kind]++;

export default defineNuxtConfig({
  compatibilityDate: "2026-10-12",
  devtools: { enabled: false },
  appConfig: { archiveCounts, catalogMeta: catalog.meta, wishEntryEnabled: false },
  runtimeConfig: {
    public: {
      siteUrl: "https://huahua0916.github.io/teyvat-wiki/",
      icpNumber: "",
    },
  },
  hooks: {
    async "nitro:build:public-assets"(nitro) {
      const { optimizeImages } = await import("./scripts/optimize-images");
      const publicDir = nitro.options.output.publicDir;
      await optimizeImages(join(publicDir, "images"), join(publicDir, "images-webp"));
    },
  },
  experimental: {
    // Initial data stays in HTML; client navigation uses named archive APIs.
    payloadExtraction: false,
    // Warm route code on intent. Only representative links opt into visibility.
    defaults: { nuxtLink: { prefetch: true, prefetchOn: { visibility: false, interaction: true } } },
  },
  css: ["~/assets/main.css", "~/assets/my-characters.css", "~/assets/mobile-density.css", "~/assets/artifact-detail.css"],
  app: {
    head: {
      title: "月海亭 · 原神 Wiki",
      htmlAttrs: { lang: "zh-CN" },
      meta: [
        {
          name: "description",
          content:
            "在月海亭查阅原神图鉴、规划养成，比较角色配装伤害。",
        },
      ],
    },
  },
  routeRules: {
    "/api/wish-sync": { prerender: false, headers: { "Cache-Control": "private, no-store" } },
    "/api/my-wishes": { prerender: false, headers: { "Cache-Control": "private, no-store" } },
    "/api/archive/**": { headers: { "Cache-Control": "public, max-age=300" } },
    "/api/my-characters": { prerender: false, headers: { "Cache-Control": "private, no-store" } },
    "/api/my-artifacts": { prerender: false, headers: { "Cache-Control": "private, no-store" } },
    "/api/auth/**": {
      prerender: false,
      headers: { "Cache-Control": "private, no-store" },
    },
  },
  nitro: {
    preset: "node-server",
    serverAssets: [
      { baseName: "archive-details", dir: fileURLToPath(new URL("./app/data/details", import.meta.url)) },
      { baseName: "archive-resources", dir: fileURLToPath(new URL("./app/data/resources", import.meta.url)) },
    ],
    prerender: {
      // Contextual material links carry a plan's quantities in the query.
      // Prerender canonical paths only, never one page per plan/query variant.
      crawlLinks: false,
      routes: [
        "/",
        "/calculator",
        "/calculator/ganyu",
        "/calculator/detail",
        "/my-artifacts",
        "/my-characters",
        "/loadouts",
        "/wishes",
        "/archive",
        "/guide",
        "/characters",
        "/weapons",
        "/artifacts",
        "/materials",
        "/enemies",
        ...[...catalog.entries, ...resources.entries].map(
          (e) => `/${e.kind}/${e.id}`,
        ),
      ],
    },
  },
});

import catalog from "./app/data/catalog.json";
import resources from "./app/data/resource-catalog.json";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
export default defineNuxtConfig({
  compatibilityDate: "2026-10-12",
  devtools: { enabled: false },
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
    // Catalogs contain many links: fetch route data on navigation, not visibility.
    defaults: { nuxtLink: { prefetch: false } },
  },
  css: ["~/assets/main.css", "~/assets/my-characters.css", "~/assets/mobile-density.css", "~/assets/artifact-detail.css"],
  app: {
    head: {
      title: "提瓦特图鉴 · 原神 Wiki",
      htmlAttrs: { lang: "zh-CN" },
      meta: [
        {
          name: "description",
          content:
            "探索提瓦特的角色、武器、圣遗物、素材与敌人。简体中文原神资料图鉴。",
        },
      ],
    },
  },
  routeRules: {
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
        "/my-artifacts",
        "/my-characters",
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

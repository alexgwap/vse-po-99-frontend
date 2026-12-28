import { bindings, defineConfig, defineWorker, triggers } from "cf/config";

const siteOrigin = process.env.SITE_ORIGIN || "https://sushi.fastmake.dev";

export default defineConfig({
  worker: defineWorker({
    name: "vse-po-99-frontend",
    triggers: [
      triggers.fetch({
        pattern: new URL(siteOrigin).hostname + "/*",
        zone: "fastmake.dev",
      }),
    ],
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-01",
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: [
        "/*",
        "!/_next/static/*",
        "!/promos/*",
        "!/logo.png",
        "!/icon.png",
        "!/apple-icon.png",
      ],
    },
    env: {
      ASSETS: bindings.assets(),
      SITE_ORIGIN: bindings.text(siteOrigin),
      API_ORIGIN: bindings.text(
        process.env.API_ORIGIN || "https://app-sushi.fastmake.dev",
      ),
    },
  }),
});

import { site } from "./server";
export default function robots() {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/account",
        "/orders/",
        "/work",
        "/admin",
        "/reset/",
        "/confirmation/",
      ],
    },
    sitemap: site + "/sitemap.xml",
  };
}

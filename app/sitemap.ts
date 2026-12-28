import { catalog, site, home } from "./server";
export const dynamic = "force-dynamic";
export default async function sitemap() {
  const [items, data] = await Promise.all([catalog(), home()]);
  return [
    "",
    ...items.map((x) => "products/" + x.slug),
    ...data.content
      .filter((x) => ["category", "collection", "page"].includes(x.kind))
      .map((x) => (x.kind === "page" ? "pages/" : "sections/") + x.slug),
  ].map((path) => ({ url: site + "/" + path }));
}

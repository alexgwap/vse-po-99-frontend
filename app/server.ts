import { cache } from "react";
import { notFound } from "next/navigation";
import type { S, Product } from "./core";
export const api =
  (process.env.API_ORIGIN || "https://app-sushi.fastmake.dev").replace(
    /(\/api\/v1)?\/?$/,
    "",
  ) + "/api/v1";
export const site = process.env.SITE_ORIGIN || "http://localhost:5173";
export async function read<T>(path: string): Promise<T> {
  const r = await fetch(api + path, {
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (r.status === 404) notFound();
  if (!r.ok) throw Error("Меню временно недоступно");
  return r.json();
}
export const catalog = cache(async () => {
  let next: number | null = 0;
  const items: Product[] = [];
  while (next !== null) {
    const page: S["CatalogPageResponse"] = await read(
      "/products?limit=100&offset=" + next,
    );
    items.push(...page.items);
    next = page.next;
  }
  return items;
});
export const home = cache(() => read<S["HomeResponse"]>("/home"));

import { cache } from "react";
import { notFound } from "next/navigation";
import { catalog, home, site, read } from "../server";
import type { S } from "../core";
import Store from "../store";
import Private from "../private";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ route?: string[] }> };
const get = cache(async (path: string) => {
  const [kind, slug, extra] = path.split("/");
  if (extra || !/^([\w-]+)?$/.test(kind)) notFound();
  if (
    ["work", "admin", "account", "orders", "confirmation", "reset"].includes(
      kind,
    )
  ) {
    if (Boolean(slug) !== ["orders", "confirmation", "reset"].includes(kind))
      notFound();
    return { private: true as const, kind, slug };
  }
  if (kind && (!["products", "sections", "pages"].includes(kind) || !slug))
    notFound();
  const url = "/" + kind + "/" + encodeURIComponent(slug);
  const [data, product, block, items] = await Promise.all([
    home(),
    kind === "products" ? read<S["ProductResponse"]>(url) : null,
    kind && kind !== "products" ? read<S["ContentResponse"]>(url) : null,
    kind === "products" ? [] : catalog(),
  ]);
  return { private: false as const, data, product, block, items };
});
export async function generateMetadata({ params }: Props) {
  const path = ((await params).route || []).join("/"),
    p = await get(path);
  if (p.private)
    return {
      title: "Личный раздел · Всё по 99",
      robots: { index: false, follow: false },
    };
  return {
    title:
      (p.product?.name || p.block?.title || "Роллы с доставкой в Тюмени") +
      " · " +
      p.data.conditions.name,
    description:
      p.product?.ingredients ||
      p.block?.body ||
      "Закажите роллы и сеты с доставкой или самовывозом. " +
        p.data.conditions.address,
    alternates: { canonical: site + "/" + path },
  };
}
export default async function Page({ params }: Props) {
  const path = ((await params).route || []).join("/"),
    p = await get(path);
  if (p.private) return <Private kind={p.kind} id={p.slug} />;
  const c = p.data.conditions,
    x = p.product;
  const ld = x
    ? {
        "@type": "Product",
        name: x.name,
        image: x.photo || undefined,
        description: x.ingredients,
        offers: {
          "@type": "Offer",
          price: x.price,
          priceCurrency: "RUB",
          availability:
            "https://schema.org/" + (x.is_active ? "InStock" : "OutOfStock"),
        },
      }
    : {
        "@type": "Restaurant",
        name: c.name,
        address: c.address,
        telephone: c.phone,
      };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            ...ld,
          }).replace(/</g, "\\u003c"),
        }}
      />
      <Store {...p} />
    </>
  );
}

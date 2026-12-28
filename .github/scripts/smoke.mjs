import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { setTimeout } from "node:timers/promises";

const origin = process.env.SITE_ORIGIN || "https://sushi.fastmake.dev";
const assets = ".cloudflare/output/v1/workers/default/assets";
const media = await readdir(assets + "/_next/static/media");
const images = media.filter((name) =>
  /^(?:(?:logo|icon|apple-icon)\.[a-f0-9]+\.png|[0-4]\.[a-f0-9]+\.jpg)$/.test(name),
);
assert.equal(images.length, 8, "Expected a hashed logo, two icons and five banners");
const icons = images.filter((name) => /^(?:apple-)?icon\./.test(name));
const font = media.find((name) => /^manrope-cyrillic-wght-normal\..+\.woff2$/.test(name));
assert.ok(font, "Expected a hashed storefront font");

async function get(path, mime) {
  const response = await fetch(new URL(path, origin), {
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  });
  assert.equal(response.status, 200, path);
  assert.match(response.headers.get("content-type") || "", mime, path);
  return response;
}

async function checkAsset(path, mime) {
  const response = await get(path, mime);
  const cache = response.headers.get("cache-control") || "";
  assert.match(cache, /(?:^|,\s*)max-age=31536000(?:,|$)/i, path);
  assert.match(cache, /\bimmutable\b/i, path);
  assert.ok(
    Buffer.from(await response.arrayBuffer()).equals(await readFile(assets + path)),
    `${path} differs from the deployed build`,
  );
}

async function smoke() {
  const page = await get("/", /^text\/html\b/);
  assert.match(page.headers.get("cache-control") || "", /\bno-store\b/i, "/");
  const html = await page.text();
  const scripts = html.match(/\/_next\/static\/chunks\/[\w.-]+\.js/g) || [];
  const styles = html.match(/\/_next\/static\/css\/[\w.-]+\.css/g) || [];
  assert.ok(scripts.length && styles.length, "HTML must reference the built JS and CSS");
  for (const icon of icons) assert.ok(html.includes("/_next/static/media/" + icon), icon);
  const api = await get("/api/v1/home", /^application\/json\b/);
  assert.match(api.headers.get("cache-control") || "", /\bno-store\b/i);
  assert.equal(typeof (await api.json()).conditions, "object");
  await Promise.all([
    checkAsset(scripts[0], /javascript\b/),
    checkAsset(styles[0], /^text\/css\b/),
    checkAsset("/_next/static/media/" + font, /^font\/woff2\b/),
    ...images.map((name) =>
      checkAsset(
        "/_next/static/media/" + name,
        name.endsWith(".png") ? /^image\/png\b/ : /^image\/jpeg\b/,
      ),
    ),
  ]);
}

for (let attempt = 1; ; attempt++) {
  try {
    await smoke();
    console.log("Storefront, API and immutable build assets verified");
    break;
  } catch (error) {
    if (attempt === 5) throw error;
    console.log(`Smoke check attempt ${attempt}: ${error.message}`);
    await setTimeout(10_000);
  }
}

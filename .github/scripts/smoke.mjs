import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { setTimeout } from "node:timers/promises";

const origin = process.env.SITE_ORIGIN || "https://sushi.fastmake.dev";
const assets = ".cloudflare/output/v1/workers/default/assets";
const media = await readdir(assets + "/_next/static/media");
const images = media.filter((name) =>
  /^(?:logo\.[a-f0-9]+\.png|[0-4]\.[a-f0-9]+\.jpg)$/.test(name),
);
assert.equal(images.length, 6, "Expected one hashed logo and five hashed banners");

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
  const api = await get("/api/v1/home", /^application\/json\b/);
  assert.match(api.headers.get("cache-control") || "", /\bno-store\b/i);
  assert.equal(typeof (await api.json()).conditions, "object");
  await Promise.all([
    checkAsset(scripts[0], /javascript\b/),
    checkAsset(styles[0], /^text\/css\b/),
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

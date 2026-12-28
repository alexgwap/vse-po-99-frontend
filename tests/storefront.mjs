import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const url = process.env.PREVIEW_URL || "http://localhost:5173/";
const folder = process.env.SCREEN_DIR;
if (folder) mkdirSync(folder, { recursive: true });
const b = await chromium.launch();
try {
  const page = await b.newPage({ viewport: { width: 1440, height: 840 } });
  page.setDefaultTimeout(9000);
  page.on("pageerror", (e) => console.error(e.message));
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 35000 });
  const ad = page.locator(".promos-track a[aria-hidden=false]");
  const cookies = page.locator(".cookies");
  await cookies.waitFor();
  assert.equal(await page.locator(".promos-track img").count(), 5);
  const icon = await page.locator("link[rel=icon]").last().getAttribute("href");
  assert.ok((await page.request.get(new URL(icon, url).href)).ok());
  await page.waitForTimeout(650);
  if (folder) await page.screenshot({ path: folder + "/desktop.jpg" });
  for (const width of [320, 360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 840 });
    await page.waitForTimeout(120);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    if (folder)
      await page.screenshot({ path: folder + "/menu" + width + ".jpg" });
    await page.locator(".end-line").scrollIntoViewIfNeeded();
    if (folder)
      await page.screenshot({ path: folder + "/end" + width + ".jpg" });
    await page.locator(".up").click();
  }
  await page.getByText("Принимаю", { exact: true }).click();
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".markers").waitFor();
  await page.waitForTimeout(700);
  assert.equal(await cookies.count(), 0);
  const first = await ad.getAttribute("href");
  await page.getByLabel("Следующий баннер").click();
  assert.notEqual(await ad.getAttribute("href"), first);
  await page.getByLabel("Предыдущий баннер").click();
  assert.equal(await ad.getAttribute("href"), first);
  const before = page.url();
  await ad.click();
  await page.locator("dialog").waitFor();
  assert.equal(page.url(), before);
  await page.keyboard.press("Escape");
  await page.locator("dialog").waitFor({ state: "hidden" });
  await page.getByLabel("Запустить карусель").click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(7100);
  assert.notEqual(await ad.getAttribute("href"), first);
  console.log(
    "Карусель, пять баннеров, диалог, cookie, иконка и шесть ширин проверены",
  );
} finally {
  await b.close();
}

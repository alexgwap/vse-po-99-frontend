import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const base = "http://localhost:5173";
const browser = await chromium.launch();
const p = await browser.newPage({ reducedMotion: "reduce" });
p.setDefaultTimeout(6000);
const folder = process.env.SCREEN_DIR;
if (folder) mkdirSync(folder, { recursive: true });
const shot = async (label) => {
  await p.waitForTimeout(100);
  const w = p.viewportSize().width;
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    w,
    label + " " + w,
  );
  if (folder) await p.screenshot({ path: folder + "/" + label + w + ".jpg" });
};
const widths = [360, 390, 768, 1024, 1440, 320];
async function sizes(label) {
  for (const width of widths) {
    await p.setViewportSize({ width, height: 820 });
    await shot(label);
  }
}
const id = "017767f1-2233-7111-8111-034566672345";
const product = {
  id,
  name: "Ролл с запечённым лососем и сливочным сыром",
  slug: "test",
  photo: null,
  price: "1000000.00",
  old_price: null,
  kind: "SIMPLE",
  is_active: false,
  ingredients: null,
  weight_g: null,
  pieces: null,
};
let mode = "worst";
const ticket = {
  id,
  version: 1,
  number: 10995,
  status: "ready",
  created: new Date().toISOString(),
  method: "delivery",
  desired: new Date().toISOString(),
  preorder: true,
  actions: ["dispatch"],
  phone: "+79995555555",
  name: "Александра Константинопольская",
  payment: "cash",
  cash: "10000.00",
  total: "8599.99",
  change: "1400.01",
  address: {
    street: "улица Александра Логунова",
    house: "10/1",
    apartment: "100",
  },
  courier_note:
    "Вход со стороны улицы, домофон не работает. Позвоните за пять минут до приезда.",
};
let lost = [],
  cart = {
    items: [
      { ...product, is_active: true, quantity: 999, subtotal: "999000000.00" },
    ],
    upsell: [],
    total: "999000000.00",
  };
await p.route("**/api/v1/**", (r) => {
  const path = new URL(r.request().url()).pathname.slice(7);
  const send = (json, status = 200) => r.fulfill({ json, status });
  if (path === "/cart") return send(cart);
  if (path === "/favorites" || path === "/addresses")
    return send(path === "/addresses" ? [] : { items: [] });
  if (path === "/users/me")
    return send({
      id,
      role: "OPERATOR",
      first_name: "Александра-Екатерина",
      email: "bartholomew.fitzgerald@northwind-industries-holdings.example.com",
    });
  if (path === "/products") {
    const n = { worst: 3, one: 1, empty: 0, huge: 1000 }[mode],
      offset = Number(new URL(r.request().url()).searchParams.get("offset"));
    const items = Array.from({ length: Math.min(100, n - offset) }, (_, i) => ({
      ...product,
      id: id + String(offset + i),
      name: i === 1 ? "Я" : product.name,
    }));
    return send({
      items,
      total: n,
      next: offset + 100 < n ? offset + 100 : null,
    });
  }
  if (path === "/orders") {
    lost.push([
      r.request().headers()["idempotency-key"],
      r.request().postData(),
    ]);
    return lost.length === 1
      ? r.abort()
      : send({ detail: "outside_hours" }, 422);
  }
  if (path === "/me/preferences")
    return send({
      workspace: "operator",
      notifications: ["created"],
      sound: false,
    });
  if (path === "/home")
    return send({
      conditions: { tariffs: {}, payments: ["cash"] },
      content: [],
    });
  if (path === "/staff/counts") return send({ new: 999 });
  if (path.startsWith("/staff/queues/"))
    return send({
      items: [
        path.endsWith("kitchen")
          ? {
              ...ticket,
              phone: undefined,
              status: "confirmed",
              actions: ["cook"],
              kitchen_note: "Не добавлять острый соус, имбирь отдельно",
              items: [
                {
                  name: product.name,
                  quantity: 999,
                  parts: [{ name: "Соус", quantity: 2997, id }],
                },
              ],
            }
          : ticket,
      ],
      counts: { ready: 1 },
      total: 1,
    });
  if (path === "/events")
    return r.fulfill({
      contentType: "text/event-stream",
      body: "event: sync\ndata: {}\n\n",
    });
  return send({}, 404);
});
try {
  await p.goto(base);
  const input = p.getByRole("searchbox");
  for (mode of ["worst", "empty", "one", "huge"]) {
    await input.fill(mode);
    await p.waitForTimeout(650);
    assert.equal(
      await p.locator(".dish").count(),
      { worst: 3, empty: 0, one: 1, huge: 1000 }[mode],
    );
    if (mode === "worst") {
      await sizes("worst");
      const zoom = await p.addStyleTag({
        content: "html, body {font-size:200%}",
      });
      await shot("zoom");
      await zoom.evaluate((el) => el.remove());
    }
  }
  await p.reload();
  await p.getByRole("button", { name: "Фильтры" }).click();
  const sort = p.getByRole("combobox", { name: /Сортировка/ });
  await sort.click();
  await p.keyboard.press("End");
  assert.ok(await p.getByRole("listbox").evaluate((el) => el.scrollTop > 0));
  await p.keyboard.press("Enter");
  assert.equal(await sort.innerText(), "По обновлению");
  await sort.click();
  await p.locator("dialog h2").click();
  assert.equal(await p.getByRole("listbox").count(), 0);
  await p.keyboard.press("Escape");
  await p.locator(".bag").click();
  await p.getByText("К оформлению").waitFor();
  await sizes("cart");
  await p.getByText("К оформлению").click();
  await sizes("checkout");
  const method = p.getByRole("combobox", { name: /Получение/ });
  await method.click();
  await p.getByRole("option", { name: "Самовывоз" }).waitFor();
  await p.keyboard.press("Escape");
  assert.equal(await p.locator("dialog[open]").count(), 1);
  assert.equal(await p.getByRole("listbox").count(), 0);
  for (const width of widths) {
    await p.setViewportSize({ width, height: 760 });
    await method.click();
    const list = p.getByRole("listbox");
    await list.waitFor();
    await shot("method");
    const box = await list.boundingBox();
    assert.ok(
      box.x >= 0 &&
        box.x + box.width <= width &&
        box.y >= 0 &&
        box.y + box.height <= 760,
    );
    await p.keyboard.press("Escape");
  }
  await method.click();
  await p.getByRole("option", { name: "Самовывоз" }).click();
  assert.equal(await p.locator("[name=method]").inputValue(), "pickup");
  assert.equal(await p.locator("[name=street]").count(), 0);
  const pay = p.getByRole("combobox", { name: /Оплата при получении/ });
  await pay.click();
  await p.keyboard.press("ArrowDown");
  await p.keyboard.press("Enter");
  assert.equal(await p.locator("[name=payment]").inputValue(), "terminal");
  await p.fill("[name=phone]", "89001112233");
  await p.getByRole("button", { name: "Ко времени" }).click();
  await p.getByRole("button", { name: /Завтра/ }).click();
  await p.getByRole("button", { name: "День", exact: true }).click();
  await sizes("schedule");
  await p.getByRole("button", { name: "12:30" }).click();
  const desired = await p.locator("[name=desired]").inputValue();
  assert.ok(desired.endsWith("T12:30"));
  await p.locator(".time-modes button").last().click();
  await p.keyboard.press("Escape");
  assert.equal(await p.locator("dialog[open]").count(), 1);
  assert.equal(await p.locator("[name=desired]").inputValue(), desired);
  assert.equal(await p.locator("[name=phone]").inputValue(), "89001112233");
  await p.check("[name=consent]");
  await p.getByRole("button", { name: "Оформить заказ" }).click();
  await p.getByText("Проверить и повторить").click();
  await p.waitForTimeout(300);
  assert.equal(lost.length, 2);
  assert.ok(lost[0][0]);
  assert.deepEqual(lost[0], lost[1]);
  const body = JSON.parse(lost[0][1]);
  assert.equal(body.desired, desired + ":00+05:00");
  assert.equal(body.method, "pickup");
  assert.equal(body.payment, "terminal");
  assert.ok(!body.address && !body.address_id);
  await p.goto(base + "/work");
  for (const [name, key] of [
    ["Оператор", "operator"],
    ["Кухня", "kitchen"],
    ["Доставка", "delivery"],
  ]) {
    await p
      .getByRole("button", { name: new RegExp("^" + name) })
      .first()
      .click();
    await p.locator(".ticket").first().waitFor();
    await sizes(key);
    if (key === "kitchen")
      assert.ok(!(await p.locator("body").innerText()).includes(ticket.phone));
  }
  console.log("Границы, оформление, повтор ключа и шесть ширин проверены");
} finally {
  await browser.close();
}

import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
const base = "http://localhost:5173";
const browser = await chromium.launch();
const context = await browser.newContext();
let role = "OPERATOR",
  queue = [],
  pref = {
    workspace: "operator",
    notifications: ["created", "confirm", "ready"],
    sound: true,
  };
const sample = {
  id: "ticket1",
  status: "pending",
  number: 108,
  method: "pickup",
  version: 1,
  actions: ["claim", "edit"],
  created: new Date().toISOString(),
  name: "Александра Константинопольская",
  phone: "+79000000000",
  subtotal: "1250.10",
  payment: "cash",
  attempts: 0,
  source: "site",
};
let conflicts = 0,
  edits = 0;
await context.route("**/api/v1/**", async (route) => {
  const url = new URL(route.request().url());
  const path = url.pathname.slice(7);
  const send = (json, status = 200) => route.fulfill({ json, status });
  if (path === "/users/me")
    return role
      ? send({ id: "worker", role })
      : send({ detail: "unauthorized" }, 401);
  if (path === "/home")
    return send({
      conditions: {
        payments: ["cash"],
        tariffs: {},
        pickup: true,
        pickup_minimum: "0.00",
        horizon: 0,
        hours: Array(7).fill(null),
        exceptions: {},
      },
      content: [],
    });
  if (path === "/me/preferences") {
    if (route.request().method() === "PUT")
      pref = route.request().postDataJSON();
    return send(pref);
  }
  if (path === "/staff/counts") return send({ new: queue.length });
  if (path === "/staff/orders/ticket1")
    return send({
      ...queue[0],
      items: [{ product: "roll", quantity: 1, name: "Банзай", parts: [] }],
    });
  if (path === "/staff/orders/ticket1/edit") {
    edits++;
    return send({});
  }
  if (path === "/staff/products") {
    const items =
      url.searchParams.get("q") === "сет"
        ? [
            {
              id: "set",
              name: "Сет «Темпурный»",
              price: "1099.00",
              is_active: true,
            },
          ]
        : [];
    return send({ items, total: items.length });
  }
  if (path.startsWith("/staff/queues/"))
    return send({
      items: queue,
      total: queue.length,
      counts: { pending: queue.length },
    });
  if (path.endsWith("/claim")) {
    conflicts++;
    queue = [{ ...sample, version: 2, attempts: 1 }];
    return send({ detail: "stale_version" }, 409);
  }
  return send({}, 404);
});
await context.addInitScript(() => {
  window.EventSource = class extends EventTarget {
    constructor(url, opts) {
      super();
      window.bus = this;
      window.opts = opts;
      window.opened = (window.opened || 0) + 1;
      setTimeout(
        () => this.dispatchEvent(new MessageEvent("sync", { data: "{}" })),
        10,
      );
    }
    close() {
      window.closedStreams = (window.closedStreams || 0) + 1;
    }
  };
  window.notes = 0;
  window.pcm = [];
  const start = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...args) {
    window.notes++;
    if (!window.tap) {
      const ctx = this.context;
      window.rate = ctx.sampleRate;
      const node = (window.tap = ctx.createScriptProcessor(2048, 1, 1));
      node.onaudioprocess = (e) => {
        if (window.pcm.length < ctx.sampleRate * 1.1)
          window.pcm.push(...e.inputBuffer.getChannelData(0));
      };
      node.connect(ctx.destination);
    }
    return start.apply(this, args);
  };
  const connect = GainNode.prototype.connect;
  GainNode.prototype.connect = function (destination, ...args) {
    if (destination === this.context.destination) {
      const n = this;
      queueMicrotask(() => {
        if (window.tap) connect.call(n, window.tap);
      });
    }
    return connect.call(this, destination, ...args);
  };
});
const open = async () => {
  const p = await context.newPage();
  p.setDefaultTimeout(5000);
  await p.goto(base + "/work");
  await p.getByText("На связи", { exact: false }).waitFor();
  return p;
};
const notes = (p) => p.evaluate(() => window.notes);
const event = (p, x) =>
  p.evaluate(
    (x) =>
      window.bus.dispatchEvent(
        new MessageEvent(x ? "order" : "sync", {
          data: JSON.stringify(x || {}),
        }),
      ),
    x,
  );
const click = (p, t) =>
  p.getByRole("button", { name: t, exact: true }).first().click();
try {
  const a = await open(),
    b = await open();
  assert.equal(await a.evaluate(() => window.opts.withCredentials), true);
  assert.equal(await notes(a), 0);
  await click(a, "Включить звук");
  await a.getByText("Звук включён").waitFor();
  await a.waitForTimeout(1200);
  const pcm = await a.evaluate(() => ({
    samples: window.pcm,
    rate: window.rate,
  }));
  assert.ok(pcm.samples.some((v) => Math.abs(v) > 0.04));
  if (process.env.AUDIO_CHECK)
    writeFileSync(process.env.AUDIO_CHECK, JSON.stringify(pcm));
  const x = {
    schema: 1,
    ticket: "ticket1",
    id: "event1",
    version: 1,
    action: "created",
  };
  queue = [sample];
  await event(b, x);
  await event(a, x);
  await a.waitForTimeout(500);
  assert.equal(await notes(a), 4);
  assert.equal(await notes(b), 0);
  await click(b, "Включить звук");
  for (const e of [
    x,
    null,
    { ...x, id: "old", version: 0 },
    { ...x, schema: 2, version: 2 },
  ])
    await event(a, e);
  await a.waitForTimeout(200);
  assert.equal(await notes(a), 4);
  const both = { ...x, id: "next", version: 2, action: "confirm" };
  await Promise.all([event(a, both), event(b, both)]);
  await a.waitForTimeout(350);
  assert.equal((await notes(a)) + (await notes(b)), 8);
  await click(a, "Взять");
  await a.getByText(/Заказ изменён/).waitFor();
  await a.getByText(/Попыток 1/).waitFor();
  assert.equal(conflicts, 1);
  await click(a, "Изменить");
  const editor = a.getByRole("dialog", { name: "Изменить" });
  await editor.waitFor();
  const search = editor.getByRole("searchbox", { name: "Найти блюдо" });
  await search.fill("неизвестное блюдо");
  await editor.getByText("Блюда не найдены").waitFor();
  await search.fill("сет");
  const dish = editor.getByRole("button", { name: /Сет «Темпурный»/ });
  await dish.click();
  await editor.getByText("В заказе").waitFor();
  assert.equal(await dish.isDisabled(), true);
  assert.equal(
    await editor.getByRole("spinbutton", { name: "Количество" }).count(),
    2,
  );
  await editor.getByLabel("Причина").fill("Тест поиска");
  await editor.getByLabel("Согласовано с покупателем").check();
  await search.evaluate((input) => {
    input.form.addEventListener("submit", () => {
      input.dataset.submitted = "true";
    });
  });
  await search.press("Enter");
  assert.equal(await search.getAttribute("data-submitted"), null);
  assert.equal(edits, 0);
  await editor.getByRole("button", { name: "Закрыть" }).click();
  const before = await notes(a);
  await a.evaluate(() => window.bus.onerror());
  await a.waitForTimeout(400);
  queue = [
    ...queue,
    { ...sample, id: "new2", number: 109 },
    { ...sample, id: "new3", number: 110 },
  ];
  await a.waitForTimeout(1700);
  assert.equal(await notes(a), before + 2);
  await a.getByText(/Новых событий · 2/).waitFor();
  await click(a, "Выключить звук");
  await a.getByText("Звук выключен").waitFor();
  await event(a, { ...x, id: "end", version: 3, action: "ready" });
  await a.waitForTimeout(150);
  assert.equal(await notes(a), before + 2);
  role = "CUSTOMER";
  await a.evaluate(() => window.dispatchEvent(new Event("focus")));
  await a.getByText(/Недостаточно прав/).waitFor();
  assert.equal(await a.evaluate(() => window.opened - window.closedStreams), 0);
  role = "";
  await b.evaluate(() => window.dispatchEvent(new Event("focus")));
  await b.getByText("Рабочее место").waitFor();
  assert.equal(await b.getByText("Регистрация").count(), 0);
  assert.equal(await b.evaluate(() => window.opened - window.closedStreams), 0);
  console.log(
    "SSE, PCM, дедупликация, две вкладки, конфликт, поиск блюд, обрыв, тишина, отзыв прав и сессии проверены",
  );
} finally {
  await browser.close();
}

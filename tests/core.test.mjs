import test from "node:test";
import assert from "node:assert/strict";
import {
  schedule,
  canSchedule,
  cents,
  hours,
  local,
  money,
  request,
  ApiError,
} from "../app/core.ts";
test("Копейки и неизвестная доставка", () => {
  assert.equal(cents("1.10") + cents("0.2"), 130n);
  assert.equal(cents("1000000000000000000.99"), 100000000000000000099n);
  assert.equal(money(null), "Уточняется");
  assert.equal(money("0.00"), "0 ₽");
});
test("Начало дня по Тюмени и исключения", () => {
  assert.equal(local(Date.parse("2026-12-27T19:00Z")), "2026-12-28T00:00");
  const c = { hours: [["10:00", "22:00"]], exceptions: { "2027-01-04": null } };
  assert.deepEqual(hours(c, "2026-12-28"), c.hours[0]);
  assert.equal(hours(c, "2027-01-04"), null);
});
test("Сетевые параметры и конфликт версии", async (t) => {
  const call = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ detail: "stale_version" }, { status: 409 }),
  );
  await assert.rejects(
    request("/orders", "POST", { consent: true }, "test-key"),
    (e) => e instanceof ApiError && e.detail === "stale_version",
  );
  const [path, opts] = call.mock.calls[0].arguments;
  assert.equal(path, "/api/v1/orders");
  assert.equal(opts.credentials, "include");
  assert.equal(opts.headers["Idempotency-Key"], "test-key");
  assert.equal(opts.cache, "no-store");
});
test("Предзаказ по Тюмени учитывает исключения, открытие, закрытие и точный горизонт", () => {
  const now = Date.parse("2026-12-28T10:15:01+05:00");
  const c = {
    hours: Array(7).fill(["10:00", "10:45"]),
    exceptions: { "2026-12-29": null, "2026-12-30": ["10:07", "10:15"] },
    horizon: 3,
  };
  assert.deepEqual(schedule(c, now), [
    { day: "2026-12-28", times: ["10:30"] },
    { day: "2026-12-30", times: ["10:07"] },
    { day: "2026-12-31", times: ["10:00", "10:15"] },
  ]);
  for (const value of [
    "2026-12-28T10:15",
    "2026-12-28T10:45",
    "2026-12-29T10:15",
    "2026-12-31T10:16",
  ])
    assert.equal(canSchedule(c, value, now), false);
  assert.equal(canSchedule(c, "2026-12-31T10:15", now), true);
  assert.deepEqual(schedule({ ...c, closed: true }, now), []);
  assert.deepEqual(schedule(c, now, "2026-12-28T10:23")[0].times, [
    "10:23",
    "10:30",
  ]);
});

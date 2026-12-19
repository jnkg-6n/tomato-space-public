import assert from "node:assert/strict";
import test from "node:test";
import { dateKey, holiday, lightCount, monthView, rewards, sign, visitIsland } from "./calendar.ts";
import { seasonFor, seasons, weatherFor } from "./seasons.ts";

test("按本地月份选季节，冬季降雪，其余季节降雨", () => {
  assert.deepEqual(
    Array.from({ length: 12 }, (_, i) => seasonFor(i + 1)),
    [
      "冬季",
      "冬季",
      "春季",
      "春季",
      "春季",
      "夏季",
      "夏季",
      "夏季",
      "秋季",
      "秋季",
      "秋季",
      "冬季",
    ],
  );
  for (const season of seasons) {
    assert.equal(weatherFor(season, 0), season === "冬季" ? "飘雪" : "细雨");
    assert.equal(weatherFor(season, 0.99), "晴朗");
  }
});

function mock() {
  const data = new Map();
  return {
    get length() {
      return data.size;
    },
    key: (i) => Array.from(data.keys())[i] ?? null,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
  };
}
test("来访按自然日去重，不自动点灯，断访保留岛龄", () => {
  const store = mock();
  for (let i = 0; i < 2; i++)
    assert.deepEqual(visitIsland(store, "2026-12-31"), { age: 1, streak: 1 });
  assert.equal(monthView(store, "2026-12").count, 0);
  assert.deepEqual(visitIsland(store, "2027-01-01"), { age: 2, streak: 2 });
  assert.deepEqual(visitIsland(store, "2027-01-03"), { age: 4, streak: 1 });
});
test("已有签到计入来访，闰日和重复点灯只算一天", () => {
  const store = mock();
  sign(store, new Date(2028, 1, 28));
  sign(store, new Date(2028, 1, 29));
  visitIsland(store, "2028-02-29");
  assert.deepEqual(visitIsland(store, "2028-03-01"), { age: 3, streak: 3 });
});
for (const [year, m, len] of [
  [2026, 2, 28],
  [2028, 2, 29],
  [2026, 4, 30],
  [2026, 12, 31],
]) {
  test(`${year}-${m} full month, duplicate and rollover`, () => {
    const store = mock();
    for (let d = 1; d <= len; d++) {
      const date = new Date(year, m - 1, d, 0, 1);
      const { view, celebrate } = sign(store, date);
      assert.equal(view.days.length, len);
      assert.equal(view.count, d);
      assert.equal(celebrate, d === len);
      assert.equal(sign(store, date).celebrate, false);
    }
    assert.equal(sign(store, new Date(year, m, 1)).view.count, 1);
    assert.equal(monthView(store, dateKey(new Date(year, m - 1, 1)).slice(0, 7)).full, true);
  });
  test(`missing day in ${len}-day month`, () => {
    const store = mock();
    for (let d = 2; d <= len; d++)
      assert.equal(sign(store, new Date(year, m - 1, d)).celebrate, false);
  });
}

test("累计点灯跨月去重，来访、错误日期与未来日期不解锁摆件", () => {
  const store = mock();
  visitIsland(store, "2026-01-01");
  store.setItem("dengyu:2026-02-30", "bad");
  store.setItem("dengyu:2027-01-01", "future");
  for (let i = 0; i < 365; i++) {
    const now = new Date(2026, 0, i + 1, 12);
    sign(store, now);
    sign(store, now);
    const count = lightCount(store, dateKey(now));
    assert.equal(count, i + 1);
    assert.deepEqual(rewards(count), {
      flowers: i >= 6,
      boat: i >= 29,
      statue: i >= 99,
      anniversary: i >= 364,
    });
  }
  assert.equal(holiday("2026-12-25"), "冬夜星树");
  assert.equal(holiday("2027-01-01"), "新年灯笼");
  assert.equal(holiday("2026-04-01"), "");
});

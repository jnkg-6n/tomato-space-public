import assert from "node:assert/strict";
import test from "node:test";
import { dateKey, monthView, sign } from "./calendar.ts";

function mock() {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
}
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

import assert from "node:assert/strict";
import test from "node:test";
import {
  importSnapshot,
  overall,
  readDay,
  readHistory,
  recordBook,
  recordChanges,
  saveReview,
  shift,
  summary,
} from "./footprint-state.ts";
import { changeTask, defaults, reconcile } from "./study-state.ts";

function memory() {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (k, v) => data.set(k, v),
    key: (i) => Array.from(data.keys())[i],
    get length() {
      return data.size;
    },
  };
}
const date = "2026-12-31";
const end = new Date(2026, 11, 31, 23, 58).getTime();

test("旧版只导入有据可查的汇总，跨年恢复过期专注不重复结算", () => {
  const db = memory();
  const old = { ...defaults, date, end, total: 50, rounds: 2 };
  importSnapshot(db, old);
  const next = reconcile(old, end + 300000);
  for (let i = 0; i < 2; i++) recordChanges(db, old, next, end + 300000);
  importSnapshot(db, old);
  const stats = summary(readDay(db, date));
  assert.equal(stats.minutes, 75);
  assert.equal(stats.rounds, 3);
  assert.equal(stats.tasks, 0);
  assert.equal(db.length, 1);
});
test("暂停与休息不产生专注记录", () => {
  const db = memory();
  recordChanges(db, { ...defaults, end }, defaults, end - 1);
  const rest = { ...defaults, date, end, mode: 1 };
  recordChanges(db, rest, reconcile(rest, end), end);
  assert.equal(db.length, 0);
});
test("今日任务与计划共享完成记录，改名、撤销和次日清理不重复计算", () => {
  const db = memory();
  const task = { name: "阅读", id: "a", done: false };
  const old = { ...defaults, date, tasks: [task], plans: [{ id: "p", steps: [task] }] };
  const done = { ...old, ...changeTask(old, { ...task, done: true }) };
  const edited = { ...done, ...changeTask(done, { ...task, name: "阅读一章", done: true }) };
  recordChanges(db, old, done, end);
  recordChanges(db, done, edited, end);
  assert.equal(summary(readDay(db, date)).tasks, 1);
  assert.match(readDay(db, date).entries[0].label, /一章/);
  recordChanges(db, edited, old, end);
  assert.equal(summary(readDay(db, date)).tasks, 0);
  recordChanges(db, old, done, end);
  recordChanges(db, done, reconcile(done, end + 300000), end + 300000);
  assert.equal(summary(readDay(db, date)).tasks, 1);
});
test("阅读进度按日合并，复盘和签到单独保存，不增加学习天数", () => {
  const db = memory();
  const review = ["学会了", "难点", "下一步"];
  saveReview(db, date, review);
  db.setItem("dengyu:2026-12-30", new Date(end - 86400000).toISOString());
  for (const progress of [10, 30]) recordBook(db, { id: "b", title: "诗集", progress }, end);
  recordBook(db, { id: "b", title: "诗集", progress: 40 }, end + 300000);
  const { history } = readHistory(db);
  assert.equal(history[date].entries.length, 1);
  assert.match(history[date].entries[0].label, /30%/);
  assert.deepEqual(history[date].review, review);
  assert.equal(history["2026-12-30"].entries[0].kind, "light");
  assert.deepEqual(overall(history, shift(date, 1)), { days: 2, streak: 2, minutes: 0, rounds: 0 });
  assert.equal(overall(history, shift(date, 3)).streak, 0);
});
test("损坏的日期不影响其他日期，也不会被复盘覆盖", () => {
  const db = memory();
  db.setItem("tomato-footprints:2026-12-31", "{");
  saveReview(db, shift(date, 1), ["好", "", ""]);
  assert.equal(readHistory(db).damaged, true);
  assert.throws(() => saveReview(db, date, ["", "", ""]));
  assert.equal(db.getItem("tomato-footprints:2026-12-31"), "{");
  assert.equal(readHistory(db).history["2027-01-01"].review[0], "好");
});

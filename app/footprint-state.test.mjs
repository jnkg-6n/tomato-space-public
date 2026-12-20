import assert from "node:assert/strict";
import test from "node:test";
import {
  duration,
  importSnapshot,
  investments,
  overall,
  planBrief,
  readDay,
  readHistory,
  recordBook,
  recordChanges,
  saveReview,
  shift,
  summary,
  todayBrief,
  weekBrief,
} from "./footprint-state.ts";
import {
  changeTask,
  defaults,
  finishFocus,
  reconcile,
  resetTimer,
  restoreStudy,
  startTask,
  toggleTimer,
} from "./study-state.ts";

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

test("小屿今日摘要按任务 ID 匹配提前结束的时长，不带示例、笔记或标识", () => {
  const store = memory();
  const task = { id: "private-id", name: "线性代数", done: false };
  const s = startTask({ ...defaults, date, tasks: [task] }, task, end);
  const finished = finishFocus(s, end + 73000);
  recordChanges(store, s, finished, end + 73000);
  saveReview(store, date, ["私人复盘", "", ""]);
  const brief = todayBrief(
    date,
    [...defaults.tasks, { ...task, name: "代数练习" }],
    readDay(store, date),
  );
  assert.match(brief, /已记录专注 1 分钟 13 秒，完整 0 轮/);
  assert.match(brief, /待办：代数练习（今日专注 1 分钟 13 秒）/);
  assert.match(brief, /已完成 0\/1 项/);
  assert.doesNotMatch(brief, /私人复盘|private-id|线性代数|精读英文/);
});

test("小屿七日统计跨年只含最近七天数字，不带书名和任务内容", () => {
  const store = memory();
  for (const offset of [-6, -5, 0, 1, 2]) {
    const day = shift(date, offset);
    importSnapshot(store, {
      ...defaults,
      date: day,
      total: 15,
      rounds: 1,
      tasks: [{ id: "a", name: "私人任务", done: true }],
    });
  }
  const brief = weekBrief(store, "2027-01-01");
  assert.match(brief, /共专注 45 分钟，有专注记录 3 天/);
  assert.match(brief, /12-27：专注 0 分钟/);
  assert.match(brief, /01-01：专注 15 分钟，完成任务 1 项/);
  assert.doesNotMatch(brief, /12-25|01-02|私人任务/);
  assert.equal(brief.split("\n").length, 9);
});

test("小屿计划摘要限制长度，优先展示待办，跳过未填写的步骤", () => {
  const plan = {
    name: "",
    goal: "",
    steps: [{ name: "  " }],
    description: "私密说明",
    guidance: "私密指导",
  };
  assert.equal(planBrief(plan), "");
  assert.match(planBrief({ ...plan, name: "微积分" }), /尚未安排任务/);
  const steps = Array.from({ length: 8 }, (_, i) => ({
    id: String(i),
    name: i === 0 ? "已完成项" : "🌿".repeat(100),
    done: i === 0,
  }));
  const brief = planBrief({
    ...plan,
    name: "备考",
    goal: "复习",
    steps: [...plan.steps, ...steps],
  });
  assert.match(brief, /已完成 1\/8 项/);
  assert.match(brief, /另有 2 项未列出/);
  assert.doesNotMatch(brief, /私密|已完成项|�/);
  assert.ok(brief.length < 1000);
});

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

test("关联计划后暂停刷新、改名移除、切换任务按实际秒数结算一次", () => {
  const db = memory(),
    [a, b] = defaults.tasks;
  const initial = { ...defaults, date, plans: [{ id: "p", name: "计划", goal: "", steps: [a] }] };
  const running = startTask(initial, a, end);
  const paused = restoreStudy(JSON.stringify(toggleTimer(running, end + 15700)));
  const resumed = startTask(paused, a, end + 45700);
  const modified = { ...resumed, tasks: [b], plans: [] };
  const next = startTask(modified, b, end + 70000);
  for (let i = 0; i < 2; i++) recordChanges(db, modified, next, end + 70000);
  const finished = finishFocus(next, end + 90500);
  recordChanges(db, next, finished, end + 90500);
  const day = readDay(db, date);
  assert.deepEqual(
    day.entries.map((e) => e.seconds),
    [40, 20],
  );
  assert.ok(day.entries[0].label.includes(a.name));
  assert.equal(day.entries[0].started, end);
  assert.equal(finished.rounds, 0);
  assert.equal(finished.total, 1);
  assert.equal(summary(day).minutes, 1);
  const spent = investments(readHistory(db).history);
  assert.equal(spent.plans.get("p"), 40);
  assert.equal(spent.tasks.get(b.id), 20);
  assert.equal(duration(20 / 60), "20 秒");
});
test("跨日完整专注按结束日归属，换日后恢复不重复结算", () => {
  const db = memory(),
    a = defaults.tasks[0];
  const s = startTask({ ...defaults, date }, a, end);
  const old = restoreStudy(JSON.stringify(s));
  const next = finishFocus(old, s.end + 5000);
  recordChanges(db, old, next, s.end + 5000);
  assert.equal(next.rounds, 1);
  assert.equal(next.mode, 1);
  assert.equal(next.tasks[0].done, false);
  assert.equal(readDay(db, date).entries.length, 0);
  assert.equal(readDay(db, shift(date, 1)).entries[0].taskId, a.id);
  assert.equal(investments(readHistory(db).history).tasks.get(a.id), 1500);
});
test("放弃不留足迹，自由专注暂停后提前结束不触发长休", () => {
  const start = end - 3600000,
    db = memory(),
    s = toggleTimer({ ...defaults, date, rounds: 3 }, start);
  const paused = toggleTimer(s, start + 2700);
  recordChanges(db, paused, resetTimer(paused), start + 6000);
  assert.equal(db.length, 0);
  const next = finishFocus(paused, start + 90000);
  recordChanges(db, paused, next, start + 90000);
  assert.equal(next.remainder, 2);
  assert.equal(next.mode, 0);
  assert.equal(next.rounds, 3);
  assert.equal(readDay(db, date).entries[0].taskId, undefined);
  assert.equal(reconcile(toggleTimer(next, start + 90000), start + 1590000).mode, 2);
});

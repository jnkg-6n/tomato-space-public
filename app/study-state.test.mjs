import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { recordings } from "./audio.ts";
import {
  advanceTimer,
  appendSteps,
  changeTask,
  defaults,
  reconcile,
  restoreStudy,
  reviewSteps,
  savePlan,
  scenes,
  schedule,
  sounds,
  startDay,
  suggestedSteps,
  switchScene,
} from "./study-state.ts";

test("小屿识别任务列表，跳过代码块、标题、链接及已勾选项", () => {
  const answer = [
    "建议如下",
    "- **第一周：**",
    "1. 读第一章",
    "2、做练习",
    "- [ ] 复盘",
    "- [x] 旧任务",
    "• **整理错题**",
    "- https://example.org/",
    "~~~",
    "- 代码块",
    "~~~",
    "- <img src=x>",
  ].join("\r\n");
  assert.deepEqual(suggestedSteps(answer), ["读第一章", "做练习", "复盘", "整理错题"]);
  assert.deepEqual(suggestedSteps("请告诉我学习目标。"), []);
  assert.equal(suggestedSteps("- 练习\n".repeat(15)).length, 8);
});

test("挑选任务只追加新项目，保留已有进度、草稿和今日关联，重复确认无效", () => {
  const old = { id: "old", name: "阅读 Unit 1", done: true };
  const plan = { id: "plan", name: "英语", goal: "阅读", steps: [old] };
  const state = { ...defaults, plans: [plan], tasks: [old] };
  const names = ["  阅读  UNIT １ ", " ", "听力", " 听力 ", "字".repeat(81), " 写作 "];
  assert.deepEqual(reviewSteps(plan, names), [
    "任务重复",
    "请填写任务",
    "",
    "任务重复",
    "请缩短到 80 字以内",
    "",
  ]);
  const next = appendSteps(plan, names);
  assert.deepEqual(
    next.steps.map((t) => t.name),
    ["阅读 Unit 1", "听力", "写作"],
  );
  assert.equal(next.steps[0], old);
  assert.equal(next.steps[0].done, true);
  assert.ok(next.steps.slice(1).every((t) => !t.done));
  assert.equal(new Set(next.steps.map((t) => t.id)).size, 3);
  assert.equal(appendSteps(next, names), next);
  assert.equal(plan.steps.length, 1);
  assert.equal(state.plans[0], plan);
  const saved = savePlan(state, next);
  assert.equal(saved.plans[0], next);
  assert.deepEqual(saved.tasks, [old]);
});

test("旧版任务保留内容和完成状态，并迁移为稳定 ID", () => {
  const state = restoreStudy(
    JSON.stringify({
      tasks: [
        { name: "阅读", done: true },
        { name: "阅读", done: false },
      ],
      book: "笔记",
    }),
  );
  assert.notEqual(state.tasks[0].id, state.tasks[1].id);
  assert.equal(state.tasks[0].done, true);
  assert.equal(state.book, "笔记");
  assert.deepEqual(restoreStudy(JSON.stringify(state)), state);
});
test("拒绝损坏的存档", () => {
  for (const raw of ["{", "null", '{"minutes":[0]}', '{"tasks":[null]}', '{"mode":5}'])
    assert.throws(() => restoreStudy(raw));
});
test("倒计时按绝对时间恢复，完成后只计一次", () => {
  const running = { ...defaults, end: 100000 };
  assert.equal(advanceTimer(running, 96500).left, 4);
  const finished = advanceTimer(running, 105000);
  assert.equal(finished.total, 25);
  assert.equal(finished.mode, 1);
  assert.equal(advanceTimer(finished, 110000), finished);
});
test("第四轮后进入长休，休息不增加学习时长", () => {
  const rest = advanceTimer({ ...defaults, end: 5, rounds: 3 }, 5);
  assert.equal(rest.mode, 2);
  const next = advanceTimer({ ...rest, end: 10 }, 10);
  assert.equal(next.mode, 0);
  assert.equal(next.total, 25);
  assert.equal(next.rounds, 4);
});
test("跨日保留未完成任务与阅读内容", () => {
  const state = startDay(
    { ...defaults, date: "2026-12-31", rounds: 2, book: "段落" },
    "2027-01-01",
  );
  assert.equal(state.tasks.length, 2);
  assert.equal(state.book, "段落");
  assert.equal(state.rounds, 0);
});
test("昨天已结束的计时在今天打开时不重复计入", () => {
  const end = new Date(2026, 11, 31, 23, 55).getTime();
  const result = reconcile({ ...defaults, date: "2026-12-31", end }, end + 600000);
  assert.equal(result.total, 0);
  assert.equal(result.end, 0);
  assert.equal(result.rounds, 0);
});

test("跨年专注按结束日计算轮次，隔天恢复与准时结算一致", () => {
  const end = new Date(2027, 0, 1, 0, 5).getTime();
  const running = { ...defaults, date: "2026-12-31", rounds: 3, total: 75, end };
  const finished = reconcile(running, end);
  assert.equal(finished.mode, 1);
  assert.equal(finished.rounds, 1);
  assert.equal(finished.total, 25);
  const later = new Date(2027, 0, 2, 9).getTime();
  assert.deepEqual(reconcile(running, later), reconcile(finished, later));
});

const step = { id: "a", name: "练习", done: false };
const plan = { id: "p", name: "数学", goal: "复习", steps: [step, { ...step, id: "b" }] };
test("同名步骤独立安排，重复加入不复制，双向同步并跨日保留进度", () => {
  const tasks = schedule(schedule([step], step), plan.steps[1]);
  assert.equal(tasks.length, 2);
  let state = { ...defaults, date: "2026-12-15", plans: [plan], tasks };
  state = { ...state, ...changeTask(state, { ...tasks[1], name: "复习函数" }) };
  assert.equal(state.plans[0].steps[0].name, "复习函数");
  state = { ...state, ...changeTask(state, { ...state.plans[0].steps[0], done: true }) };
  assert.equal(state.tasks[1].done, true);
  const tomorrow = startDay(restoreStudy(JSON.stringify(state)), "2026-12-16");
  assert.deepEqual(tomorrow.tasks, [plan.steps[1]]);
  assert.equal(tomorrow.plans[0].steps[0].done, true);
});
test("计划重排和改名按 ID 同步，删除关联保留今日任务", () => {
  const state = { ...defaults, tasks: [step], plans: [plan] };
  const updated = savePlan(state, { ...plan, steps: [plan.steps[1], { ...step, name: "改名" }] });
  assert.equal(updated.tasks[0].name, "改名");
  assert.equal(updated.plans[0].steps[0].id, "b");
  assert.deepEqual(savePlan(state, { ...plan, steps: [] }).tasks, [step]);
});
test("拒绝重复子任务 ID 和损坏的计划", () => {
  for (const plans of [
    null,
    [null],
    [{ ...plan, steps: [step, step] }],
    [{ ...plan, steps: [{}] }],
  ])
    assert.throws(() => restoreStudy(JSON.stringify({ plans })));
});

test("计划说明与学习指导支持多行恢复，兼容未填写的旧计划", () => {
  const detailed = { ...plan, description: "第一周\n第二周", guidance: "先自测，再复盘" };
  for (const item of [plan, detailed]) {
    assert.deepEqual(restoreStudy(JSON.stringify({ plans: [item] })).plans, [item]);
  }
  for (const bad of [{ description: 42 }, { guidance: [] }])
    assert.throws(() => restoreStudy(JSON.stringify({ plans: [{ ...plan, ...bad }] })));
});

test("旧存档和未知背景回到听雨湖居，选中的背景可恢复", () => {
  assert.equal(restoreStudy("{}").scene, "lake");
  assert.equal(restoreStudy('{"scene":"missing"}').scene, "lake");
  for (const scene of ["snow", "bamboo", "coast"])
    assert.equal(restoreStudy(JSON.stringify({ scene })).scene, scene);
});

test("每个场景仅有三种专属环境音，旧存档跨场景选择回退到对应默认音", () => {
  assert.equal(sounds.length, 12);
  assert.equal(new Set(scenes.flatMap((scene) => scene.tracks)).size, 12);
  for (const scene of scenes) {
    assert.equal(scene.tracks.length, 3);
    for (const sound of sounds.keys()) {
      const state = restoreStudy(JSON.stringify({ scene: scene.id, sound, level: 62 }));
      assert.equal(state.sound, scene.tracks.includes(sound) ? sound : scene.tracks[0]);
      assert.equal(state.level, 62);
    }
  }
});
test("切换和刷新后逐场景保留上一次选择", () => {
  let state = defaults;
  for (const item of scenes)
    state = { ...state, ...switchScene(state, item.id), sound: item.tracks[2] };
  state = restoreStudy(JSON.stringify(state));
  for (const item of scenes) {
    state = { ...state, ...switchScene(state, item.id) };
    assert.equal(state.sound, item.tracks[2]);
  }
});

test("每个环境音关联独立且非空的录音文件", () => {
  assert.equal(recordings.length, sounds.length);
  const hashes = recordings.map(([name, gain]) => {
    const data = readFileSync(new URL(`../public/ambience/${name}.mp3`, import.meta.url));
    assert.ok(data.length > 0 && gain > 0);
    return createHash("sha256").update(data).digest("hex");
  });
  assert.equal(new Set(hashes).size, sounds.length);
});

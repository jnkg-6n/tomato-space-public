import type { Plan, StudyState } from "./study-state";

export type Entry = {
  id: string;
  kind: "focus" | "task" | "book" | "light";
  at: number;
  label: string;
  seconds?: number;
  started?: number;
  taskId?: string;
  planId?: string;
  early?: boolean;
  minutes?: number;
  rounds?: number;
};
export type Day = { entries: Entry[]; review: string[] };
export type History = Record<string, Day>;
export const blank = (): Day => ({ entries: [], review: ["", "", ""] });
export const localDay = (time: number) => new Date(time).toLocaleDateString("sv-SE");
export function shift(day: string, n: number) {
  const d = new Date(`${day}T12:00:00`);
  return localDay(d.setDate(d.getDate() + n));
}

export function duration(minutes: number) {
  const seconds = Math.round(minutes * 60);
  const h = Math.floor(seconds / 3600),
    m = Math.floor(seconds / 60) % 60,
    r = seconds % 60;
  return [h && `${h} 小时`, m && `${m} 分钟`, r && `${r} 秒`].filter(Boolean).join(" ") || "0 分钟";
}
export function investments(history: History) {
  const tasks = new Map<string, number>(),
    plans = new Map<string, number>();
  for (const day of Object.values(history))
    for (const e of day.entries) {
      if (e.kind !== "focus" || !e.seconds) continue;
      if (e.taskId) tasks.set(e.taskId, (tasks.get(e.taskId) ?? 0) + e.seconds);
      if (e.planId) plans.set(e.planId, (plans.get(e.planId) ?? 0) + e.seconds);
    }
  return { tasks, plans };
}
export function summary(day?: Day) {
  let seconds = 0,
    rounds = 0,
    tasks = 0,
    books = 0;
  for (const e of day?.entries ?? []) {
    seconds += e.seconds ?? (e.minutes ?? 0) * 60;
    rounds += e.rounds ?? 0;
    if (e.kind === "task") tasks++;
    if (e.kind === "book") books++;
  }
  return {
    minutes: seconds / 60,
    rounds,
    tasks,
    books,
    active: !!(rounds || seconds || tasks || books),
  };
}
export function overall(history: History, today: string) {
  let minutes = 0,
    rounds = 0,
    days = 0,
    streak = 0;
  const active = new Set<string>();
  for (const [date, day] of Object.entries(history)) {
    if (date > today) continue;
    const stats = summary(day);
    minutes += stats.minutes;
    rounds += stats.rounds;
    if (stats.active) {
      days++;
      active.add(date);
    }
  }
  for (
    let day = active.has(today) ? today : shift(today, -1);
    active.has(day);
    day = shift(day, -1)
  )
    streak++;
  return { minutes: Math.round(minutes * 60) / 60, rounds, days, streak };
}

const prefix = "tomato-footprints:";
export function readDay(store: Storage, date: string): Day {
  const raw = store.getItem(prefix + date);
  if (raw === null) return blank();
  return parseDay(raw);
}

// Only include fields that are visible in the editable chat draft.
function short(value: string, limit = 42) {
  const text = value.replace(/\s+/g, " ").trim();
  const chars = Array.from(text);
  return chars.length > limit ? `${chars.slice(0, limit).join("")}…` : text;
}

function taskLines(tasks: Plan["steps"], seconds = new Map<string, number>()) {
  const sorted = [...tasks].sort((a, b) => Number(a.done) - Number(b.done));
  const lines = sorted.slice(0, 6).map((task) => {
    const time = seconds.get(task.id);
    return `· ${task.done ? "已完成" : "待办"}：${short(task.name)}${time ? `（今日专注 ${duration(time / 60)}）` : ""}`;
  });
  if (tasks.length > 6) lines.push(`另有 ${tasks.length - 6} 项未列出`);
  return lines;
}

export function planBrief(plan: Plan) {
  const steps = plan.steps.filter((step) => step.name.trim());
  const name = short(plan.name),
    goal = short(plan.goal, 100);
  if (!name && !goal && !steps.length) return "";
  return [
    `当前计划：${name || "未命名计划"}`,
    goal && `目标：${goal}`,
    steps.length
      ? `进度：已完成 ${steps.filter((step) => step.done).length}/${steps.length} 项`
      : "尚未安排任务",
    ...taskLines(steps),
  ]
    .filter(Boolean)
    .join("\n");
}

export function todayBrief(date: string, tasks: StudyState["tasks"], day: Day) {
  const actual = tasks.filter((task) => !task.id.startsWith("sample-") && task.name.trim());
  const stats = summary(day);
  const times = investments({ [date]: day }).tasks;
  return [
    `今日学习（${date}）`,
    `已记录专注 ${duration(stats.minutes)}，完整 ${stats.rounds} 轮`,
    actual.length
      ? `今日清单：已完成 ${actual.filter((task) => task.done).length}/${actual.length} 项`
      : "今日清单暂无自建任务",
    ...taskLines(actual, times),
  ].join("\n");
}

export function weekBrief(store: Storage, today: string) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = shift(today, i - 6);
    return { date, ...summary(readDay(store, date)) };
  });
  const total = days.reduce((sum, day) => sum + day.minutes, 0);
  return [
    `近 7 天学习足迹（截至 ${today}）`,
    `共专注 ${duration(total)}，有专注记录 ${days.filter((day) => day.minutes > 0).length} 天`,
    ...days.map(
      (day) => `${day.date.slice(5)}：专注 ${duration(day.minutes)}，完成任务 ${day.tasks} 项`,
    ),
  ].join("\n");
}
export function parseDay(raw: string): Day {
  const data = JSON.parse(raw);
  if (
    !Array.isArray(data?.entries) ||
    !data.entries.every(
      (e: Entry) =>
        e &&
        typeof e.id === "string" &&
        typeof e.label === "string" &&
        Number.isFinite(e.at) &&
        ["focus", "task", "book"].includes(e.kind) &&
        (e.seconds === undefined ||
          (Number.isSafeInteger(e.seconds) &&
            e.seconds > 0 &&
            (e.id === "legacy" || e.seconds <= 5400))) &&
        (e.started === undefined || Number.isSafeInteger(e.started)) &&
        (e.taskId === undefined || typeof e.taskId === "string") &&
        (e.planId === undefined || typeof e.planId === "string") &&
        (e.early === undefined || typeof e.early === "boolean") &&
        Number.isSafeInteger(e.minutes ?? 0) &&
        Number.isSafeInteger(e.rounds ?? 0),
    ) ||
    !Array.isArray(data.review) ||
    data.review.length !== 3 ||
    !data.review.every((t: unknown) => typeof t === "string")
  )
    throw Error("Invalid footprint");
  return data;
}
export function readHistory(store: Storage) {
  const history: History = {};
  let damaged = false;
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (!key || !(key.startsWith(prefix) || key.startsWith("dengyu:"))) continue;
    const date = key.split(":")[1];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || history[date]) continue;
    try {
      const day = readDay(store, date);
      const light = store.getItem(`dengyu:${date}`);
      if (light)
        day.entries.push({
          kind: "light",
          id: "light",
          at: Date.parse(light) || 0,
          label: "在灯屿点亮了灯",
        });
      history[date] = day;
    } catch {
      damaged = true;
    }
  }
  return { history, damaged };
}
function save(store: Storage, date: string, day: Day) {
  store.setItem(prefix + date, JSON.stringify(day));
}
export function saveReview(store: Storage, date: string, review: string[]) {
  save(store, date, { ...readDay(store, date), review });
}
export function recordBook(
  store: Storage,
  book: { id: string; title: string; progress: number },
  now: number,
) {
  const date = localDay(now);
  const day = readDay(store, date);
  const id = `book:${book.id}`;
  day.entries = day.entries.filter((e) => e.id !== id);
  day.entries.push({
    kind: "book",
    id,
    at: now,
    label: `阅读《${book.title}》 · ${book.progress}%`,
  });
  save(store, date, day);
}
// A legacy snapshot has totals but no reliable completion times.
export function importSnapshot(store: Storage, s: StudyState) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date) || store.getItem(prefix + s.date) !== null) return;
  const day = blank();
  if (s.total || s.remainder || s.rounds)
    day.entries.push({
      id: "legacy",
      kind: "focus",
      at: 0,
      minutes: s.total,
      seconds: s.remainder ? s.total * 60 + s.remainder : undefined,
      rounds: s.rounds,
      label: `专注 ${duration(s.total + (s.remainder ?? 0) / 60)} · ${s.rounds} 轮`,
    });
  for (const t of s.tasks)
    if (t.done && !t.id.startsWith("sample-"))
      day.entries.push({
        id: `task:${t.id}`,
        kind: "task",
        at: 0,
        label: `完成「${t.name}」`,
      });
  if (day.entries.length) save(store, s.date, day);
}
function tasks(s: StudyState) {
  return new Map([...s.tasks, ...s.plans.flatMap((p) => p.steps)].map((t) => [t.id, t]));
}
export function recordChanges(store: Storage, old: StudyState, next: StudyState, now: number) {
  let changed = false;
  const result = next.result;
  if (result && result !== old.result) {
    const { at, seconds, early, taskName, ...fields } = result;
    const date = localDay(at),
      day = readDay(store, date);
    const id = `focus:${at}`;
    if (!day.entries.some((e) => e.id === id)) {
      day.entries.push({
        ...fields,
        id,
        kind: "focus",
        at,
        seconds,
        early,
        rounds: early ? 0 : 1,
        label: `${taskName || "自由专注"} · ${duration(seconds / 60)}${early ? " · 提前结束" : ""}`,
      });
      save(store, date, day);
      changed = true;
    }
  }
  if (old.tasks === next.tasks && old.plans === next.plans) return changed;
  const before = tasks(old),
    date = localDay(now);
  let day: Day | undefined;
  for (const task of tasks(next).values()) {
    const was = before.get(task.id);
    if (!task.done && !was?.done) continue;
    if (task.done === was?.done && task.name === was.name) continue;
    day ??= readDay(store, date);
    const id = `task:${task.id}`;
    const entry = day.entries.find((e) => e.id === id);
    if (!task.done) day.entries = day.entries.filter((e) => e.id !== id);
    else if (entry) entry.label = `完成「${task.name}」`;
    else if (!was?.done)
      day.entries.push({ id, kind: "task", at: now, label: `完成「${task.name}」` });
  }
  if (day) save(store, date, day);
  return changed || !!day;
}

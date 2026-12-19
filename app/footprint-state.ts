import type { StudyState } from "./study-state";

export type Entry = {
  id: string;
  kind: "focus" | "task" | "book" | "light";
  at: number;
  label: string;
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
export function summary(day?: Day) {
  let minutes = 0,
    rounds = 0,
    tasks = 0,
    books = 0;
  for (const e of day?.entries ?? []) {
    minutes += e.minutes ?? 0;
    rounds += e.rounds ?? 0;
    if (e.kind === "task") tasks++;
    if (e.kind === "book") books++;
  }
  return { minutes, rounds, tasks, books, active: !!(rounds || minutes || tasks || books) };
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
  return { minutes, rounds, days, streak };
}

const prefix = "tomato-footprints:";
export function readDay(store: Storage, date: string): Day {
  const raw = store.getItem(prefix + date);
  if (raw === null) return blank();
  return parseDay(raw);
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
  if (s.total || s.rounds)
    day.entries.push({
      id: "legacy",
      kind: "focus",
      at: 0,
      minutes: s.total,
      rounds: s.rounds,
      label: `专注 ${s.total} 分钟 · ${s.rounds} 轮`,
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
  if (old.end && old.end <= now && !next.end && old.mode === 0 && next.mode !== 0) {
    const date = localDay(old.end),
      day = readDay(store, date);
    const id = `focus:${old.end}`;
    if (!day.entries.some((e) => e.id === id)) {
      const minutes = old.minutes[0];
      day.entries.push({
        id,
        kind: "focus",
        at: old.end,
        minutes,
        rounds: 1,
        label: `完成专注 · ${minutes} 分钟`,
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

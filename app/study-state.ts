export const modes = ["专注", "短休", "长休"];
export const sounds = [
  "湖畔雨声",
  "湖上远雷",
  "夏夜虫鸣",
  "雪夜炉火",
  "竹溪滴雨",
  "海湾潮汐",
  "雪岭长风",
  "雪地脚步",
  "竹林鸟鸣",
  "山涧流水",
  "岸边海鸥",
  "小舟划水",
];

export const scenes = [
  { id: "lake", tracks: [0, 1, 2], name: "听雨湖居", subtitle: "RAIN ON THE LAKE" },
  { id: "snow", tracks: [3, 6, 7], name: "暮雪山居", subtitle: "ALPINE TWILIGHT" },
  { id: "bamboo", tracks: [4, 8, 9], name: "竹隐溪亭", subtitle: "BAMBOO CREEK" },
  { id: "coast", tracks: [5, 10, 11], name: "落日海湾", subtitle: "SUNSET BAY" },
];
export function sceneFor(id: string) {
  return scenes.find((scene) => scene.id === id) ?? scenes[0];
}
export function switchScene(state: StudyState, id: string) {
  const next = sceneFor(id);
  const sceneSounds = { ...state.sceneSounds, [state.scene]: state.sound };
  return { scene: next.id, sceneSounds, sound: sceneSounds[next.id] ?? next.tracks[0] };
}
type Task = { id: string; name: string; done: boolean };
export type Plan = {
  id: string;
  name: string;
  goal: string;
  description?: string;
  guidance?: string;
  steps: Task[];
};
export function newId() {
  return crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join("-");
}

// Model output is plain text. Only list items are eligible for manual review.
export function suggestedSteps(answer: string) {
  const items: string[] = [];
  let fence = "";
  for (const raw of answer.split(/\r?\n/)) {
    const line = raw.trim();
    const marker = line.match(/^(```|~~~)/)?.[1];
    if (marker) {
      if (!fence) fence = marker;
      else if (fence === marker) fence = "";
      continue;
    }
    if (fence) continue;
    const item = line.match(/^(?:[-*+•]\s+|\d{1,2}[.、．)）]\s*|[①-⑩]\s*)(.+)$/u)?.[1];
    if (!item || /^\[[xX]\]/.test(item)) continue;
    const name = item
      .replace(/^\[ \]\s*/, "")
      .replace(/\*\*(.+?)\*\*/g, "$1")
      .trim();
    if (!name || /[：:]$|https?:\/\/|[<>]/i.test(name)) continue;
    items.push(name);
    if (items.length === 8) break;
  }
  return items;
}

export function reviewSteps(plan: Plan, names: string[]) {
  const key = (name: string) => name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
  const seen = new Set(plan.steps.map((step) => key(step.name)));
  return names.map((value) => {
    const name = value.trim();
    const normalized = key(name);
    if (!name) return "请填写任务";
    if (name.length > 80) return "请缩短到 80 字以内";
    if (seen.has(normalized)) return "任务重复";
    seen.add(normalized);
    return "";
  });
}

export function appendSteps(plan: Plan, names: string[]): Plan {
  const errors = reviewSteps(plan, names);
  const added = names
    .filter((_, i) => !errors[i])
    .slice(0, 8)
    .map((name) => ({ id: newId(), name: name.trim(), done: false }));
  return added.length ? { ...plan, steps: [...plan.steps, ...added] } : plan;
}
// A scheduled step shares its ID with its today entry, even after renaming.
export function changeTask(state: StudyState, task: Task) {
  const replace = (item: Task) => (item.id === task.id ? task : item);
  return {
    tasks: state.tasks.map(replace),
    plans: state.plans.map((plan) => ({ ...plan, steps: plan.steps.map(replace) })),
  };
}
export function schedule(tasks: Task[], step: Task) {
  return tasks.some((t) => t.id === step.id) ? tasks : [step, ...tasks];
}
export function savePlan(state: StudyState, plan: Plan) {
  const steps = new Map(plan.steps.map((t) => [t.id, t]));
  return {
    plans: state.plans.some((p) => p.id === plan.id)
      ? state.plans.map((p) => (p.id === plan.id ? plan : p))
      : [plan, ...state.plans],
    tasks: state.tasks.map((t) => steps.get(t.id) ?? t),
  };
}

type Session = { started?: number; taskId?: string; taskName?: string; planId?: string };
type Result = Session & { at: number; seconds: number; early: boolean };
export const defaults = {
  date: "",
  scene: scenes[0].id,
  plans: [] as Plan[],
  tasks: ["精读英文文献", "整理课堂笔记", "复习线性代数"].map((name, i) => ({
    id: `sample-${i}`,
    name,
    done: i === 2,
  })),
  minutes: [25, 5, 15],
  mode: 0,
  left: 1500,
  end: 0,
  session: null as Session | null,
  // Transient settlement for recordChanges. Only the daily footprint persists it.
  result: null as Result | null,
  remainder: 0, // Today’s seconds beyond whole minutes.
  offset: 0, // Elapsed milliseconds within the paused countdown second.
  rounds: 0,
  total: 0,
  notes: ["欢迎来到听雨湖居，点击任务圆圈即可标记完成。"],
  read: false,
  sound: 0,
  sceneSounds: {} as Record<string, number>,
  level: 45,
  book: "",
};

export type StudyState = typeof defaults;

// Accept tasks from storage versions predating persistent task IDs.
export function restoreStudy(raw: string): StudyState {
  const data = JSON.parse(raw);
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw new Error("Invalid study data");
  const state: StudyState = { ...defaults, ...data };
  const scene = sceneFor(state.scene);
  state.scene = scene.id;
  state.sceneSounds = {};
  for (const item of scenes) {
    const saved = data.sceneSounds?.[item.id];
    if (item.tracks.includes(saved)) state.sceneSounds[item.id] = saved;
  }
  state.sound = scene.tracks.includes(data.sound)
    ? data.sound
    : (state.sceneSounds[scene.id] ?? scene.tracks[0]);
  if (
    !Array.isArray(state.plans) ||
    !Array.isArray(state.tasks) ||
    !Array.isArray(state.notes) ||
    !state.notes.every((n) => typeof n === "string") ||
    !Array.isArray(state.minutes) ||
    state.minutes.length !== 3 ||
    !state.minutes.every((n) => Number.isInteger(n) && n >= 1 && n <= 90) ||
    ![0, 1, 2].includes(state.mode) ||
    ![state.total, state.rounds, state.level, state.left, state.end].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ) ||
    typeof state.book !== "string" ||
    typeof state.date !== "string" ||
    typeof state.read !== "boolean"
  )
    throw new Error("Invalid study fields");
  state.result = null;
  const f = state.session;
  if (
    !Number.isInteger(state.remainder) ||
    state.remainder < 0 ||
    state.remainder >= 60 ||
    !Number.isInteger(state.offset) ||
    state.offset < 0 ||
    state.offset >= 1000 ||
    (f !== null &&
      (typeof f !== "object" ||
        Array.isArray(f) ||
        state.mode !== 0 ||
        (f.started !== undefined && (!Number.isSafeInteger(f.started) || f.started < 0)) ||
        (f.taskId !== undefined &&
          (typeof f.taskId !== "string" || !f.taskId || typeof f.taskName !== "string")) ||
        (f.taskName !== undefined && typeof f.taskName !== "string") ||
        (f.planId !== undefined && typeof f.planId !== "string")))
  )
    throw Error("Invalid focus session");
  const used = new Set<string>();
  state.tasks = state.tasks.map((task, i) => {
    if (typeof task?.name !== "string" || typeof task.done !== "boolean")
      throw new Error("Invalid task");
    let id = typeof task.id === "string" && task.id ? task.id : `legacy-${i}`;
    while (used.has(id)) id += "-copy";
    used.add(id);
    return { id, name: task.name, done: task.done };
  });
  const ids = new Set<string>();
  const steps = new Map<string, Task>();
  for (const plan of state.plans) {
    if (
      typeof plan?.id !== "string" ||
      !plan.id ||
      ids.has(plan.id) ||
      typeof plan.name !== "string" ||
      !plan.name.trim() ||
      typeof plan.goal !== "string" ||
      (plan.description !== undefined && typeof plan.description !== "string") ||
      (plan.guidance !== undefined && typeof plan.guidance !== "string") ||
      !Array.isArray(plan.steps)
    )
      throw new Error("Invalid plan");
    ids.add(plan.id);
    for (const step of plan.steps) {
      if (
        typeof step?.id !== "string" ||
        !step.id ||
        steps.has(step.id) ||
        typeof step.name !== "string" ||
        !step.name.trim() ||
        typeof step.done !== "boolean"
      )
        throw new Error("Invalid step");
      steps.set(step.id, step);
    }
  }
  state.tasks = state.tasks.map((task) => steps.get(task.id) ?? task);
  return state;
}

export function startDay(state: StudyState, date: string): StudyState {
  if (state.date === date) return state;
  return {
    ...state,
    date,
    remainder: 0,
    rounds: 0,
    total: 0,
    tasks: state.date ? state.tasks.filter((task) => !task.done) : state.tasks,
  };
}

export function advanceTimer(old: StudyState, now: number): StudyState {
  if (!old.end) return old;
  const remaining = Math.max(0, Math.ceil((old.end - now) / 1000));
  if (remaining) return remaining === old.left ? old : { ...old, left: remaining };
  const focus = old.mode === 0,
    next = focus ? ((old.rounds + 1) % 4 ? 1 : 2) : 0;
  const duration = old.minutes[old.mode];
  return {
    ...old,
    session: null,
    offset: 0,
    result: focus
      ? { ...old.session, at: old.end, seconds: duration * 60, early: false }
      : old.result,
    mode: next,
    end: 0,
    left: old.minutes[next] * 60,
    total: old.total + (focus ? duration : 0),
    rounds: old.rounds + Number(focus),
    read: false,
    notes: [`${modes[old.mode]}结束，已完成 ${duration} 分钟。`, ...old.notes].slice(0, 20),
  };
}
export function reconcile(state: StudyState, now: number) {
  const today = new Date(now).toLocaleDateString("sv-SE");
  if (state.end && state.end <= now) {
    const endDay = new Date(state.end).toLocaleDateString("sv-SE");
    return startDay(advanceTimer(startDay(state, endDay), now), today);
  }
  return advanceTimer(startDay(state, today), now);
}

export function resetTimer(s: StudyState, mode = s.mode): StudyState {
  return { ...s, mode, end: 0, left: s.minutes[mode] * 60, offset: 0, session: null };
}
export function toggleTimer(s: StudyState, now: number): StudyState {
  if (s.end) {
    if (now >= s.end) return reconcile(s, now);
    const left = Math.ceil((s.end - now) / 1000);
    return { ...s, end: 0, left, offset: left * 1000 - (s.end - now) };
  }
  const session =
    s.mode === 0 && !s.session && s.left === s.minutes[0] * 60 ? { started: now } : s.session;
  return { ...s, session, end: now + s.left * 1000 - s.offset, offset: 0 };
}
export function inFocus(s: StudyState) {
  return s.mode === 0 && !!(s.end || s.session || s.left !== s.minutes[0] * 60);
}
export function finishFocus(state: StudyState, now: number) {
  const s = reconcile(state, now);
  if (!inFocus(s)) return s;
  const seconds = Math.max(0, s.minutes[0] * 60 - s.left);
  const next = resetTimer(s);
  if (!seconds) return next;
  const sum = s.remainder + seconds;
  return {
    ...next,
    total: s.total + Math.floor(sum / 60),
    remainder: sum % 60,
    result: { ...s.session, at: now, seconds, early: true },
  };
}
export function startTask(state: StudyState, task: Task, now: number) {
  if (inFocus(state) && state.session?.taskId === task.id)
    return state.end ? reconcile(state, now) : toggleTimer(state, now);
  const s = resetTimer(finishFocus(state, now), 0);
  const planId = s.plans.find((p) => p.steps.some((t) => t.id === task.id))?.id;
  return {
    ...s,
    end: now + s.left * 1000,
    session: { started: now, taskId: task.id, taskName: task.name, planId },
  };
}

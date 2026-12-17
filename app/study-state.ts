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

import type { History } from "./footprint-state";

export type Memory = { id: string; text: string; at: number; pinned: boolean };
export type IslandPost = {
  welcomed?: boolean;
  classic?: boolean;
  flowerSpot?: number;
  statueSpot?: number;
  letters?: { id: string; written: string; due: string; text: string; read: boolean }[];
};
export type Profile = {
  name: string;
  bio: string;
  goal: string;
  avatar: string;
  since: string;
  memories: Memory[];
  island?: IslandPost;
};
export const initialProfile: Profile = {
  name: "旅人",
  bio: "",
  goal: "",
  avatar: "lake",
  since: "",
  memories: [],
};
export const profileKey = "tomato-profile-v1";
export const portraits = [
  "lake",
  "snow",
  "bamboo",
  "coast",
  "cat",
  "rabbit",
  "dog",
  "bird",
  "sail",
  "moon",
  "trees",
  "mountain",
  "coffee",
  "book",
  "flower",
  "star",
];
export function parseProfile(raw: string): Profile {
  const value: Profile = JSON.parse(raw);
  if (
    !value ||
    typeof value.name !== "string" ||
    !value.name.trim() ||
    value.name.length > 24 ||
    typeof value.bio !== "string" ||
    value.bio.length > 100 ||
    typeof value.goal !== "string" ||
    value.goal.length > 60 ||
    typeof value.avatar !== "string" ||
    (!portraits.includes(value.avatar) &&
      (value.avatar.length > 600000 ||
        !/^data:image\/(webp|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(value.avatar))) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value.since) ||
    new Date(value.since).toISOString().slice(0, 10) !== value.since ||
    !Array.isArray(value.memories)
  )
    throw Error("个人资料格式异常");
  const ids = new Set<string>();
  for (const m of value.memories) {
    if (
      typeof m.id !== "string" ||
      !m.id ||
      ids.has(m.id) ||
      typeof m.text !== "string" ||
      !m.text.trim() ||
      m.text.length > 500 ||
      !Number.isSafeInteger(m.at) ||
      m.at <= 0 ||
      m.at > 8640000000000000 ||
      typeof m.pinned !== "boolean"
    )
      throw Error("经历格式异常");
    ids.add(m.id);
  }
  const post = value.island;
  if (post !== undefined) {
    if (
      !post ||
      typeof post !== "object" ||
      Array.isArray(post) ||
      [post.welcomed, post.classic].some((v) => v !== undefined && typeof v !== "boolean") ||
      [post.flowerSpot, post.statueSpot].some((v) => v !== undefined && ![0, 1, 2].includes(v)) ||
      (post.letters !== undefined && !Array.isArray(post.letters))
    )
      throw Error("灯屿资料格式异常");
    const letters = new Set<string>();
    for (const letter of post.letters ?? []) {
      if (
        typeof letter?.id !== "string" ||
        !letter.id ||
        letters.has(letter.id) ||
        typeof letter.text !== "string" ||
        !letter.text.trim() ||
        letter.text.length > 1000 ||
        typeof letter.read !== "boolean" ||
        letter.due <= letter.written ||
        ![letter.due, letter.written].every(
          (d) =>
            typeof d === "string" &&
            /^\d{4}-\d{2}-\d{2}$/.test(d) &&
            Number.isFinite(Date.parse(d)) &&
            new Date(d).toISOString().slice(0, 10) === d,
        )
      )
        throw Error("灯屿信件格式异常");
      letters.add(letter.id);
    }
  }
  return value;
}

export function journey(history: History, today: string) {
  let completed = 0,
    lights = 0;
  const books = new Set<string>();
  const days = Object.keys(history)
    .filter((date) => date <= today && Number.isFinite(Date.parse(date)))
    .sort();
  const events = days.flatMap((date) => {
    const day = history[date];
    const rows = day.entries.map((entry) => {
      if (entry.kind === "task") completed++;
      if (entry.kind === "book") books.add(entry.id);
      if (entry.kind === "light") lights++;
      return { date, at: entry.at, kind: entry.kind, text: entry.label, id: date + entry.id };
    });
    if (day.review[0]?.trim())
      return [
        ...rows,
        { date, at: 0, kind: "review" as const, text: day.review[0], id: `${date}review` },
      ];
    return rows;
  });
  return { completed, lights, read: books.size, events, firstDay: days[0] ?? today };
}

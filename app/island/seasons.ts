export const seasons = ["春季", "夏季", "秋季", "冬季"] as const;
export type Season = (typeof seasons)[number];
export function seasonFor(month: number): Season {
  return seasons[Math.floor(((month + 9) % 12) / 3)];
}
export function weatherFor(season: Season, roll: number) {
  if (season === "冬季") return roll < 0.65 ? "飘雪" : "晴朗";
  return roll < { 春季: 0.38, 夏季: 0.45, 秋季: 0.24 }[season] ? "细雨" : "晴朗";
}
export type Weather = ReturnType<typeof weatherFor>;

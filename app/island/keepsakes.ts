import type * as T from "three";
import type { IslandPost } from "../profile-state";
import { holiday, rewards } from "./calendar";
import type { createModelKit } from "./models";

export function keepsakes(scene: T.Scene, boat: T.Group, kit: ReturnType<typeof createModelKit>) {
  const { group, box, part, cream, beam, wood, gold, batch, glow } = kit;
  const desk = group(scene, 1.05, 1, 4.28);
  desk.rotation.y = -0.25;
  for (const x of [-0.67, 0.67])
    for (const z of [-0.32, 0.32]) box(desk, beam, x, 0.43, z, 0.1, 0.86, 0.1);
  box(desk, wood, 0, 0.9, 0, 1.65, 0.14, 0.88);
  for (const side of [-1, 1])
    box(desk, cream, side * 0.22, 1, 0.04, 0.44, 0.065, 0.52).rotation.z = side * 0.1;
  box(desk, "#b05045", 0.03, 1.04, 0.22, 0.04, 0.02, 0.29);
  box(desk, beam, -0.63, 1.23, -0.12, 0.046, 0.52, 0.046);
  part(desk, "pine", gold, -0.63, 1.54, -0.12, 0.22, 0.28, 0.22);
  glow(desk, -0.63, 1.4, -0.12, 1.1);
  batch(desk);
  const flowers = group(scene);
  part(flowers, "base", "#bb553d", 0, 0.26, 0, 0.39, 0.52, 0.39);
  part(flowers, "post", "#ffbe7f", 0, 0.5, 0, 0.43, 0.09, 0.43);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4,
      x = 0.29 * Math.cos(a),
      z = 0.29 * Math.sin(a),
      y = 1.05 + 0.17 * Math.cos(i * 4);
    part(flowers, "post", "#55845c", x, y / 2, z, 0.028, y, 0.028);
    part(flowers, "ball", "#659c59", x, 0.72, z, 0.22, 0.095, 0.13).rotation.z = a;
    for (let j = 0; j < 5; j++)
      part(
        flowers,
        "ball",
        i % 2 ? "!#ff937e" : cream,
        x + 0.115 * Math.cos(j * 1.257),
        y + 0.115 * Math.sin(j * 1.257),
        z,
        0.086,
        0.086,
        0.08,
      );
    part(flowers, "ball", gold, x, y, z + 0.07, 0.075, 0.075, 0.075);
  }
  batch(flowers);
  const statue = group(scene);
  for (let j = 0; j < 3; j++)
    part(
      statue,
      "base",
      j === 1 ? "#ba905a" : "#4c6574",
      0,
      0.11 + j * 0.19,
      0,
      0.59 - j * 0.09,
      0.21,
      0.59 - j * 0.09,
    );
  // Two bronze pages cradle a warm glass flame.
  for (const side of [-1, 1]) {
    part(statue, "rock", "#528786", side * 0.36, 1.09, 0, 0.21, 0.73, 0.33).rotation.z =
      -side * 0.39;
    box(statue, gold, side * 0.36, 1.09, 0.28, 0.038, 1.22, 0.035).rotation.z = -side * 0.39;
  }
  part(statue, "ball", gold, 0, 1.45, 0, 0.28, 0.4, 0.28);
  part(statue, "pine", cream, 0, 1.83, 0, 0.22, 0.46, 0.22);
  glow(statue, 0, 1.5, 0, 1.9);
  batch(statue);
  const trim = group(boat);
  box(trim, "#348787", 0, 1.62, 0, 2.78, 0.1, 1.41);
  for (const side of [-1, 1]) {
    box(trim, gold, 0, 1.53, side * 0.686, 2.78, 0.05, 0.05);
    box(trim, "#278887", 0, 0.41, side * 0.66, 2.45, 0.19, 0.075);
    for (const x of [-1, 0, 1])
      part(trim, "ball", "!#ff8353", x, 1.31, side * 0.7, 0.102, 0.159, 0.102);
  }
  box(trim, wood, 0.74, 2.41, 0, 0.05, 0.88, 0.05);
  box(trim, "!#f39458", 0.42, 2.65, 0, 0.62, 0.34, 0.055);
  batch(trim);
  const tree = group(scene, -6.78, 1, 1.98);
  for (let j = 0; j < 3; j++)
    part(tree, "pine", "#327665", 0, 0.76 + 0.5 * j, 0, 0.75 - j * 0.14, 1.25, 0.75 - j * 0.14);
  for (let i = 0; i < 17; i++) {
    const r = 0.63 - i * 0.026;
    part(
      tree,
      "ball",
      i % 2 ? gold : "!#fc6553",
      Math.cos(i * 2.4) * r,
      0.34 + i * 0.1,
      Math.sin(i * 2.4) * r,
      0.08,
      0.08,
      0.08,
    );
  }
  part(tree, "rock", cream, 0, 2.45, 0, 0.21, 0.3, 0.21);
  glow(tree, 0, 2.45, 0, 1.3);
  batch(tree);
  const lanterns = group(scene);
  for (const x of [0.52, 4.98]) {
    part(lanterns, "ball", "!#ff5035", x, 3.42, 2.69, 0.31, 0.42, 0.31);
    part(lanterns, "post", gold, x, 2.91, 2.69, 0.06, 0.33, 0.06);
    glow(lanterns, x, 3.42, 2.7, 1.7);
  }
  batch(lanterns);
  const wreath = group(scene);
  for (let i = 0; i < 42; i++) {
    const a = (i * Math.PI) / 21;
    part(
      wreath,
      "rock",
      i % 2 ? cream : gold,
      9.9 * Math.cos(a),
      0.23,
      8.2 * Math.sin(a),
      0.14,
      0.23,
      0.14,
    );
  }
  batch(wreath);
  const flowerSpots = [
    [4.86, 1.28, 2.74],
    [0.66, 1.28, 2.74],
    [-4.42, 1, 3.82],
  ] as const;
  const statueSpots = [
    [-3.72, 1, 4.11],
    [3.07, 1, 4.09],
    [-6.26, 1, 2.98],
  ] as const;
  function arrange(count: number, today: string, post: IslandPost) {
    const earned = rewards(count);
    flowers.visible = earned.flowers;
    flowers.position.fromArray(flowerSpots[post.flowerSpot ?? 0]);
    statue.visible = earned.statue;
    statue.position.fromArray(statueSpots[post.statueSpot ?? 0]);
    trim.visible = earned.boat && !post.classic;
    tree.visible = holiday(today) === "冬夜星树";
    lanterns.visible = holiday(today) === "新年灯笼";
  }
  arrange(0, "", {});
  wreath.visible = false;
  return { desk, arrange, wreath };
}

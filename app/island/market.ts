import type * as T from "three";
import type { createModelKit } from "./models";
export function market(
  scene: T.Scene,
  kit: ReturnType<typeof createModelKit>,
  random: () => number,
) {
  const { group, part, box, batch, wood, beam, gold, cream, roof, glow } = kit;
  const house = group(scene, 2.75, 0.97, 0.15);
  house.name = "湖畔书屋";
  box(house, wood, 0, 0.15, 0.45, 5.6, 0.3, 5);
  box(house, beam, 0, 1.57, 0, 4.7, 2.6, 3.55);
  const windows = group(house);
  for (const side of [-1, 1]) {
    box(house, roof, side * 1.35, 4.02, 0, 4.18, 0.19, 4.6).rotation.z = -side * 0.85;
    for (let k = 0; k < 10; k++)
      box(house, "#394858", side * 1.35, 4.13, -2.22 + k * 0.49, 4.18, 0.065, 0.045).rotation.z =
        -side * 0.85;
    for (const z of [-2.27, 2.27])
      box(house, wood, side * 1.35, 4.03, z, 4.18, 0.25, 0.17).rotation.z = -side * 0.85;
    for (let j = 0; j < 5; j++)
      box(windows, gold, side * 2.36, 1.57, -1.31 + j * 0.65, 0.06, 1.8, 0.52);
  }
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.51;
    box(windows, i % 2 ? gold : cream, x, 1.53, 1.8, 0.44, 2.1, 0.055);
    const h = 2.48 - Math.abs(x) * 1.11;
    box(windows, gold, x, 2.87 + h / 2, 1.8, 0.44, h, 0.055);
  }
  for (const y of [1.96, 2.78, 3.54]) box(house, wood, 0, y, 1.86, y > 3 ? 3.4 : 4.72, 0.085, 0.12);
  for (const x of [-2.25, -0.77, 0.77, 2.25]) box(house, wood, x, 1.49, 2.17, 0.14, 2.48, 0.14);
  box(house, beam, 0, 0.41, 2.5, 4.6, 0.23, 0.5);
  box(house, "#734636", 1.52, 4.15, -0.87, 0.61, 2.24, 0.64);
  box(house, beam, 1.52, 5.3, -0.87, 0.8, 0.16, 0.85);
  // Bookcases, doorway, terrace and gable trim
  for (const side of [-1, 1]) {
    for (let level = 0; level < 4; level++) {
      box(house, wood, side * 1.54, 0.68 + level * 0.42, 1.94, 1.39, 0.064, 0.23);
      for (let j = 0; j < 10; j++) {
        const h = 0.18 + random() * 0.17;
        box(
          house,
          ["#743332", "#2e4850", "#805c32", "#876052"][j % 4],
          side * (0.94 + j * 0.13),
          0.71 + level * 0.42 + h / 2,
          1.94,
          0.11,
          h,
          0.14,
        );
      }
    }
    for (let j = 0; j < 16; j++)
      part(
        house,
        "ball",
        gold,
        side * (0.09 + j * 0.162),
        5.46 - j * 0.184,
        2.38,
        0.038,
        0.038,
        0.038,
      );
    for (let j = 0; j < 6; j++)
      box(house, wood, side * 2.43, 0.75, -1.6 + j * 0.68, 0.068, 0.94, 0.06);
    box(house, wood, side * 2.43, 1.23, 0.1, 0.11, 0.09, 3.55);
  }
  box(house, wood, 0, 1.35, 1.9, 0.09, 2.17, 0.13);
  for (let j = 0; j < 3; j++)
    box(house, wood, 0, 0.33 - j * 0.112, 2.76 + j * 0.165, 1.8, 0.135, 0.23);
  part(house, "post", beam, 0, 3.98, 1.94, 0.42, 0.125, 0.42).rotation.x = 1.571;
  part(house, "post", cream, 0, 3.98, 2.02, 0.35, 0.06, 0.35).rotation.x = 1.571;
  box(house, beam, 0, 4.09, 2.063, 0.035, 0.24, 0.03);
  box(house, beam, 0.085, 3.98, 2.063, 0.19, 0.035, 0.03);
  glow(windows, 0, 2, 2.3, 4);
  batch(windows);
  batch(house);
  const stalls: T.Group[] = [];
  for (let j = 0; j < 3; j++) {
    const stall = group(scene, -5.68 + j * 2.12, 0.97, 1.4 + j * 0.46);
    stalls.push(stall);
    stall.name = "书摊";
    stall.rotation.y = 0.22;
    box(stall, wood, 0, 0.45, 0, 1.88, 0.9, 1.15);
    for (const x of [-0.85, 0.85])
      for (const z of [-0.47, 0.47]) box(stall, beam, x, 1.3, z, 0.08, 1.75, 0.08);
    for (let k = 0; k < 7; k++) {
      const c = k % 2 ? "#ffdfac" : ["#e05e47", "#518782", "#de8c38"][j];
      box(stall, c, -0.9 + k * 0.3, 2.16, 0, 0.3, 0.12, 1.82).rotation.x = 0.21;
      box(stall, c, -0.9 + k * 0.3, 1.88, 0.85, 0.3, 0.24, 0.08);
      box(
        stall,
        ["#e9bb76", "#3c6474", "#ac4a45"][k % 3],
        -0.74 + k * 0.24,
        1.05,
        0.21,
        0.19,
        0.22 + random() * 0.25,
        0.32,
      );
    }
    box(stall, gold, 0, 1.76, 0.45, 1.48, 0.05, 0.1);
    glow(stall, 0, 1.5, 0.68, 2.1);
    batch(stall);
  }
  const fair = group(scene);
  for (let i = 0; i <= 36; i++) {
    const x = -7 + i * 0.375,
      y = 4.45 - 0.78 * Math.abs(Math.sin((i * Math.PI) / 18));
    if (i % 18 === 0) part(fair, "post", beam, x, 2.65, 2.78, 0.055, 3.7, 0.055);
    if (i < 36) {
      const next = 4.45 - 0.78 * Math.abs(Math.sin(((i + 1) * Math.PI) / 18));
      box(fair, beam, x + 0.1875, (y + next) / 2, 2.78, 0.415, 0.025, 0.025).rotation.z =
        Math.atan2(next - y, 0.375);
    }
    if (i % 4 === 2) {
      part(fair, "ball", "!#ff6842", x, y - 0.23, 2.78, 0.18, 0.23, 0.18);
      glow(fair, x, y - 0.23, 2.92, 1.5);
    } else part(fair, "ball", cream, x, y - 0.06, 2.78, 0.048, 0.07, 0.048);
  }
  const guests: T.Group[] = [];
  for (let j = 0; j < 9; j++) {
    const x = [-5.6, -4.65, -3, -1.95, 0.04, 1.26, 2.24, 3.91, 4.65][j],
      z = [2.59, 2.94, 3.61, 3.7, 3.87, 3.4, 3.79, 3.31, 3.25][j];
    const person = group(scene, x, 1, z);
    guests.push(person);
    const coat = ["#b25a46", "#54788c", "#d9b56c", "#e2c5ac"][j % 4];
    const skin = ["#d78e65", "#e9ac79", "#b97555"][j % 3];
    const hair = j % 3 ? "#482d24" : "#896041";
    for (const side of [-1, 1]) {
      box(person, beam, side * 0.088, 0.2, 0, 0.114, 0.35, 0.14);
      box(person, "#282734", side * 0.088, 0.048, 0.035, 0.15, 0.09, 0.22);
      part(person, "post", coat, side * 0.218, 0.57, 0, 0.061, 0.34, 0.064).rotation.z =
        side * 0.21;
      part(person, "ball", skin, side * 0.25, 0.385, 0.02, 0.064, 0.075, 0.068);
      part(person, "ball", beam, side * 0.072, 0.934, 0.162, 0.019, 0.024, 0.017);
    }
    part(person, "post", coat, 0, 0.55, 0, 0.192, 0.44, 0.154);
    part(person, "ball", skin, 0, 0.945, 0, 0.187, 0.21, 0.178);
    part(person, "ball", hair, 0, 1.047, -0.035, 0.2, 0.145, 0.195);
    part(person, "post", j % 2 ? "#df9150" : "#ffddd0", 0, 0.751, 0, 0.163, 0.066, 0.155);
    if (j % 2) part(person, "ball", hair, 0, 1.17, -0.092, 0.102, 0.105, 0.106);
    else part(person, "post", coat, 0, 1.11, 0.06, 0.217, 0.042, 0.21);
    person.rotation.y = j % 2 ? -0.7 : 0.64;
    batch(person);
  }
  batch(fair);
  const lining = group(house);
  for (const z of [-1.77, 1.77]) {
    for (let i = 0; i < 20; i++) {
      const height = 2.65 - i * 0.13;
      box(lining, wood, 0, 2.8 + i * 0.13, z, height * 1.79, 0.14, 0.04);
    }
  }
  batch(lining);
  return { house, windows, guests, stalls };
}

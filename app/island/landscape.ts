import type * as T from "three";
import type { createModelKit } from "./models";
export function landscape(
  scene: T.Scene,
  kit: ReturnType<typeof createModelKit>,
  random: () => number,
) {
  const { group, part, batch, beam } = kit;
  const tau = Math.PI * 2;
  const land = group(scene);
  part(land, "base", "#614745", 0, 0.23, 0, 8.75, 1.2, 5.6);
  part(land, "base", "#52634a", 0, 0.86, 0, 8.65, 0.22, 5.5);
  for (let i = 0; i < 96; i++) {
    const a = (tau * i) / 96;
    part(
      land,
      "rock",
      ["#57454b", "#48414b", "#847174"][i % 3],
      8.59 * Math.cos(a),
      0.35,
      5.54 * Math.sin(a),
      0.35 + random() * 0.6,
      0.4 + random() * 0.45,
      0.48 + random() * 0.42,
    );
  }
  for (let i = 0; i < 110; i++) {
    const a = tau * random(),
      r = 0.85 + random() * 0.12,
      x = 8.6 * r * Math.cos(a),
      z = 5.4 * r * Math.sin(a);
    if (z > 4 && Math.abs(x) < 1.6) continue;
    part(land, "rock", i % 2 ? "#426145" : "#314c43", x, 1, z, 0.46, 0.25 + random() * 0.38, 0.46);
    for (let k = 0; k < 3; k++)
      part(
        land,
        "rock",
        ["#ff9479", "#cd96cd", "#ffd680"][i % 3],
        x + random() * 0.4,
        1.45 + random() * 0.18,
        z,
        0.09,
        0.08,
        0.09,
      );
  }
  batch(land);
  function tree(x: number, z: number, h: number) {
    const t = group(scene, x, 0.95, z);
    t.name = "云杉";
    part(t, "post", beam, 0, h * 0.28, 0, 0.13, h * 0.56, 0.13);
    for (let k = 0; k < 4; k++) {
      const r = h * (0.22 - k * 0.032);
      for (let b = 0; b < 9; b++) {
        const a = (tau * b) / 9 + k;
        const branch = part(
          t,
          "pine",
          b % 2 ? "#225449" : "#1e493e",
          Math.cos(a) * r * 0.66,
          h * (0.248 + k * 0.16),
          Math.sin(a) * r * 0.66,
          r * 0.38,
          r * 0.93,
          r * 0.38,
        );
        branch.rotation.set(-Math.sin(a) * 0.38, a, Math.cos(a) * 0.38, "ZXY");
      }
      part(
        t,
        "pine",
        ["#153737", "#1c4942", "#255749", "#356452"][k],
        0,
        h * (0.36 + k * 0.16),
        0,
        r,
        h * 0.43,
        r,
      ).rotation.y = k * 0.67;
    }
    batch(t);
  }
  for (let i = 0; i < 22; i++) {
    const a = Math.PI * (0.04 + (i * 0.92) / 21),
      r = 0.71 + random() * 0.25;
    tree(8.45 * r * Math.cos(a), -5.3 * r * Math.sin(a), 3.45 + random() * 3.7);
  }
  tree(-7, 1.1, 4.6);
  tree(6.9, 1.2, 5.8);
  tree(-0.85, -1, 5.8);
}

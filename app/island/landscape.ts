import type * as T from "three";
import type { createModelKit } from "./models";
import type { Season } from "./seasons";
export function landscape(
  scene: T.Group,
  kit: ReturnType<typeof createModelKit>,
  random: () => number,
  season: Season,
) {
  const { group, part, batch, beam, box } = kit;
  const winter = season === "冬季",
    autumn = season === "秋季";
  const leaves = {
    春季: ["#e67f9b", "#ffb3ba", "#ffd5cf"],
    夏季: ["#24765a", "#499b51", "#94ba52"],
    秋季: ["#ae3523", "#ea6624", "#ffb42f"],
    冬季: ["#7596ae", "#c0ddec", "#f3faff"],
  }[season];
  const tau = Math.PI * 2;
  const land = group(scene);
  part(land, "base", "#614745", 0, 0.23, 0, 8.75, 1.2, 5.6);
  part(
    land,
    "base",
    winter ? "#e3edf5" : autumn ? "#ab703e" : "#52634a",
    0,
    0.86,
    0,
    8.65,
    0.22,
    5.5,
  );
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
    part(
      land,
      "rock",
      winter ? "#e3f1ff" : autumn ? leaves[i % 3] : i % 2 ? "#426145" : "#314c43",
      x,
      1,
      z,
      0.46,
      0.25 + random() * 0.38,
      0.46,
    );
    for (let k = 0; k < 3; k++)
      part(
        land,
        "rock",
        winter
          ? "#ffffff"
          : season === "春季"
            ? leaves[i % 3]
            : ["#ff9479", "#cd96cd", "#ffd680"][i % 3],
        x + random() * 0.4,
        1.45 + random() * 0.18,
        z,
        0.09,
        0.08,
        0.09,
      );
  }
  function tree(x: number, z: number, h: number, broad: boolean) {
    const t = group(scene, x, 0.95, z);
    t.name = "云杉";
    part(t, "post", beam, 0, h * 0.28, 0, 0.13, h * 0.56, 0.13);
    if (broad && !winter) {
      const r = h * 0.235;
      for (let j = 0; j < 7; j++) {
        const a = (tau * j) / 7;
        const y = h * (0.53 + 0.13 * (j % 2));
        const dx = Math.cos(a) * r * 0.74,
          dz = Math.sin(a) * r * 0.74;
        const twig = part(
          t,
          "post",
          beam,
          dx * 0.5,
          y - r * 0.55,
          dz * 0.5,
          0.075,
          r * 1.35,
          0.075,
        );
        twig.rotation.set(Math.sin(a) * 0.61, 0, -Math.cos(a) * 0.61);
        part(t, "rock", leaves[j % 2], dx, y, dz, r * 0.82, r * 0.85, r * 0.86);
      }
      part(t, "rock", leaves[2], 0, h * 0.77, 0, r, r * 0.98, r);
      batch(t);
      return;
    }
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
      if (winter)
        part(
          t,
          "pine",
          leaves[k === 0 ? 1 : 2],
          0,
          h * (0.41 + k * 0.16),
          0,
          r * 0.95,
          h * 0.37,
          r * 0.95,
        ).rotation.y = k * 0.67;
    }
    batch(t);
  }
  for (let i = 0; i < 22; i++) {
    const a = Math.PI * (0.04 + (i * 0.92) / 21),
      r = 0.71 + random() * 0.25;
    tree(
      8.45 * r * Math.cos(a),
      -5.3 * r * Math.sin(a),
      3.45 + random() * 3.7,
      i % (autumn ? 4 : 3) !== 0,
    );
  }
  tree(-7, 1.1, 4.6, true);
  tree(6.9, 1.2, 5.8, true);
  tree(-0.85, -1, 5.8, false);
  if (winter) {
    for (const side of [-1, 1]) {
      box(land, "#eef7ff", 2.75 + side * 1.35, 5.21, 0.15, 4.24, 0.19, 4.84).rotation.z =
        -side * 0.85;
    }
    const snowman = group(scene, 5.98, 1, 2.7);
    part(snowman, "ball", "#e1f5ff", 0, 0.4, 0, 0.49, 0.5, 0.49);
    part(snowman, "ball", "#ffffff", 0, 1.02, 0, 0.36, 0.36, 0.36);
    part(snowman, "post", "#b43229", 0, 0.81, 0, 0.38, 0.14, 0.38);
    for (const x of [-0.13, 0.13]) part(snowman, "ball", beam, x, 1.07, 0.33, 0.045, 0.045, 0.045);
    part(snowman, "pine", "#ff782c", 0, 0.99, 0.44, 0.07, 0.26, 0.07).rotation.x = Math.PI / 2;
    part(snowman, "post", "#28394c", 0, 1.35, 0, 0.43, 0.08, 0.43);
    part(snowman, "post", "#28394c", 0, 1.53, 0, 0.27, 0.33, 0.27);
    batch(snowman);
  } else if (autumn) {
    for (let i = 0; i < 10; i++) {
      const x = (i % 2 ? 1 : -1) * (4.6 + Math.floor(i / 2) * 0.52),
        z = 4.2 - (Math.abs(x) - 4.6) * 0.7;
      const r = 0.23 + random() * 0.16;
      part(land, "rock", i % 3 ? "#f58424" : "#ffbb44", x, 1 + r, z, r, r * 0.85, r);
      part(land, "post", "#53632a", x, 1 + r * 1.94, z, 0.05, 0.18, 0.05);
    }
  } else if (season === "夏季") {
    for (let i = 0; i < 44; i++) {
      const x = (i % 2 ? 1 : -1) * (5 + random() * 4),
        z = 5 + random() * 2.7;
      part(land, "post", "#4e9866", x, 0.04, z, 0.34, 0.04, 0.29);
      if (i % 3 === 0)
        for (let k = 0; k < 6; k++) {
          const a = (tau * k) / 6;
          part(
            land,
            "rock",
            "#ffabc1",
            x + 0.11 * Math.cos(a),
            0.16,
            z + 0.11 * Math.sin(a),
            0.085,
            0.14,
            0.085,
          );
        }
    }
  }
  batch(land);
}

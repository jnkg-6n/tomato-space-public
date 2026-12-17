import * as T from "three";
import type { Season, Weather } from "./seasons";

// One point cloud for drifting petals, leaves, fireflies or snow. Rain uses short 3D streaks.
export function weatherLayer(scene: T.Scene) {
  const count = 1600;
  const flakes = new T.BufferGeometry();
  const drops = new T.BufferGeometry();
  const dots = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage);
  const lines = new T.BufferAttribute(new Float32Array(count * 6), 3).setUsage(T.DynamicDrawUsage);
  flakes.setAttribute("position", dots);
  drops.setAttribute("position", lines);
  const drift = new T.Points(
    flakes,
    new T.PointsMaterial({ transparent: true, depthWrite: false }),
  );
  const rain = new T.LineSegments(
    drops,
    new T.LineBasicMaterial({ color: 0xcbeaff, transparent: true, depthWrite: false }),
  );
  rain.frustumCulled = drift.frustumCulled = false;
  rain.visible = drift.visible = false;
  scene.add(rain, drift);
  const seeds = Array.from({ length: count }, () => [
    Math.random() * 38 - 19,
    Math.random() * 18,
    Math.random() * 34 - 17,
    Math.random(),
  ]);
  let intensity = 0;
  function frame(season: Season, weather: Weather, t: number, dt: number, hide: boolean) {
    const winter = season === "冬季",
      summer = season === "夏季";
    const target = hide || weather === "晴朗" ? 0 : 1;
    intensity += (target - intensity) * Math.min(1, dt * 1.2);
    const wet = !winter && intensity > 0.01;
    rain.visible = wet && !hide;
    drift.visible = !hide && (winter ? intensity > 0.01 : !summer || intensity < 0.95);
    if (hide) return 0;
    if (rain.visible) {
      rain.material.opacity = intensity * 0.34;
      for (let i = 0; i < count; i++) {
        const [x, y, z, f] = seeds[i];
        const h = 18 - ((y + t * (13 + f * 4)) % 18);
        const u = x - h * 0.13;
        lines.setXYZ(i * 2, u, h, z);
        lines.setXYZ(i * 2 + 1, u - 0.045, h + 0.35, z);
      }
      lines.needsUpdate = true;
    }
    if (drift.visible) {
      const n = winter ? count : summer ? 75 : 175;
      flakes.setDrawRange(0, n);
      drift.material.color.set(
        winter ? 0xffffff : summer ? 0xffef85 : season === "春季" ? 0xffb9d4 : 0xff922e,
      );
      drift.material.size = winter ? 0.095 : summer ? 0.085 : 0.13;
      drift.material.opacity = winter
        ? intensity * 0.86
        : summer
          ? (1 - intensity) * (0.66 + 0.22 * Math.sin(t * 2))
          : 0.8;
      for (let i = 0; i < n; i++) {
        const [x, y, z, f] = seeds[i];
        const h = summer
          ? 1.6 + y * 0.16 + Math.sin(t + y) * 0.6
          : 18 - ((y + t * (0.88 + f * 0.58)) % 18);
        dots.setXYZ(
          i,
          x * (summer ? 0.55 : 1) + Math.sin(t * (1 + f) + z) * 0.65 - h * 0.18,
          h,
          z * (summer ? 0.5 : 1) + 0.44 * Math.cos(t + x),
        );
      }
      dots.needsUpdate = true;
    }
    return intensity;
  }
  return frame;
}

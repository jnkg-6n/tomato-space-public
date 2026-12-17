import * as T from "three";
import type { createModelKit } from "./models";
export function ferry(scene: T.Scene, kit: ReturnType<typeof createModelKit>) {
  const { group, materials, part, box, batch, wood, beam, cream, roof, glow } = kit;
  const boat = group(scene, -9, 0, 4);
  boat.name = "渡船";
  part(boat, "base", "#923f2c", 0, 0.29, 0, 1.85, 0.62, 0.72);
  part(boat, "post", "#ffdfad", 0, 0.59, 0, 1.87, 0.105, 0.73);
  box(boat, cream, 0, 1, 0, 2.3, 0.83, 0.98);
  for (let i = -3; i <= 3; i++)
    for (const z of [-0.51, 0.51]) box(boat, wood, i * 0.375, 1, z, 0.068, 0.84, 0.06);
  box(boat, roof, 0, 1.5, 0, 2.69, 0.19, 1.32);
  part(boat, "post", beam, -0.65, 1.77, 0, 0.16, 0.46, 0.16);
  box(boat, wood, 0.74, 1.84, 0, 0.057, 0.75, 0.057);
  part(boat, "ball", cream, 0.74, 2.22, 0, 0.12, 0.12, 0.12);
  for (const side of [-1, 1]) {
    for (let i = -2; i <= 2; i++) box(boat, wood, side * 1.17, 1, i * 0.23, 0.05, 0.83, 0.046);
    for (let i = -6; i <= 6; i++) box(boat, wood, i * 0.21, 0.76, side * 0.575, 0.032, 0.31, 0.028);
    box(boat, cream, 0, 0.92, side * 0.575, 2.54, 0.03, 0.035);
    const ring = new T.Mesh(new T.TorusGeometry(0.148, 0.04, 8, 24), materials.get("!#ff6842"));
    ring.position.set(-0.72, 0.82, side * 0.64);
    boat.add(ring);
  }
  glow(boat, 0.74, 2.22, 0, 1.3);
  batch(boat);
  return { boat };
}

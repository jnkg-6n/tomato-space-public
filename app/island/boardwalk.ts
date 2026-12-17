import * as T from "three";
import type { createModelKit } from "./models";
export function boardwalk(scene: T.Scene, kit: ReturnType<typeof createModelKit>) {
  const { group, materials, part, box, batch, wood, beam, gold, cream, roof, glow } = kit;
  const dock = group(scene),
    lamps: T.Group[] = [],
    targets: T.Object3D[] = [];
  // Curved boardwalk. The lamp pitch adapts to the calendar month.
  const path = (u: number) => new T.Vector3(-9.65 * Math.cos(u), 0.84, 7.15 * Math.sin(u));
  const arc = (f: number) => -0.28 + f * (Math.PI + 0.56);
  for (let i = 0; i < 156; i++) {
    const a = arc(i / 156),
      b = arc((i + 1) / 156);
    const plank = new T.BoxGeometry(),
      pos = plank.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const u = pos.getX(j) < 0 ? a : b,
        v = path(u),
        offset = pos.getZ(j) * 1.38;
      pos.setXYZ(
        j,
        v.x - offset * Math.cos(u),
        v.y + 0.14 * pos.getY(j),
        v.z + offset * Math.sin(u),
      );
    }
    plank.computeVertexNormals();
    dock.add(new T.Mesh(plank, materials.get(i % 3 ? wood : beam)));
    if (i % 4 === 0) {
      const v = path(a);
      part(dock, "post", beam, v.x, 0.42, v.z, 0.108, 0.9, 0.108);
    }
  }
  for (let i = 0; i < 10; i++)
    box(dock, i % 2 ? wood : beam, 0, 0.9, 4.88 + i * 0.18, 1.52, 0.14, 0.177);
  batch(dock);
  const posts = group(scene);
  for (let i = 0; i < 31; i++) {
    const lamp = group(posts);
    lamp.name = `${i + 1} 日`;
    lamps.push(lamp);
    part(lamp, "post", gold, 0, 0.68, 0, 0.116, 0.25, 0.116);
    part(lamp, "pine", roof, 0, 0.89, 0, 0.204, 0.17, 0.204);
    glow(lamp, 0, 0.71, 0, 1.45);
    const hit = part(lamp, "ball", cream, 0, 0.67, 0, 0.34, 0.49, 0.34);
    hit.material = new T.MeshBasicMaterial({ visible: false });
    hit.userData.key = `light${i}`;
    const stand = group(lamp);
    part(stand, "post", beam, 0, 0.24, 0, 0.073, 0.6, 0.073);
    for (const y of [0.06, 0.53, 0.806])
      part(stand, "post", "#ab7846", 0, y, 0, 0.145, 0.055, 0.145);
    for (const x of [-0.09, 0.09]) box(stand, beam, x, 0.68, 0.074, 0.019, 0.255, 0.02);
    part(stand, "ball", "#dd9953", 0, 0.98, 0, 0.035, 0.045, 0.035);
    batch(stand);
  }
  return { lamps, targets, path, arc };
}

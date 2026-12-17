import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
export function createModelKit() {
  const group = (parent: T.Object3D, x = 0, y = 0, z = 0) => {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const geo = {
    box: new T.BoxGeometry(),
    pine: new T.ConeGeometry(1, 1, 9),
    rock: new T.DodecahedronGeometry(1),
    post: new T.CylinderGeometry(1, 1, 1, 12),
    base: new T.CylinderGeometry(1, 0.89, 1, 32),
    ball: new T.SphereGeometry(1, 12, 8),
  };
  const materials = new Map<string, T.Material>();
  function part(
    g: T.Object3D,
    shape: keyof typeof geo,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    if (!materials.has(c))
      materials.set(
        c,
        c.startsWith("!")
          ? new T.MeshBasicMaterial({ color: c.slice(1) })
          : new T.MeshStandardMaterial({ color: c, roughness: 1, flatShading: true }),
      );
    const m = new T.Mesh(geo[shape], materials.get(c));
    g.add(m);
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    return m;
  }
  const box = (
    g: T.Object3D,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => part(g, "box", c, x, y, z, w, h, d);
  // Batch fixed details within each movable object, preserving separate scene nodes.
  const matte = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true }),
    bright = new T.MeshBasicMaterial({ vertexColors: true });
  function batch(g: T.Group) {
    for (const light of [false, true]) {
      const pieces: T.BufferGeometry[] = [];
      for (const obj of [...g.children]) {
        if (!(obj instanceof T.Mesh) || !!obj.material.isMeshBasicMaterial !== light) continue;
        obj.updateMatrix();
        const geom = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
        geom.applyMatrix4(obj.matrix);
        const count = geom.attributes.position.count,
          colors = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) obj.material.color.toArray(colors, i * 3);
        geom.setAttribute("color", new T.BufferAttribute(colors, 3));
        pieces.push(geom);
        g.remove(obj);
      }
      if (pieces.length) g.add(new T.Mesh(mergeGeometries(pieces), light ? bright : matte));
      pieces.forEach((p) => {
        p.dispose();
      });
    }
  }
  const wood = "#78402c",
    beam = "#442a28",
    gold = "!#ffce72",
    cream = "!#fff0ad",
    roof = "#23394a";
  const halo = document.createElement("canvas");
  halo.width = halo.height = 96;
  const ctx = halo.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  const grad = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
  grad.addColorStop(0, "#ffb233e0");
  grad.addColorStop(0.24, "#ff952e65");
  grad.addColorStop(1, "#ff852000");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 96, 96);
  const glowMap = new T.CanvasTexture(halo);
  const glowMat = new T.SpriteMaterial({
    map: glowMap,
    blending: T.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  function glow(g: T.Group, x: number, y: number, z: number, size: number) {
    const sprite = new T.Sprite(glowMat);
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(size);
    g.add(sprite);
  }
  return {
    group,
    geo,
    materials,
    part,
    box,
    batch,
    wood,
    beam,
    gold,
    cream,
    roof,
    glow,
    glowMap,
    glowMat,
  };
}

import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { boardwalk } from "./boardwalk";
import { ferry } from "./ferry";
import { keepsakes } from "./keepsakes";
import { landscape } from "./landscape";
import { market } from "./market";
import { createModelKit } from "./models";
import type { Season, Weather } from "./seasons";
import { weatherLayer } from "./weather";

type Status = { night: boolean; sailing: boolean; message: string };
export function createIsland(
  host: HTMLElement,
  report: (s: Status) => void,
  open: (key: string) => void,
) {
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(38, 1, 0.1, 220);
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(1.6, devicePixelRatio));
  const canvas = renderer.domElement;
  host.append(canvas);
  const orbit = new OrbitControls(cam, canvas);
  orbit.enablePan = false;
  orbit.maxPolarAngle = 1.43;
  orbit.minPolarAngle = 0.27;
  orbit.target.set(0, 1, 0);
  const reset = () => {
    // Widen the vertical view on phones so the camera stays inside the mountain rings.
    const d = Math.min(37, Math.max(32, 37 / cam.aspect));
    cam.fov = T.MathUtils.radToDeg(
      2 * Math.atan(Math.tan(T.MathUtils.degToRad(19)) * Math.max(1, 1 / cam.aspect)),
    );
    cam.updateProjectionMatrix();
    cam.position.set(3, d * 0.267, d);
    orbit.maxDistance = Math.min(39, d * 1.6);
    orbit.minDistance = 11;
    orbit.update();
  };
  const resize = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    reset();
  });
  resize.observe(host);
  let seed = 12345;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const tau = Math.PI * 2;
  const hemi = new T.HemisphereLight(0xffe0e2, 0x8b73aa, 1.55);
  const sun = new T.DirectionalLight(0xffc38c, 2.1);
  sun.position.set(-10, 12, 5);
  scene.add(hemi, sun);
  const skyMat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { night: { value: 0 }, clouds: { value: 0 }, horizon: { value: new T.Color() } },
    vertexShader:
      "varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec3 v;uniform float night,clouds;uniform vec3 horizon;
 void main(){
 float h=max(0.,normalize(v).y);
 vec3 dusk=mix(horizon,vec3(.31,.26,.53),smoothstep(.0,.15,h));
 dusk=mix(dusk,vec3(.26,.34,.48),clouds*.74);
 dusk=mix(dusk,vec3(.027,.07,.22),smoothstep(.1,.4,h));
 vec3 dark=mix(vec3(.105,.15,.28),vec3(.006,.013,.065),smoothstep(0.,.24,h));
 gl_FragColor=vec4(mix(dusk,dark,night),1.);
 #include <colorspace_fragment>
 }`,
  });
  scene.add(new T.Mesh(new T.SphereGeometry(145, 48, 24), skyMat));
  const stars = new T.BufferGeometry(),
    positions = [];
  for (let n = 0; n < 1300; n++) {
    const a = random() * tau,
      b = random() * 1.45;
    positions.push(
      Math.cos(a) * 90 * Math.cos(b),
      90 * Math.sin(b),
      Math.sin(a) * 90 * Math.cos(b),
    );
  }
  stars.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  const starMat = new T.PointsMaterial({
    size: 0.22,
    color: 0xffefdb,
    transparent: true,
    opacity: 0.44,
  });
  scene.add(new T.Points(stars, starMat));
  const lake = new Reflector(new T.PlaneGeometry(320, 320), {
    textureWidth: 768,
    textureHeight: 512,
  });
  lake.rotateX(-Math.PI / 2);
  const water = lake.material as T.ShaderMaterial;
  water.uniforms.clock = { value: 0 };
  water.fragmentShader =
    "uniform float clock;\n" +
    water.fragmentShader
      .replace(
        "vec4 base = texture2DProj( tDiffuse, vUv );",
        `
 vec2 uv=vUv.xy/vUv.w;
 float wave=sin(uv.y*441.+clock+sin(uv.x*39.))*0.004+sin(uv.y*817.-clock*1.3+uv.x*73.)*.003;
 vec4 base=texture2D(tDiffuse,uv+vec2(wave*.37,wave));
 `,
      )
      .replace("blendOverlay( base.rgb, color )", "base.rgb*.46+vec3(.009,.055,.092)+wave*1.35");
  scene.add(lake);
  const kit = createModelKit();
  const { group, geo, materials, part, batch, glowMap, glowMat } = kit;
  // Three continuous ridges around the lake.
  const ridges: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>[] = [];
  for (let layer = 0; layer < 3; layer++) {
    const vertices: number[] = [],
      indices: number[] = [];
    const radius = 79 - layer * 19;
    for (let i = 0; i <= 320; i++) {
      const a = (i * tau) / 320,
        phase = a + layer * 3;
      const y =
        9.4 -
        layer * 3.1 +
        Math.sin(phase * 7) * 1.4 +
        Math.cos(phase * 18) * 0.9 +
        Math.sin(phase * 37) * 0.46 +
        Math.cos(phase * 92) * 0.18;
      const x = radius * Math.cos(a),
        z = radius * Math.sin(a);
      vertices.push(x, -1, z, x, y, z);
      const j = 2 * i;
      if (i) indices.push(j - 2, j - 1, j, j, j - 1, j + 1);
    }
    const ridge = new T.BufferGeometry();
    ridge.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    ridge.setIndex(indices);
    const mountain = new T.Mesh(
      ridge,
      new T.MeshBasicMaterial({ color: [0xb28392, 0x776582, 0x414766][layer], side: T.DoubleSide }),
    );
    ridges.push(mountain);
    scene.add(mountain);
  }
  const grove = group(scene);
  const precipitation = weatherLayer(scene);
  const { house, windows, guests, stalls } = market(scene, kit, random);
  const { lamps, targets, path, arc } = boardwalk(scene, kit);
  const { boat } = ferry(scene, kit);
  const { desk, arrange, wreath } = keepsakes(scene, boat, kit);
  for (const [object, key] of [
    [boat, "boat"],
    [house, "house"],
    [desk, "desk"],
    ...stalls.map((s) => [s, "stall"]),
  ] as [T.Group, string][]) {
    object.userData.key = key;
    targets.push(object);
  }
  const on = lamps[0].children[0] as T.Mesh,
    litMat = on.material,
    unlit = new T.MeshStandardMaterial({ color: 0x526075 });
  let records: boolean[] = [],
    night = false,
    sailing = false,
    travel = 0,
    festival = false,
    elapsed = 0;
  const fixedTargetCount = targets.length;
  const hint = "每天签到点亮一盏灯 · 全月满勤开启湖畔聚会";
  function sync(message: string) {
    report({ night, sailing, message });
  }
  function lights(days: boolean[]) {
    records = days;
    targets.splice(fixedTargetCount);
    lamps.forEach((l, i) => {
      l.visible = i < days.length;
      if (!l.visible) return;
      const u = arc((i + 0.5) / days.length);
      l.position.copy(path(u));
      l.position.x -= 0.48 * Math.cos(u);
      l.position.z += 0.48 * Math.sin(u);
      l.rotation.y = u - Math.PI / 2;
      (l.children[0] as T.Mesh).material = days[i] ? litMat : unlit;
      l.children[2].visible = days[i];
      targets.push(l.children[3]);
    });
  }
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const banners = group(scene);
  for (let i = 0; i < 36; i++) {
    const x = -6.8 + i * 0.375,
      y = 4.1 - 0.78 * Math.abs(Math.sin(((i + 0.5) * Math.PI) / 18));
    part(
      banners,
      "pine",
      ["!#fc836d", "!#ffc862", "!#69dfdd"][i % 3],
      x,
      y,
      2.78,
      0.138,
      0.44,
      0.04,
    ).rotation.z = Math.PI;
  }
  batch(banners);
  banners.visible = false;
  const colors = [0xff9463, 0xffdc72, 0x6ef7e4, 0xff84bc, 0xc8a7ff];
  const beams = colors.slice(0, 3).map((c, i) => {
    const light = new T.PointLight(c, 0, 10);
    light.position.set(-5 + i * 5, 3.8, 4.5);
    scene.add(light);
    return light;
  });
  // Each particle follows a launch vector, air drag and gravity.
  const bursts = colors.map((color, j) => {
    const vel = Array.from({ length: 110 }, () => {
      const a = random() * tau,
        b = Math.acos(2 * random() - 1);
      return new T.Vector3(
        Math.sin(b) * Math.cos(a),
        Math.cos(b),
        Math.sin(b) * Math.sin(a),
      ).multiplyScalar(1.3 + random() * 2.8);
    });
    const geom = new T.BufferGeometry();
    geom.setAttribute("position", new T.BufferAttribute(new Float32Array(vel.length * 3), 3));
    const spark = new T.Points(
      geom,
      new T.PointsMaterial({
        color,
        size: 0.28,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    spark.visible = false;
    spark.frustumCulled = false;
    scene.add(spark);
    return { spark, vel, j };
  });

  const original = ridges.map((r) => r.material.color.clone());
  let season: Season | undefined,
    weather: Weather = "晴朗";
  function climate(next: Season, sky: Weather) {
    weather = sky;
    if (next === season) return;
    season = next;
    grove.traverse((o) => {
      if (o instanceof T.Mesh) o.geometry.dispose();
    });
    grove.clear();
    // Keep island geometry independent of the random weather and festival effects.
    let n = 12345;
    landscape(
      grove,
      kit,
      () => {
        n = (Math.imul(1664525, n) + 1013904223) >>> 0;
        return n / 4294967296;
      },
      season,
    );
    const [horizon, ...mountains] = {
      春季: [0xffc1be, 0xc991a4, 0x816c93, 0x425975],
      夏季: [0xffb47e, 0xb28392, 0x776582, 0x414766],
      秋季: [0xff9755, 0xc67658, 0x89535d, 0x493748],
      冬季: [0xd0eafa, 0xa6bfd7, 0x7794b6, 0x415d7f],
    }[season];
    skyMat.uniforms.horizon.value.set(horizon);
    original.forEach((color, i) => {
      color.set(mountains[i]);
    });
    sun.color.set(season === "冬季" ? 0xd2eaff : 0xffc38c);
  }
  const before = { night: false, sailing: false, windows: true };
  function party(on: boolean, anniversary = false) {
    wreath.visible = on && anniversary;
    if (on === festival) return;
    if (on) {
      Object.assign(before, { night, sailing, windows: windows.visible });
      reset();
      elapsed = 0;
      night = true;
      sailing = true;
      windows.visible = true;
    } else {
      night = before.night;
      sailing = before.sailing;
      windows.visible = before.windows;
    }
    festival = on;
    sync(hint);
  }
  function animateFestival(dt: number, t: number) {
    if (festival) elapsed += dt;
    const phase = festival ? (reduce.matches ? 1 : Math.min(1, elapsed / 2.6)) : +night;
    const darkness = phase * phase * (3 - 2 * phase);
    skyMat.uniforms.night.value = darkness;
    hemi.intensity = 1.55 - 0.91 * darkness;
    sun.intensity = 2.1 - 1.72 * darkness;
    starMat.opacity = 0.44 + 0.56 * darkness;
    ridges.forEach((r, i) => {
      r.material.color.copy(original[i]).multiplyScalar(1 - 0.84 * darkness);
    });
    const dancing = festival && phase === 1;
    banners.visible = dancing;
    guests.forEach((person, i) => {
      person.position.y =
        1 + (dancing && !reduce.matches ? 0.18 * Math.abs(Math.sin(4 * t + i)) : 0);
      person.rotation.z = dancing ? 0.17 * Math.sin(4 * t + i) : 0;
    });
    beams.forEach((beam, i) => {
      beam.intensity = dancing ? 15 + 6 * Math.sin(2 * t + i) : 0;
    });
    bursts.forEach(({ spark, vel, j }) => {
      const time = elapsed - 2.6 - j * 0.76;
      spark.visible = dancing && !reduce.matches && time > 0 && time % 4.4 < 2.35;
      if (!spark.visible) return;
      const age = time % 4.4,
        round = Math.floor(time / 4.4);
      const x = [-10, 9, -6, 6, 0][(j + round) % 5];
      spark.position.set(x, 9.05 + Math.sin(j + round) * 0.66, -5);
      const pos = spark.geometry.attributes.position;
      spark.material.opacity = Math.min(1, (2.35 - age) * 0.95);
      const flight = 1.05 * (1 - Math.exp(-age * 1.75));
      vel.forEach((v, i) => {
        pos.setXYZ(i, v.x * flight, v.y * flight - 0.64 * age * age, v.z * flight);
      });
      pos.needsUpdate = true;
    });
  }
  sync(hint);
  function action(key: string) {
    if (key === "reset") {
      reset();
      sync(hint);
    }
    if (key === "sky" && !festival) {
      night = !night;
      sync(night ? "夜深了，书市还亮着灯" : "落日时分，书市开张");
    }
    if (key === "boat") {
      sailing = !sailing;
      sync(sailing ? "渡船沿岛岸航行" : "渡船返回码头");
    }
    if (key === "house" || key === "desk") open(key);
    if (key === "windows") {
      windows.visible = !windows.visible;
      sync(windows.visible ? "书屋亮灯" : "书屋熄灯");
    }
    if (key.startsWith("signed")) sync(`签到成功 · 第 ${key.slice(6)} 盏灯已点亮`);
    if (key.startsWith("light")) {
      const i = Number(key.slice(5));
      open(key);
      sync(`${i + 1} 日 · ${records[i] ? "已签到" : "尚未点亮"}`);
    }
  }
  const ray = new T.Raycaster(),
    cursor = new T.Vector2();
  let startX = 0,
    startY = 0;
  function pick(e: PointerEvent) {
    const r = canvas.getBoundingClientRect();
    cursor.set((2 * (e.clientX - r.left)) / r.width - 1, 1 - (2 * (e.clientY - r.top)) / r.height);
    ray.setFromCamera(cursor, cam);
    let obj: T.Object3D | undefined = ray.intersectObjects(targets, true)[0]?.object;
    while (obj && !obj.userData.key) obj = obj.parent || undefined;
    return obj;
  }
  canvas.onpointerdown = (e) => {
    startX = e.clientX;
    startY = e.clientY;
  };
  canvas.onpointermove = (e) => {
    canvas.style.cursor = e.buttons ? "grabbing" : pick(e) ? "pointer" : "grab";
  };
  canvas.onpointerup = (e) => {
    if (Math.hypot(startX - e.clientX, startY - e.clientY) > 5) return;
    const target = pick(e);
    if (target?.userData.key === "stall") {
      target.rotation.y = target.rotation.y === 0.22 ? -0.45 : 0.22;
      sync("书摊调整朝向");
    } else if (target) action(target.userData.key);
  };
  let last = 0;
  renderer.setAnimationLoop((ms) => {
    if (ms - last < 32 || !host.clientWidth) return;
    const dt = Math.min((ms - last) / 1000, 0.1);
    last = ms;
    const t = reduce.matches ? 0 : ms / 1000;
    animateFestival(dt, t);
    if (season) {
      const cloud = precipitation(season, weather, t, dt, festival || reduce.matches);
      skyMat.uniforms.clouds.value = cloud;
      sun.intensity *= 1 - 0.42 * cloud;
      starMat.opacity *= 1 - cloud;
    }
    water.uniforms.clock.value = t;
    travel = Math.max(0, travel + dt * (sailing ? 0.135 : -0.24)) % tau;
    const a = 2.56 - travel;
    boat.position.set(11.6 * Math.cos(a), 0.06 * Math.sin(1.7 * t), 11.4 * Math.sin(a));
    boat.rotation.set(
      0.022 * Math.sin(t),
      Math.atan2(11.4 * Math.cos(a), 11.6 * Math.sin(a)),
      0.014 * Math.cos(t),
    );
    orbit.update();
    renderer.render(scene, cam);
  });
  return {
    arrange,
    climate,
    action,
    lights,
    party,
    dispose() {
      resize.disconnect();
      orbit.dispose();
      renderer.setAnimationLoop(null);
      scene.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.LineSegments) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
      Object.values(geo).forEach((g) => {
        g.dispose();
      });
      materials.forEach((m) => {
        m.dispose();
      });
      glowMap.dispose();
      glowMat.dispose();
      unlit.dispose();
      lake.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

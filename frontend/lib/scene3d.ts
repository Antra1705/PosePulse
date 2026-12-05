/**
 * The landing page's 3D coach: a rigged character that changes exercise as the
 * page scrolls, with a live tracking skeleton and joint-angle readouts.
 *
 * Loaded on demand (see components/landing/Scene3D.tsx) so three.js stays out
 * of the main bundle. `mountScene` returns a cleanup function.
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// Stand-in character (Mixamo rig) from the three.js examples. Any Mixamo-rigged
// person works as a .glb, in T-pose or A-pose: the pose code drives the
// standard Mixamo bone names.
const MODEL_URL =
  process.env.NEXT_PUBLIC_COACH_MODEL_URL ??
  "https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/models/gltf/Michelle.glb";
const HEIGHT = 1.7;

type Vec3 = [number, number, number];
type Group = "torso" | "back" | "arms" | "legs";
type Tone = "good" | "bad" | "base";

const JOINTS = [
  "root", "spine", "chest", "neck",
  "lShoulder", "lElbow", "rShoulder", "rElbow",
  "lHip", "lKnee", "lAnkle", "rHip", "rKnee", "rAnkle",
] as const;
type Joint = (typeof JOINTS)[number];

interface Pose extends Partial<Record<Joint, Vec3>> {
  anchor?: "body";
  hands?: boolean;
  level?: boolean;
  weights?: boolean;
}

type Measure = [string, string, string] | "lean";
type Judge = (angle: number) => [Tone, string, Partial<Record<Group, Tone>>];

interface SceneState {
  pose: Pose;
  yaw: number;
  cam: Vec3;
  xray: number;
  overlay: number;
  measure?: Measure;
  judge?: Judge;
  angleLabel?: string;
  coachFixed?: boolean;
}

// pose joints → Mixamo bones
const RIG: Record<Joint, string> = {
  root: "Hips", spine: "Spine", chest: "Spine2", neck: "Neck",
  lShoulder: "LeftArm", lElbow: "LeftForeArm", rShoulder: "RightArm", rElbow: "RightForeArm",
  lHip: "LeftUpLeg", lKnee: "LeftLeg", lAnkle: "LeftFoot", rHip: "RightUpLeg", rKnee: "RightLeg", rAnkle: "RightFoot",
};
const LM_BONES: Record<string, string> = {
  lShoulder: "LeftArm", rShoulder: "RightArm", lElbow: "LeftForeArm", rElbow: "RightForeArm", lWrist: "LeftHand", rWrist: "RightHand",
  lHand: "LeftHandMiddle1", rHand: "RightHandMiddle1", lHip: "LeftUpLeg", rHip: "RightUpLeg", lKnee: "LeftLeg", rKnee: "RightLeg",
  lAnkle: "LeftFoot", rAnkle: "RightFoot", lToe: "LeftToe_End", rToe: "RightToe_End",
};

// ── poses (degrees about the body's axes; X = bend forward/back, Z = out to the side) ──
const STAND: Pose = { lShoulder: [0, 0, 6], rShoulder: [0, 0, -6], lElbow: [-12, 0, 0], rElbow: [-12, 0, 0] };
const SQUAT: Pose = {
  spine: [26, 0, 0], chest: [8, 0, 0], neck: [-20, 0, 0], lShoulder: [-112, 0, 4], rShoulder: [-112, 0, -4], lElbow: [-6, 0, 0], rElbow: [-6, 0, 0],
  lHip: [-100, 0, 8], rHip: [-100, 0, -8], lKnee: [115, 0, 0], rKnee: [115, 0, 0], lAnkle: [-15, 0, 0], rAnkle: [-15, 0, 0],
};
const SQUAT_LEAN: Pose = { ...SQUAT, spine: [50, 0, 0], chest: [10, 0, 0], neck: [-40, 0, 0], lShoulder: [-136, 0, 4], rShoulder: [-136, 0, -4] };
const PUSH_UP: Pose = { anchor: "body", hands: true, level: true, root: [80, 0, 0], neck: [-16, 0, 0], lShoulder: [-84, 0, 10], rShoulder: [-84, 0, -10] };
const PUSH_DOWN: Pose = {
  anchor: "body", hands: true, level: true, root: [86, 0, 0], neck: [-22, 0, 0],
  lShoulder: [-16, 0, 24], rShoulder: [-16, 0, -24], lElbow: [-80, 0, 0], rElbow: [-80, 0, 0],
};
const CURL_DOWN: Pose = { weights: true, lShoulder: [0, 0, 6], rShoulder: [0, 0, -6], lElbow: [-8, 0, 0], rElbow: [-8, 0, 0] };
const CURL_UP: Pose = { weights: true, lShoulder: [-10, 0, 6], rShoulder: [-10, 0, -6], lElbow: [-138, 0, 0], rElbow: [-138, 0, 0] };
const PRESS_DOWN: Pose = { weights: true, lShoulder: [-12, 0, 92], rShoulder: [-12, 0, -92], lElbow: [0, 0, 86], rElbow: [0, 0, -86] };
const PRESS_UP: Pose = { weights: true, lShoulder: [-6, 0, 170], rShoulder: [-6, 0, -170], lElbow: [0, 0, 6], rElbow: [0, 0, -6] };
const LUNGE_UP: Pose = {
  lHip: [-28, 0, 4], lKnee: [10, 0, 0], lAnkle: [18, 0, 0], rHip: [18, 0, -4], rKnee: [14, 0, 0], rAnkle: [22, 0, 0], lShoulder: [0, 0, 8], rShoulder: [0, 0, -8],
};
const LUNGE_DOWN: Pose = {
  lHip: [-88, 0, 4], lKnee: [92, 0, 0], lAnkle: [-4, 0, 0], rHip: [22, 0, -4], rKnee: [64, 0, 0], rAnkle: [-26, 0, 0], lShoulder: [0, 0, 8], rShoulder: [0, 0, -8],
};
const VICTORY: Pose = { spine: [-5, 0, 0], neck: [-8, 0, 0], lShoulder: [-8, 0, 150], rShoulder: [-8, 0, -150], lElbow: [-35, 0, 0], rElbow: [-35, 0, 0] };

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
};
const D = THREE.MathUtils.degToRad;

function blend(a: Pose, b: Pose, t: number): Pose {
  const pick = <K extends keyof Pose>(k: K) => (t < 0.5 ? a[k] : b[k]);
  const o: Pose = { weights: pick("weights"), hands: pick("hands"), level: pick("level"), anchor: pick("anchor") };
  for (const n of JOINTS) {
    const x = a[n] ?? [0, 0, 0];
    const y = b[n] ?? [0, 0, 0];
    o[n] = [lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t)];
  }
  return o;
}

const CONN: [string, string, Group][] = [
  ["lShoulder", "rShoulder", "torso"], ["lHip", "rHip", "torso"],
  ["lShoulder", "lHip", "back"], ["rShoulder", "rHip", "back"],
  ["lShoulder", "lElbow", "arms"], ["lElbow", "lWrist", "arms"], ["rShoulder", "rElbow", "arms"], ["rElbow", "rWrist", "arms"],
  ["lHip", "lKnee", "legs"], ["lKnee", "lAnkle", "legs"], ["lAnkle", "lToe", "legs"],
  ["rHip", "rKnee", "legs"], ["rKnee", "rAnkle", "legs"], ["rAnkle", "rToe", "legs"],
];
const GROUPS: Group[] = ["torso", "back", "arms", "legs"];
const DOTS = ["head", "lShoulder", "rShoulder", "lElbow", "rElbow", "lWrist", "rWrist", "lHip", "rHip", "lKnee", "rKnee", "lAnkle", "rAnkle", "lToe", "rToe"];

export function mountScene(canvas: HTMLCanvasElement, root: HTMLElement): () => void {
  const params = new URLSearchParams(location.search);
  const DEBUG_SCENE = params.get("scene"); // screenshots: ?scene=squat&t=0.25
  const DEBUG_T = Number(params.get("t") ?? 0.5);
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const css = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

  const sections = [...root.querySelectorAll<HTMLElement>("[data-scene]")];
  const rail = document.querySelector<HTMLElement>("[data-rail]");
  const railLinks = [...(rail?.querySelectorAll<HTMLElement>("a") ?? [])];
  const tag = root.querySelector<HTMLElement>("[data-tag]");
  const loading = root.querySelector<HTMLElement>("[data-loading]");
  if (DEBUG_SCENE) {
    document.documentElement.classList.add("scene-debug");
    for (const el of sections) {
      if (el.dataset.scene !== DEBUG_SCENE) el.style.display = "none";
      else el.style.minHeight = "100vh";
    }
  }

  // ── renderer / scene ────────────────────────────────────────────────────
  const small = innerWidth <= 900;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.5;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);

  scene.add(new THREE.HemisphereLight(0xfff3df, 0x1b2740, 0.7));
  const key = new THREE.DirectionalLight(0xfff1dc, 2.6);
  key.position.set(2.2, 5.5, 3.4);
  key.castShadow = true;
  key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 3, bottom: -1.5, near: 0.5, far: 15 });
  key.shadow.bias = -0.0004;
  key.shadow.radius = 5;
  scene.add(key);
  const rimWarm = new THREE.PointLight(css("--marigold") || "#E59D2C", 34, 14, 2);
  rimWarm.position.set(-2.6, 2.6, -2.2);
  scene.add(rimWarm);
  const rimCool = new THREE.PointLight(0x7f9bd0, 22, 14, 2);
  rimCool.position.set(2.8, 1.4, -2.0);
  scene.add(rimCool);

  const floor = new THREE.Mesh(new THREE.CircleGeometry(8, 64), new THREE.ShadowMaterial({ opacity: 0.45 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const radial = document.createElement("canvas");
  radial.width = radial.height = 256;
  const rg = radial.getContext("2d");
  if (rg) {
    const gr = rg.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.3, "rgba(255,255,255,.3)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    rg.fillStyle = gr;
    rg.fillRect(0, 0, 256, 256);
  }
  const radialTex = new THREE.CanvasTexture(radial);
  const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 3.4),
    new THREE.MeshBasicMaterial({ map: radialTex, color: css("--citrine") || "#8A3B08", opacity: 0.9, ...additive }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.002;
  scene.add(glow);
  const rings = ([[0.95, 0.962, 0.85], [1.4, 1.405, 0.3], [1.95, 1.954, 0.14]] as const).map(([a, b, o]) => {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(a, b, 160),
      new THREE.MeshBasicMaterial({ color: css("--marigold") || "#E59D2C", opacity: o, side: THREE.DoubleSide, ...additive }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.004;
    scene.add(m);
    return m;
  });

  // ── character rig ───────────────────────────────────────────────────────
  const turntable = new THREE.Group();
  scene.add(turntable);
  const mover = new THREE.Group();
  turntable.add(mover);

  // Poses are written for arms hanging down. Rigs rest in a T- or A-pose, so
  // each arm bone gets a fix that turns its rest direction straight down
  // (measured once the model has loaded).
  const ARM_FIX: Record<string, THREE.Quaternion> = {};
  const ARM_CHAINS = [
    ["LeftArm", "LeftForeArm"], ["LeftForeArm", "LeftHand"],
    ["RightArm", "RightForeArm"], ["RightForeArm", "RightHand"],
  ] as const;

  interface RigInfo {
    bone: THREE.Object3D;
    left: THREE.Quaternion;
    right: THREE.Quaternion;
  }
  let rig: { info: Record<Joint, RigInfo>; ankleH: number; toeH: number } | null = null;
  const LM: Record<string, THREE.Object3D> = {};
  const mats: THREE.Material[] = [];
  const fingers: { bone: THREE.Object3D; rest: THREE.Quaternion }[] = [];
  const dumbbells: THREE.Group[] = [];

  const plateMat = new THREE.MeshStandardMaterial({ color: 0x1b2333, metalness: 0.6, roughness: 0.35 });
  const barMat = new THREE.MeshStandardMaterial({ color: 0x9aa3b2, metalness: 0.9, roughness: 0.25 });
  const handleGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.2, 16);
  const plateGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.05, 28);
  function makeDumbbell() {
    const g = new THREE.Group();
    const handle = new THREE.Mesh(handleGeo, barMat);
    handle.rotation.z = Math.PI / 2;
    g.add(handle);
    for (const x of [-0.1, 0.1]) {
      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.rotation.z = Math.PI / 2;
      plate.position.x = x;
      plate.castShadow = true;
      g.add(plate);
    }
    g.scale.setScalar(0);
    return g;
  }

  let disposed = false;
  let model: THREE.Object3D | null = null;

  async function loadCharacter() {
    model = (await new GLTFLoader().loadAsync(MODEL_URL)).scene;
    if (disposed) return;
    const bones: Record<string, THREE.Object3D> = {};
    model.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones[o.name.replace(/^mixamorig:?/, "")] = o;
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.frustumCulled = false;
        for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          m.transparent = true;
          if ("envMapIntensity" in m) (m as THREE.MeshStandardMaterial).envMapIntensity = 0.8;
          mats.push(m);
        }
      }
    });
    const needed = [...Object.values(RIG), ...Object.values(LM_BONES), "Head", "HeadTop_End", "LeftHand", "RightHand"];
    const missing = needed.filter((n) => !bones[n]);
    if (missing.length) throw new Error(`Character is not a Mixamo rig (missing ${missing.join(", ")})`);
    mover.add(model);

    // scale to a real height, feet on the floor, centred
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model, true);
    model.scale.multiplyScalar(HEIGHT / (box.max.y - box.min.y));
    model.updateMatrixWorld(true);
    box.setFromObject(model, true);
    model.position.sub(new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2));
    turntable.updateMatrixWorld(true);

    // rest orientations in character space; each driven bone gets
    //   local = (C_parent · R_parent)⁻¹ · Δ · C · R
    // so Δ is always "rotate about the body's own axes", whatever the rig's bone axes are.
    const inv = mover.getWorldQuaternion(new THREE.Quaternion()).invert();
    const restQ = (o: THREE.Object3D) => o.getWorldQuaternion(new THREE.Quaternion()).premultiply(inv);
    const nameOf = (o: THREE.Object3D | null) => Object.keys(bones).find((k) => bones[k] === o) ?? "";
    const pa = new THREE.Vector3();
    const pb = new THREE.Vector3();
    const down = new THREE.Vector3(0, -1, 0);
    const toMover = mover.matrixWorld.clone().invert();
    for (const [bone, child] of ARM_CHAINS) {
      bones[bone].getWorldPosition(pa).applyMatrix4(toMover);
      bones[child].getWorldPosition(pb).applyMatrix4(toMover);
      ARM_FIX[bone] = new THREE.Quaternion().setFromUnitVectors(pb.sub(pa).normalize(), down);
    }
    const info = {} as Record<Joint, RigInfo>;
    for (const joint of JOINTS) {
      const b = bones[RIG[joint]];
      const parent = b.parent ?? mover;
      const C = ARM_FIX[RIG[joint]] ?? new THREE.Quaternion();
      const Cp = ARM_FIX[nameOf(parent)] ?? new THREE.Quaternion();
      info[joint] = {
        bone: b,
        left: Cp.clone().multiply(restQ(parent)).invert(),
        right: C.clone().multiply(restQ(b)),
      };
    }

    // hands: finger bones for a closed grip, and a dumbbell held in each palm
    for (const side of ["Left", "Right"]) {
      for (const f of ["Index", "Middle", "Ring", "Pinky"]) {
        for (const i of [1, 2, 3]) {
          const fb = bones[`${side}Hand${f}${i}`];
          if (fb) fingers.push({ bone: fb, rest: fb.quaternion.clone() });
        }
      }
      const hand = bones[side + "Hand"];
      const s = hand.getWorldScale(new THREE.Vector3()).x; // bone units → metres
      const bell = makeDumbbell();
      bell.position.set(0, 0.085 / s, 0.03 / s); // in the palm, just past the knuckles
      hand.add(bell);
      dumbbells.push(bell);
    }

    // landmarks for the tracking overlay
    for (const [k, n] of Object.entries(LM_BONES)) LM[k] = bones[n];
    const head = new THREE.Object3D();
    head.position.copy(bones.HeadTop_End.position).multiplyScalar(0.45);
    bones.Head.add(head);
    LM.head = head;

    // contact heights at rest: how far ankle / toe tip sit above the floor
    const p = new THREE.Vector3();
    const restH = (o: THREE.Object3D) => turntable.worldToLocal(o.getWorldPosition(p)).y;
    rig = {
      info,
      ankleH: (restH(LM.lAnkle) + restH(LM.rAnkle)) / 2,
      toeH: (restH(LM.lToe) + restH(LM.rToe)) / 2,
    };
    if (loading) loading.dataset.state = "ready";
  }
  loadCharacter().catch((err) => {
    // The page reads fine without the character: just drop the loading label.
    if (loading) loading.dataset.state = "error";
    console.error(err);
  });

  // ── tracking overlay ────────────────────────────────────────────────────
  const overlay = new THREE.Group();
  scene.add(overlay);
  const groupMat = {} as Record<Group, THREE.MeshBasicMaterial>;
  const haloMat = {} as Record<Group, THREE.MeshBasicMaterial>;
  for (const g of GROUPS) {
    groupMat[g] = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false });
    haloMat[g] = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
  }
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 10);
  const ballGeo = new THREE.SphereGeometry(1, 20, 14);
  const segments = CONN.map(([a, b, g]) => {
    const core = new THREE.Mesh(cyl, groupMat[g]);
    core.renderOrder = 11;
    const halo = new THREE.Mesh(cyl, haloMat[g]);
    halo.renderOrder = 10;
    overlay.add(core, halo);
    return { a, b, core, halo };
  });
  const dotMat = new THREE.MeshBasicMaterial({ color: css("--pearl") || "#EBDDC5", transparent: true, depthTest: false });
  const dots = DOTS.map((n) => {
    const m = new THREE.Mesh(ballGeo, dotMat);
    m.renderOrder = 12;
    overlay.add(m);
    return { n, m };
  });
  const col = {
    base: new THREE.Color(css("--buff") || "#F3D58D"),
    good: new THREE.Color(css("--good") || "#8FD694"),
    bad: new THREE.Color(css("--bad") || "#F06A4A"),
  };

  const reps = (t: number, n: number) => (reduceMotion ? 1 : (1 - Math.cos(clamp01(t) * n * 2 * Math.PI)) / 2);

  // ── scenes: scroll progress → pose, camera, overlay, live readout ──────
  const SIDE = -Math.PI / 2 + 0.32;
  const SCENES: Record<string, (t: number, time: number) => SceneState> = {
    hero: (_t, time) => {
      const b = reduceMotion ? 0 : Math.sin(time * 1.7);
      return {
        pose: blend(STAND, { ...STAND, spine: [1.5, 0, 0], neck: [-2, 0, 0] }, (b + 1) / 2),
        yaw: reduceMotion ? -0.4 : -0.4 + Math.sin(time * 0.3) * 0.45,
        cam: [5.2, 1.1, 0.92], xray: 0, overlay: 0,
      };
    },
    track: (t) => ({ pose: STAND, yaw: lerp(-0.2, -1.2, smooth(t)), cam: [4.6, 1.05, 0.92], xray: smooth(t * 2.5), overlay: smooth(t * 2.5 - 0.3) }),
    squat: (t) => ({
      pose: blend(STAND, SQUAT, reps(t, 2)), yaw: SIDE, cam: [4.9, 0.95, 0.76], xray: 0.45, overlay: 1,
      measure: ["lHip", "lKnee", "lAnkle"],
      judge: (a) => (a <= 100 ? ["good", "Good depth", { legs: "good" }] : a < 150 ? ["base", "Going down", {}] : ["base", "Standing", {}]),
    }),
    pushup: (t) => ({
      pose: blend(PUSH_UP, PUSH_DOWN, reps(t, 2)), yaw: SIDE, cam: [5.6, 0.85, 0.42], xray: 0.45, overlay: 1,
      measure: ["lShoulder", "lElbow", "lWrist"],
      judge: () => ["good", "Straight", { back: "good", legs: "good" }],
    }),
    curl: (t) => ({
      pose: blend(CURL_DOWN, CURL_UP, reps(t, 2)), yaw: -1.0, cam: [4.4, 1.2, 1.0], xray: 0.45, overlay: 1,
      measure: ["lShoulder", "lElbow", "lWrist"],
      judge: (a) => (a <= 50 ? ["good", "Top squeeze", { arms: "good" }] : a >= 160 ? ["base", "Full stretch", {}] : ["base", "Curling", {}]),
    }),
    press: (t) => ({
      pose: blend(PRESS_DOWN, PRESS_UP, reps(t, 2)), yaw: -0.35, cam: [5.0, 1.3, 1.1], xray: 0.45, overlay: 1,
      measure: ["lShoulder", "lElbow", "lWrist"],
      judge: (a) => (a >= 160 ? ["good", "Locked out", { arms: "good" }] : a <= 95 ? ["base", "Rack", {}] : ["base", "Pressing", {}]),
    }),
    lunge: (t) => ({
      pose: blend(LUNGE_UP, LUNGE_DOWN, reps(t, 2)), yaw: SIDE, cam: [5.0, 0.95, 0.76], xray: 0.45, overlay: 1,
      measure: ["lHip", "lKnee", "lAnkle"],
      judge: (a) => (a <= 100 ? ["good", "Good depth", { legs: "good", back: "good" }] : a < 150 ? ["base", "Lowering", {}] : ["base", "Standing", {}]),
    }),
    coach: (t) => {
      const fixed = t > 0.55;
      const pose = fixed ? blend(SQUAT_LEAN, SQUAT, smooth((t - 0.55) / 0.15)) : blend(STAND, SQUAT_LEAN, smooth(t / 0.35));
      return {
        pose, yaw: SIDE, cam: [4.7, 0.95, 0.78], xray: 0.45, overlay: 1, coachFixed: fixed, measure: "lean", angleLabel: "Lean",
        judge: () => (fixed ? ["good", "", { back: "good", legs: "good" }] : ["bad", "", { back: "bad", legs: "good" }]),
      };
    },
    final: (t) => ({ pose: blend(STAND, VICTORY, smooth(t * 2)), yaw: lerp(SIDE, 0, smooth(t * 1.6)), cam: [5.4, 1.15, 0.95], xray: 0, overlay: 0 }),
  };

  // ── scroll → scene ──────────────────────────────────────────────────────
  function activeScene(): { el: HTMLElement; t: number; offstage: boolean } {
    if (DEBUG_SCENE) {
      const el = sections.find((s) => s.dataset.scene === DEBUG_SCENE) ?? sections[0];
      return { el, t: DEBUG_T, offstage: false };
    }
    const probe = innerHeight * 0.5;
    for (const el of sections) {
      const r = el.getBoundingClientRect();
      if (r.top <= probe && r.bottom > probe) return { el, t: clamp01((probe - r.top) / r.height), offstage: false };
    }
    const last = sections[sections.length - 1];
    // past the last scene: the page content below covers the stage
    if (last.getBoundingClientRect().bottom <= probe) return { el: last, t: 1, offstage: last.getBoundingClientRect().bottom < 0 };
    return { el: sections[0], t: 0, offstage: false };
  }

  // ── posing ──────────────────────────────────────────────────────────────
  const state = {
    lift: 0, // phones: how far the figure is pushed up and back (hero text is tall)
    grip: 0, yaw: -0.4, cam: [5.2, 1.1, 0.92] as Vec3, xray: 0, overlay: 0,
    groupCol: Object.fromEntries(GROUPS.map((g) => [g, new THREE.Color()])) as Record<Group, THREE.Color>,
  };
  const qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const v3 = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const X = new THREE.Vector3(1, 0, 0);
  const local = (obj: THREE.Object3D, out: THREE.Vector3) => turntable.worldToLocal(obj.getWorldPosition(out));
  const mid = (a: string, b: string, out: THREE.Vector3) => local(LM[a], out).add(local(LM[b], v3)).multiplyScalar(0.5);

  function poseRig(pose: Pose, k: number) {
    if (!rig) return;
    for (const j of JOINTS) {
      const a = pose[j] ?? [0, 0, 0];
      const { bone, left, right } = rig.info[j];
      e.set(D(a[0]), D(a[1]), D(a[2]));
      qa.copy(left).multiply(qb.setFromEuler(e)).multiply(right);
      bone.quaternion.slerp(qa, k);
    }
    state.grip = lerp(state.grip, pose.weights ? 1 : 0, k);
    for (const { bone, rest } of fingers) bone.quaternion.copy(rest).multiply(qb.setFromAxisAngle(X, D(70) * state.grip));
    for (const b of dumbbells) b.scale.setScalar((1 / (b.parent?.getWorldScale(v1).x ?? 1)) * state.grip);
    mover.position.set(0, 0, 0);

    // push-ups: tilt the whole body until hands and toes are level
    if (pose.level) {
      const { bone, left } = rig.info.root;
      for (let i = 0; i < 3; i++) {
        turntable.updateMatrixWorld(true);
        const hand = mid("lHand", "rHand", v1);
        const toe = mid("lToe", "rToe", v2);
        const tilt = Math.atan2(hand.y - toe.y, Math.abs(hand.z - toe.z) || 1);
        qa.copy(left).multiply(qb.setFromAxisAngle(X, tilt)).multiply(left.clone().invert());
        bone.quaternion.premultiply(qa);
      }
    }
    // ground the lowest contact and keep the feet (or body centre) on the spot
    turntable.updateMatrixWorld(true);
    let low = Infinity;
    for (const s of ["l", "r"]) {
      low = Math.min(low, local(LM[s + "Ankle"], v1).y - rig.ankleH, local(LM[s + "Toe"], v1).y - rig.toeH);
      if (pose.hands) low = Math.min(low, local(LM[s + "Hand"], v1).y - 0.03);
    }
    const anchor = mid("lAnkle", "rAnkle", v2);
    if (pose.anchor === "body") anchor.add(mid("lHand", "rHand", v1)).multiplyScalar(0.5);
    mover.position.set(-anchor.x, -low, -anchor.z);
    turntable.updateMatrixWorld(true);
  }

  function angleAt(a: string, b: string, c: string) {
    LM[a].getWorldPosition(v1);
    LM[b].getWorldPosition(v2);
    LM[c].getWorldPosition(v3);
    return THREE.MathUtils.radToDeg(v1.sub(v2).angleTo(v3.sub(v2)));
  }
  function torsoLean() {
    LM.lShoulder.getWorldPosition(v1).add(LM.rShoulder.getWorldPosition(v3)).multiplyScalar(0.5);
    LM.lHip.getWorldPosition(v2).add(LM.rHip.getWorldPosition(v3)).multiplyScalar(0.5);
    return THREE.MathUtils.radToDeg(v1.sub(v2).angleTo(up));
  }
  const measure = (m: Measure) => (m === "lean" ? torsoLean() : angleAt(...m));
  const anchorOf = (m: Measure) => (m === "lean" ? LM.lShoulder : LM[m[1]]);

  function placeOverlay(alpha: number) {
    overlay.visible = alpha > 0.01;
    if (!overlay.visible) return;
    for (const { a, b, core, halo } of segments) {
      LM[a].getWorldPosition(v1);
      LM[b].getWorldPosition(v2);
      const len = v1.distanceTo(v2);
      const m = v3.addVectors(v1, v2).multiplyScalar(0.5);
      core.position.copy(m);
      halo.position.copy(m);
      qa.setFromUnitVectors(up, v2.sub(v1).normalize());
      core.quaternion.copy(qa);
      halo.quaternion.copy(qa);
      core.scale.set(0.011, len, 0.011);
      halo.scale.set(0.03, len, 0.03);
    }
    for (const { n, m } of dots) {
      LM[n].getWorldPosition(m.position);
      m.scale.setScalar(n === "head" ? 0.028 : 0.02);
    }
    for (const g of GROUPS) {
      groupMat[g].color.copy(state.groupCol[g]);
      groupMat[g].opacity = alpha;
      haloMat[g].color.copy(state.groupCol[g]);
      haloMat[g].opacity = alpha * 0.25;
    }
    dotMat.opacity = alpha;
  }

  // ── DOM readouts ────────────────────────────────────────────────────────
  let lastEl: HTMLElement | null = null;
  // only touch the DOM when a readout actually changes
  const setText = (node: Element | null, text: string) => {
    if (node && node.textContent !== text) node.textContent = text;
  };
  let lastBubble: boolean | null = null;
  function updateDom(sc: SceneState, el: HTMLElement, angle: number | null) {
    if (tag) {
      if (sc.measure && sc.judge && angle != null) {
        const [tone, label] = sc.judge(angle);
        const a = el.querySelector("[data-angle]");
        setText(a, Math.round(angle) + "°");
        const st = el.querySelector<HTMLElement>("[data-status]");
        if (st && label) {
          setText(st, label);
          if (st.dataset.tone !== tone) st.dataset.tone = tone;
        }
        anchorOf(sc.measure).getWorldPosition(v1).project(camera);
        const x = (v1.x * 0.5 + 0.5) * innerWidth;
        const y = (-v1.y * 0.5 + 0.5) * innerHeight;
        tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -160%)`;
        setText(tag, (sc.angleLabel ? sc.angleLabel + " " : "") + Math.round(angle) + "°");
        if (tag.dataset.tone !== tone) tag.dataset.tone = tone;
        tag.style.opacity = state.overlay > 0.5 ? "1" : "0";
      } else tag.style.opacity = "0";
    }
    if (sc.coachFixed !== undefined && sc.coachFixed !== lastBubble) {
      lastBubble = sc.coachFixed;
      const bubble = el.querySelector<HTMLElement>("[data-bubble]");
      if (bubble) bubble.dataset.tone = sc.coachFixed ? "good" : "bad";
      const text = el.querySelector("[data-bubble-text]");
      if (text) text.textContent = sc.coachFixed ? "That's it. Strong back, keep driving." : "Chest up, you're leaning forward.";
    }
    if (el !== lastEl) {
      railLinks.forEach((a, i) => a.classList.toggle("on", sections[i] === el));
      lastEl = el;
    }
  }

  // ── resize / loop ───────────────────────────────────────────────────────
  function frameCamera() {
    const w = innerWidth;
    const h = innerHeight;
    camera.aspect = w / h;
    // desktop: figure sits right of the text; phone: figure sits in the top half, above the card
    if (w > 900) camera.setViewOffset(w, h, -w * 0.2, 0, w, h);
    else camera.setViewOffset(w, h, 0, h * (0.24 + 0.03 * state.lift), w, h);
    camera.updateProjectionMatrix();
  }
  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    frameCamera();
  }
  addEventListener("resize", resize);
  resize();

  const clock = new THREE.Clock();
  let snapNext = true;
  let raf = 0;
  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    const time = clock.elapsedTime;
    const { el, t, offstage } = activeScene();
    rail?.classList.toggle("rail--off", offstage);
    if (offstage) {
      snapNext = true;
      return;
    }
    const sc = SCENES[el.dataset.scene ?? "hero"](t, time);
    const k = snapNext || DEBUG_SCENE || reduceMotion ? 1 : 1 - Math.exp(-dt * 7);

    state.yaw = lerp(state.yaw, sc.yaw, k);
    state.cam = state.cam.map((v, i) => lerp(v, sc.cam[i], k)) as Vec3;
    state.xray = lerp(state.xray, sc.xray, k);
    state.overlay = lerp(state.overlay, sc.overlay, k);
    turntable.rotation.y = state.yaw;
    const [dist, camY, lookY] = state.cam;
    // phones: the figure sits in the top half; the hero's taller text needs it higher still
    const phone = innerWidth <= 900;
    const lift = phone && el.dataset.scene === "hero" ? (innerHeight < 760 ? 1.6 : 1) : 0;
    if (phone && Math.abs(state.lift - lift) > 0.001) {
      state.lift = lerp(state.lift, lift, k);
      frameCamera();
    }
    camera.position.set(0, camY + 0.35, dist * (phone ? 1.45 + 0.45 * state.lift : 1));
    camera.lookAt(0, lookY, 0);

    if (rig) {
      poseRig(sc.pose, k);
      snapNext = false;
      const op = 1 - 0.7 * state.xray;
      for (const m of mats) {
        m.opacity = op;
        m.depthWrite = op > 0.97;
      }
      const angle = sc.measure ? measure(sc.measure) : null;
      const groups = sc.judge && angle != null ? sc.judge(angle)[2] : {};
      for (const g of GROUPS) {
        const target = groups[g] === "good" ? col.good : groups[g] === "bad" ? col.bad : col.base;
        state.groupCol[g].lerp(target, Math.max(k, 0.2));
      }
      placeOverlay(state.overlay);
      updateDom(sc, el, angle);
    }

    rings[0].scale.setScalar(1 + (reduceMotion ? 0 : Math.sin(time * 2) * 0.012));
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  return () => {
    disposed = true;
    cancelAnimationFrame(raf);
    removeEventListener("resize", resize);
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      const m = mesh.material;
      (Array.isArray(m) ? m : [m]).forEach((x) => x.dispose());
    });
    radialTex.dispose();
    envTex.dispose();
    pmrem.dispose();
    renderer.dispose();
  };
}

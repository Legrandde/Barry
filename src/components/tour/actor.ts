// Animation du personnage : une pose est un jeu de cibles (bassin, buste, mains, pieds) résolu par
// cinématique inverse. La démarche avance avec la distance parcourue : les pieds ne glissent pas.
import * as THREE from "three";
import { ANKLE, FOREARM, HIPS_Y, SHIN, SHOULDER, THIGH, UPPER_ARM, buildAvatar, type Avatar, type AvatarLook, type BoneName } from "./avatar";

type Track = <T extends { dispose: () => void }>(o: T) => T;
type V3 = [number, number, number];

/** Repère du personnage : x = sa gauche, y = haut, z = devant ; angles en radians */
export interface BodyPose {
  hips: V3; // décalage du bassin par rapport à la position debout
  hipsRot: V3;
  spine: V3;
  head: V3;
  handL: V3;
  handR: V3;
  /** Direction du coude */
  elbowL: V3;
  elbowR: V3;
  /** Rotation propre de la main (dans l'axe de l'avant-bras) */
  wristL: V3;
  wristR: V3;
  /** Chevilles ; angle = [tangage, lacet, roulis] */
  footL: V3;
  footR: V3;
  footRotL: V3;
  footRotR: V3;
  /** Doigts repliés [autres, index] */
  curlL: [number, number];
  curlR: [number, number];
  /** Corps entier : [tangage, roulis autour des pieds, hauteur] */
  root: V3;
}
export type PosePatch = Partial<BodyPose>;

const KEYS = ["hips", "hipsRot", "spine", "head", "handL", "handR", "elbowL", "elbowR", "wristL", "wristR", "footL", "footR", "footRotL", "footRotR", "curlL", "curlR", "root"] as const;

export const stand = (): BodyPose => ({
  hips: [0, 0.002, 0],
  hipsRot: [0, 0, 0],
  spine: [0, 0, 0],
  head: [0, 0, 0],
  handL: [0.265, 0.865, 0.05],
  handR: [-0.265, 0.865, 0.05],
  elbowL: [0.45, 0, -1],
  elbowR: [-0.45, 0, -1],
  wristL: [0, 0.25, 0],
  wristR: [0, -0.25, 0],
  footL: [0.115, ANKLE, 0.02],
  footR: [-0.115, ANKLE, -0.01],
  footRotL: [0, 0.2, 0],
  footRotR: [0, -0.2, 0],
  curlL: [0.45, 0.35],
  curlR: [0.45, 0.35],
  root: [0, 0, 0],
});

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function mixPose(a: BodyPose, b: PosePatch, k: number): BodyPose {
  if (k <= 0) return a;
  for (const key of KEYS) {
    const to = b[key];
    if (!to) continue;
    const from = a[key] as number[];
    for (let i = 0; i < from.length; i++) from[i] += ((to[i] as number) - from[i]) * k;
  }
  return a;
}

/** Pose debout modifiée par quelques cibles */
export const poseWith = (...patches: PosePatch[]) => patches.reduce<BodyPose>((p, q) => mixPose(p, q, 1), stand());

/** Assis à son bureau, mains posées sur le plateau */
const SEAT_DROP = 0.3;
const SIT: PosePatch = {
  hips: [0, -SEAT_DROP, -0.07],
  hipsRot: [0, 0, 0],
  spine: [0.1, 0, 0],
  handL: [0.2, 0.83, 0.44],
  handR: [-0.2, 0.83, 0.44],
  elbowL: [0.7, -0.5, -0.7],
  elbowR: [-0.7, -0.5, -0.7],
  wristL: [0, -1.0, 0],
  wristR: [0, 1.0, 0],
  footL: [0.14, ANKLE, 0.36],
  footR: [-0.14, ANKLE, 0.42],
  curlL: [0.1, 0.05],
  curlR: [0.1, 0.05],
};

/** Suite de poses clés [instant, pose] ; les valeurs absentes gardent celles d'avant */
export type Clip = Array<[number, PosePatch]>;
export function sampleClip(clip: Clip, t: number): PosePatch {
  let i = 0;
  while (i < clip.length - 1 && t >= clip[i + 1][0]) i++;
  const [t0, a] = clip[i];
  if (i === clip.length - 1) return a;
  const [t1, b] = clip[i + 1];
  const u = clamp((t - t0) / (t1 - t0), 0, 1);
  const out: Record<string, number[]> = {};
  for (const key of KEYS) {
    const va = (a[key] ?? b[key]) as number[] | undefined;
    const vb = (b[key] ?? a[key]) as number[] | undefined;
    if (!va || !vb) continue;
    // Tangentes de Catmull-Rom : le geste ne marque pas d'arrêt à chaque clé
    const vp = (clip[i - 1]?.[1][key] ?? va) as number[];
    const vn = (clip[i + 2]?.[1][key] ?? vb) as number[];
    const tp = clip[i - 1]?.[0] ?? t0 - (t1 - t0);
    const tn = clip[i + 2]?.[0] ?? t1 + (t1 - t0);
    const d = t1 - t0;
    const u2 = u * u;
    const u3 = u2 * u;
    out[key] = va.map((v, q) => {
      const m0 = ((vb[q] - vp[q]) / (t1 - tp)) * d;
      const m1 = ((vn[q] - v) / (tn - t0)) * d;
      return (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * vb[q] + (u3 - u2) * m1;
    });
  }
  return out as PosePatch;
}

export type Gesture = "wave" | "above" | "point" | "talk" | "present" | "cheer" | "sorry" | null;

export interface Actor {
  avatar: Avatar;
  group: THREE.Group;
  /** Position (repère du parent) et cap (0 = +z) */
  pos: THREE.Vector3;
  yaw: number;
  /** Cible du regard, en coordonnées du monde */
  lookAt: THREE.Vector3 | null;
  gesture: (g: Gesture, duration?: number, at?: THREE.Vector3) => void;
  /** Pose imposée par un jeu (null : retour à la démarche automatique), avec fondu */
  pose: (p: BodyPose | null, fade?: number) => void;
  /** Cibles tenues pendant la marche (bras qui dribble, par exemple) */
  overlay: PosePatch | null;
  /** Marche jusqu'à un point puis prend le cap demandé ; vrai une fois en place */
  walkTo: (x: number, z: number, yaw: number, speed: number, dt: number) => boolean;
  hand: (side: "L" | "R", out: THREE.Vector3) => THREE.Vector3;
  /** 0 = debout, 1 = assis */
  seat: number;
  /** 0 = absent, 1 = présent (apparition en fondu d'échelle) */
  presence: number;
  update: (dt: number) => void;
  /** Repart d'une position sans compter le déplacement */
  teleport: (x: number, z: number, yaw: number) => void;
}

const DOWN = new THREE.Vector3(0, -1, 0);

export function createActor(parent: THREE.Object3D, look: AvatarLook, track: Track, still = false): Actor {
  const avatar = buildAvatar(look, track);
  const { bones, group } = avatar;
  parent.add(group);
  const shadowMat = track(new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { k: { value: 0.5 } },
    vertexShader: "varying vec2 v; void main(){ v = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying vec2 v; uniform float k; void main(){ gl_FragColor = vec4(0.0, 0.0, 0.0, k * pow(smoothstep(0.5, 0.0, length(v)), 1.4)); }",
  }));
  const shadow = new THREE.Mesh(track(new THREE.PlaneGeometry(0.95, 0.8)), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = 1;
  parent.add(shadow);

  // ── Résolution ────────────────────────────────────────────────────────────
  const m1 = new THREE.Matrix4();
  const chain = new THREE.Matrix4();
  const chest = new THREE.Matrix4();
  const hipsM = new THREE.Matrix4();
  const q1 = new THREE.Quaternion();
  const q2 = new THREE.Quaternion();
  const q3 = new THREE.Quaternion();
  const parentQ = new THREE.Quaternion();
  const e = new THREE.Euler();
  const joint = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const pole = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const end = new THREE.Vector3();
  const ax = new THREE.Vector3();
  const ay = new THREE.Vector3();
  const az = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);

  const setRot = (b: BoneName, x: number, y: number, z: number) => bones[b].quaternion.setFromEuler(e.set(x, y, z, "YXZ"));
  const push = (m: THREE.Matrix4, b: BoneName) => m.multiply(m1.compose(bones[b].position, bones[b].quaternion, one));

  /** Os vers le bas le long de d, son avant tourné vers f */
  const aim = (out: THREE.Quaternion, d: THREE.Vector3, f: THREE.Vector3) => {
    ay.copy(d).negate();
    az.copy(f).addScaledVector(ay, -f.dot(ay)).normalize();
    ax.crossVectors(ay, az);
    return out.setFromRotationMatrix(m1.makeBasis(ax, ay, az));
  };
  const limb = (upper: BoneName, lower: BoneName, parentM: THREE.Matrix4, target: V3, poleDir: V3, l1: number, l2: number, front: number) => {
    joint.copy(bones[upper].position).applyMatrix4(parentM);
    dir.set(target[0], target[1], target[2]).sub(joint);
    const len = clamp(dir.length(), 0.12, l1 + l2 - 0.0015);
    dir.normalize();
    pole.set(poleDir[0], poleDir[1], poleDir[2]);
    pole.addScaledVector(dir, -pole.dot(dir));
    if (pole.lengthSq() < 1e-5) pole.set(0, 0, front).addScaledVector(dir, -front * dir.z);
    pole.normalize();
    const c = clamp((l1 * l1 + len * len - l2 * l2) / (2 * l1 * len), -1, 1);
    mid.copy(joint).addScaledVector(dir, l1 * c).addScaledVector(pole, l1 * Math.sqrt(1 - c * c));
    end.copy(joint).addScaledVector(dir, len);
    pole.multiplyScalar(front);
    aim(q1, tmp.copy(mid).sub(joint).normalize(), pole);
    aim(q2, tmp.copy(end).sub(mid).normalize(), pole);
    parentQ.setFromRotationMatrix(parentM).invert();
    bones[upper].quaternion.copy(parentQ).multiply(q1);
    bones[lower].quaternion.copy(q1).invert().multiply(q2);
  };

  /** Les poses sont réglées pour des épaules à 18 cm et 1,375 m : on les reporte sur ce corps */
  const reach = (h: V3, k: number): V3 => [k * SHOULDER[0] + (h[0] - k * 0.182) * 1.05, SHOULDER[1] + (h[1] - 1.375) * 1.05, h[2] * 1.05];

  const solve = (p: BodyPose) => {
    bones.hips.position.set(p.hips[0], HIPS_Y + p.hips[1], p.hips[2]);
    setRot("hips", ...p.hipsRot);
    setRot("spine", p.spine[0] * 0.5, p.spine[1] * 0.45, p.spine[2] * 0.5);
    setRot("chest", p.spine[0] * 0.5, p.spine[1] * 0.55, p.spine[2] * 0.5);
    setRot("neck", p.head[0] * 0.4, p.head[1] * 0.4, p.head[2] * 0.5);
    setRot("head", p.head[0] * 0.6, p.head[1] * 0.6, p.head[2] * 0.5);
    push(hipsM.identity(), "hips");
    push(push(chain.copy(hipsM), "spine"), "chest");
    chest.copy(chain);
    for (const s of ["L", "R"] as const) {
      const k = s === "L" ? 1 : -1;
      const hand = reach(s === "L" ? p.handL : p.handR, k);
      const wrist = s === "L" ? p.wristL : p.wristR;
      // L'épaule monte et avance avec le bras
      const up = smooth(1.25, 1.95, hand[1]);
      setRot(`clav${s}`, 0, -k * 0.35 * smooth(0.15, 0.55, hand[2]) * (1 - up), k * 0.42 * up);
      push(chain.copy(chest), `clav${s}`);
      limb(`arm${s}`, `fore${s}`, chain, hand, s === "L" ? p.elbowL : p.elbowR, UPPER_ARM, FOREARM, -1);
      setRot(`hand${s}`, ...wrist);
      setRot(`twist${s}`, 0, wrist[1] * 0.6, 0);
    }
    for (const s of ["L", "R"] as const) {
      const foot = s === "L" ? p.footL : p.footR;
      const rot = s === "L" ? p.footRotL : p.footRotR;
      const thigh = `thigh${s}` as const;
      const shin = `shin${s}` as const;
      limb(thigh, shin, hipsM, foot, [Math.sin(rot[1]) * 0.7, 0, 1], THIGH, SHIN, 1);
      q3.setFromEuler(e.set(rot[0], rot[1], rot[2], "YXZ"));
      bones[`foot${s}`].quaternion.copy(q2).invert().multiply(q3);
      const curl = s === "L" ? p.curlL : p.curlR;
      const k = s === "L" ? 1 : -1;
      bones[`fing${s}`].rotation.z = -k * curl[0] * 1.25;
      bones[`tip${s}`].rotation.z = -k * curl[0] * 1.5;
      bones[`index${s}`].rotation.z = -k * curl[1] * 1.25;
      bones[`itip${s}`].rotation.z = -k * curl[1] * 1.5;
    }
  };

  // ── État ──────────────────────────────────────────────────────────────────
  const prev = new THREE.Vector3();
  const vel = new THREE.Vector2(); // vitesse lissée, repère du personnage (gauche, avant)
  let prevYaw = 0;
  let turn = 0;
  let phase = 0;
  let clock = Math.random() * 10;
  let nextBlink = 2;
  let blinkAt = -1;
  let forced: BodyPose | null = null;
  let last = stand();
  let snapshot: BodyPose | null = null;
  let fade = { t: 0, dur: 0.25 };
  let current: Gesture = null;
  let gTime = 0;
  let gDur = 0;
  let gWeight = 0;
  let held: PosePatch | null = null;
  let heldWeight = 0;
  let headYaw = 0;
  let headPitch = 0;
  let scale = 1;
  const gAt = new THREE.Vector3();
  const local = new THREE.Vector3();

  const clonePose = (p: BodyPose): BodyPose => Object.fromEntries(KEYS.map((k) => [k, [...p[k]]])) as unknown as BodyPose;

  /** Marche, course et pas de côté : un seul cycle, réglé par la vitesse */
  const locomotion = (dt: number): BodyPose => {
    const p = stand();
    const speed = vel.length();
    const go = smooth(0.06, 0.55, speed);
    const run = smooth(2.1, 4.2, speed);
    const spin = (1 - go) * smooth(0.5, 2.2, Math.abs(turn));
    // Longueur d'un cycle complet (deux pas)
    const cycle = clamp(0.62 + 0.5 * speed, 0.7, 3.1);
    phase = (phase + (speed * dt) / cycle + spin * dt * 1.5) % 1;
    const breathe = Math.sin(clock * 1.7);
    // Repos : respiration, poids qui passe d'une jambe à l'autre
    const sway = Math.sin(clock * 0.55);
    p.hips[0] = 0.018 * sway * (1 - go);
    p.hips[1] += -0.003 * Math.abs(sway) * (1 - go) + 0.0015 * breathe;
    p.hipsRot[2] = 0.018 * sway * (1 - go);
    p.spine = [0.012 * breathe * (1 - go), 0, -0.022 * sway * (1 - go)];
    p.handL[1] += 0.006 * breathe;
    p.handR[1] += 0.006 * breathe;
    p.handL[2] += 0.012 * Math.sin(clock * 0.8);
    p.handR[2] += 0.012 * Math.sin(clock * 0.8 + 1.4);
    if (go + spin < 0.01) return p;

    const duty = lerp(0.6, 0.36, run);
    const half = Math.min(0.44, (cycle * duty) / 2) * go;
    const dx = speed > 0.01 ? vel.x / speed : 0;
    const dz = speed > 0.01 ? vel.y / speed : 1;
    const lift = lerp(0.075, 0.2, run) * go + 0.05 * spin;
    const amount = Math.max(go, spin);
    const step = (offset: number, side: number): [V3, V3] => {
      const f = (phase + offset) % 1;
      let along: number;
      let up = 0;
      let pitch: number;
      if (f < duty) {
        const u = f / duty;
        along = half * (1 - 2 * u);
        // Attaque du talon, puis déroulé jusqu'aux orteils
        pitch = -0.3 * (1 - run) * smooth(0.22, 0, u) + 0.62 * smooth(0.62, 1, u) ** 1.3;
        up = 0.085 * smooth(0.62, 1, u) ** 1.3;
      } else {
        const u = (f - duty) / (1 - duty);
        along = half * (-1 + 2 * smooth(0, 1, u));
        const heel = Math.sin(Math.PI * Math.min(1, u * 1.25)) ** 2 * (u < 0.8 ? 1 : 0);
        pitch = lerp(0.62, -0.3 * (1 - run), smooth(0.1, 0.9, u)) + run * 0.75 * heel;
        up = 0.085 * (1 - smooth(0, 0.5, u)) + lift * Math.sin(Math.PI * u) + run * 0.16 * heel;
      }
      const fwd = Math.max(0, dz) * go;
      const width = lerp(0.1, 0.07, run);
      return [
        [side * lerp(0.115, width, go) + along * dx, ANKLE + (up * lerp(0.35, 1, Math.max(fwd, spin * 0.3)) + (1 - fwd) * 0) * amount, along * dz + 0.01],
        [pitch * fwd, side * lerp(0.2, 0.07, go), 0],
      ];
    };
    [p.footL, p.footRotL] = step(0, 1);
    [p.footR, p.footRotR] = step(0.5, -1);
    const w = phase * Math.PI * 2;
    const swing = Math.cos(w + 0.35) * go; // > 0 : pied gauche devant
    p.hips[1] = lerp(p.hips[1], -0.045 - 0.03 * run, go) + (0.018 + 0.03 * run) * Math.cos(2 * w + Math.PI * (0.85 + 0.35 * run)) * go;
    p.hips[0] = 0.02 * Math.sin(w + 0.6) * go * (1 - run * 0.5);
    p.hips[2] = 0.03 * run * go;
    p.hipsRot = [0.05 * run * go, -0.1 * swing * Math.abs(dz), 0.035 * Math.sin(w + 0.6) * go];
    p.spine = [(0.045 + 0.13 * run) * go * dz, 0.2 * swing * Math.abs(dz), -0.03 * Math.sin(w + 0.6) * go];
    p.head = [-0.04 * run, -0.1 * swing, 0];
    // Bras opposés aux jambes, coudes pliés à la course
    const arm = (side: number, sw: number): V3 => {
      const reach = lerp(0.2, 0.2, run) * go * Math.max(0.3, dz);
      return [
        side * lerp(lerp(0.265, 0.27, go), 0.235 - 0.05 * Math.max(0, sw), run),
        lerp(0.865 + 0.035 * Math.abs(sw) * go, 1.07 + 0.11 * sw, run),
        lerp(0.05, 0.05 + 0.03 * go, go) + reach * sw + 0.05 * run,
      ];
    };
    p.handL = arm(1, -swing / Math.max(0.2, go));
    p.handR = arm(-1, swing / Math.max(0.2, go));
    p.curlL = p.curlR = [lerp(0.45, 0.85, run), lerp(0.35, 0.8, run)];
    return p;
  };

  /** Gestes du haut du corps, posés par-dessus la démarche */
  const gesturePatch = (): PosePatch => {
    const t = gTime;
    switch (current) {
      case "wave": {
        const w = Math.sin(t * 9);
        return { handR: [-0.4 - 0.07 * w, 1.6, 0.2], elbowR: [-1, -0.7, -0.1], wristR: [0.1, 0.1, 0.24 * w], curlR: [0.04, 0.02], spine: [0, -0.05, 0.04], head: [0, 0, 0.07] };
      }
      case "point": {
        // Bras tendu vers la cible, du côté où elle se trouve
        local.copy(gAt);
        group.worldToLocal(local);
        const left = local.x > 0;
        const s = left ? 1 : -1;
        tmp.copy(local).sub(joint.set(s * 0.19, 1.37, 0)).normalize();
        const r = 0.5 + 0.012 * Math.sin(t * 5);
        const hand: V3 = [s * 0.19 + tmp.x * r, 1.37 + clamp(tmp.y, -0.5, 0.45) * r, tmp.z * r];
        const other: PosePatch = { spine: [0, clamp(Math.atan2(local.x, local.z) * 0.22, -0.35, 0.35), 0] };
        return left
          ? { ...other, handL: hand, elbowL: [0.4, -1, -0.3], wristL: [0, -0.9, 0], curlL: [0.95, 0] }
          : { ...other, handR: hand, elbowR: [-0.4, -1, -0.3], wristR: [0, 0.9, 0], curlR: [0.95, 0] };
      }
      case "above":
        // L'index vers le haut, avec deux petites relances
        return { handR: [-0.36, 1.66 + 0.035 * Math.sin(t * 6), 0.2], elbowR: [-0.8, -0.8, -0.1], wristR: [0, 0.2, 0], curlR: [0.95, 0], spine: [0, -0.04, 0.03], head: [-0.1, 0, 0.05] };
      case "talk": {
        const a = Math.sin(t * 2.3);
        const b = Math.sin(t * 2.3 + 1.9);
        return {
          handL: [0.25 + 0.05 * b, 1.08 + 0.06 * a, 0.3 + 0.04 * b],
          handR: [-0.25 - 0.05 * a, 1.08 + 0.06 * b, 0.3 + 0.04 * a],
          elbowL: [0.6, -0.6, -0.8],
          elbowR: [-0.6, -0.6, -0.8],
          wristL: [0.1, 0.7, 0],
          wristR: [0.1, -0.7, 0],
          curlL: [0.22, 0.12],
          curlR: [0.22, 0.12],
          spine: [0.02 * a, 0.05 * b, 0],
        };
      }
      case "present": {
        const a = 0.02 * Math.sin(t * 2);
        return {
          handL: [0.5, 1.16 + a, 0.3], handR: [-0.5, 1.16 + a, 0.3], elbowL: [0.3, -1, -0.5], elbowR: [-0.3, -1, -0.5],
          wristL: [0, 1.2, 0], wristR: [0, -1.2, 0], curlL: [0.1, 0.05], curlR: [0.1, 0.05], spine: [-0.05, 0, 0],
        };
      }
      case "cheer": {
        const j = Math.abs(Math.sin(t * 5.2));
        return {
          handL: [0.3, 1.82 + 0.05 * j, 0.1], handR: [-0.3, 1.82 + 0.05 * j, 0.1], elbowL: [1, 0, -0.3], elbowR: [-1, 0, -0.3],
          curlL: [1, 1], curlR: [1, 1], spine: [-0.1, 0, 0], head: [-0.18, 0, 0], hips: [0, -0.05 + 0.05 * j, 0], root: [0, 0, 0.2 * j],
          footRotL: [0.45 * j, 0.2, 0], footRotR: [0.45 * j, -0.2, 0],
          footL: [0.115, ANKLE + 0.05 * j, 0.0], footR: [-0.115, ANKLE + 0.05 * j, -0.03],
        };
      }
      case "sorry":
        return {
          handL: [0.115, 1.7, 0.06], handR: [-0.115, 1.7, 0.06], elbowL: [1, 0, 0.35], elbowR: [-1, 0, 0.35],
          wristL: [0, 1.2, 0], wristR: [0, -1.2, 0], curlL: [0.3, 0.3], curlR: [0.3, 0.3], head: [0.22, 0, 0], spine: [0.1, 0, 0.02 * Math.sin(t * 2)],
        };
      default:
        return {};
    }
  };

  const actor: Actor = {
    avatar,
    group,
    pos: new THREE.Vector3(),
    yaw: 0,
    lookAt: null,
    presence: 1,
    seat: 0,
    overlay: null,
    gesture: (g, duration = 2, at) => {
      if (g !== current) gTime = 0;
      if (g) {
        current = g;
        gDur = duration;
        gTime = 0;
        if (at) gAt.copy(at);
      } else gDur = 0;
    },
    pose: (p, f = 0.22) => {
      // Changement d'état : on part de la pose affichée
      if ((p === null) !== (forced === null)) {
        snapshot = clonePose(last);
        fade = { t: 0, dur: f };
      }
      forced = p;
    },
    walkTo: (x, z, yaw, speed, dt) => {
      const dx = x - actor.pos.x;
      const dz = z - actor.pos.z;
      const d = Math.hypot(dx, dz);
      if (still) {
        actor.teleport(x, z, yaw);
        return true;
      }
      if (d > 0.001) {
        const step = Math.min(d, Math.min(speed, d * 4 + 0.12) * dt);
        actor.pos.x += (dx / d) * step;
        actor.pos.z += (dz / d) * step;
      }
      actor.yaw += wrap((d > 0.4 ? Math.atan2(dx, dz) : yaw) - actor.yaw) * (1 - Math.exp(-9 * dt));
      return d < 0.05 && Math.abs(wrap(yaw - actor.yaw)) < 0.15;
    },
    hand: (side, out) => bones[`hand${side}`].localToWorld(out.set(0, -0.075, 0)),
    teleport: (x, z, yaw) => {
      actor.pos.set(x, 0, z);
      actor.yaw = yaw;
      prev.copy(actor.pos);
      prevYaw = yaw;
      vel.set(0, 0);
      turn = 0;
    },
    update: (dt) => {
      clock += dt;
      const safe = Math.max(dt, 1e-3);
      // Vitesse réelle, dans le repère du personnage
      const vx = (actor.pos.x - prev.x) / safe;
      const vz = (actor.pos.z - prev.z) / safe;
      const sin = Math.sin(actor.yaw);
      const cos = Math.cos(actor.yaw);
      const k = 1 - Math.exp(-14 * dt);
      vel.x += (vx * cos - vz * sin - vel.x) * k;
      vel.y += (vx * sin + vz * cos - vel.y) * k;
      turn += (wrap(actor.yaw - prevYaw) / safe - turn) * k;
      prev.copy(actor.pos);
      prevYaw = actor.yaw;

      let p: BodyPose;
      if (forced) p = clonePose(forced);
      else if (still) p = stand();
      else p = locomotion(dt);
      if (actor.overlay) held = actor.overlay;
      heldWeight += ((actor.overlay ? 1 : 0) - heldWeight) * (1 - Math.exp(-12 * dt));
      if (held && !forced && heldWeight > 0.004) mixPose(p, held, heldWeight);
      // Geste en cours
      gTime += dt;
      const target = current && gTime < gDur ? 1 : 0;
      gWeight += (target - gWeight) * (1 - Math.exp(-(target ? 9 : 6.5) * dt));
      if (still) gWeight = target;
      const seat = forced ? 0 : actor.seat;
      if (seat > 0) {
        // Le poids passe d'abord vers l'avant, puis il se pose
        const lean = 0.35 * Math.sin(Math.PI * seat);
        mixPose(p, SIT, smooth(0, 1, seat));
        p.spine[0] += lean;
        p.spine[0] += 0.008 * Math.sin(clock * 1.7);
      }
      if (current && gWeight > 0.004) {
        const patch = gesturePatch();
        // Assis, les mains descendent avec le buste
        const lower = (h: V3): V3 => [h[0], h[1] - SEAT_DROP * seat, h[2]];
        if (patch.handL) patch.handL = lower(patch.handL);
        if (patch.handR) patch.handR = lower(patch.handR);
        mixPose(p, patch, gWeight);
      }
      else if (!target) current = null;
      if (snapshot) {
        fade.t += dt;
        const u = smooth(0, 1, fade.t / fade.dur);
        if (u >= 1) snapshot = null;
        else p = mixPose(clonePose(snapshot), p, u);
      }

      // Regard : la tête suit sa cible dans la limite du cou
      let ty = 0;
      let tp = 0;
      if (actor.lookAt) {
        local.copy(actor.lookAt);
        parent.worldToLocal(local).sub(actor.pos);
        const a = wrap(Math.atan2(local.x, local.z) - actor.yaw);
        const reach = smooth(2.4, 1.5, Math.abs(a));
        ty = clamp(a, -1.15, 1.15) * reach;
        tp = clamp(-Math.atan2(local.y - 1.65 + SEAT_DROP * actor.seat, Math.hypot(local.x, local.z)), -0.5, 0.5) * reach;
      }
      const hk = still ? 1 : 1 - Math.exp(-6 * dt);
      headYaw += (ty - headYaw) * hk;
      headPitch += (tp - headPitch) * hk;
      // Les yeux arrivent avant la tête
      for (const s of ["L", "R"] as const) bones[`eye${s}`].rotation.set(clamp((tp - headPitch) * 0.6, -0.2, 0.2), clamp((ty - headYaw) * 0.6, -0.35, 0.35), 0);
      p.head = [p.head[0] + headPitch, p.head[1] + headYaw - p.spine[1] - p.hipsRot[1], p.head[2]];

      last = clonePose(p);
      solve(p);
      group.position.set(actor.pos.x, actor.pos.y + p.root[2], actor.pos.z);
      group.quaternion.setFromAxisAngle(tmp.set(0, 1, 0), actor.yaw).multiply(q3.setFromEuler(e.set(p.root[0], 0, p.root[1])));

      // Clignements et parole
      if (!still) {
        nextBlink -= dt;
        if (nextBlink < 0) {
          blinkAt = 0;
          nextBlink = 2.2 + Math.random() * 3;
        }
        if (blinkAt >= 0) {
          blinkAt += dt;
          const b = Math.sin(clamp(blinkAt / 0.17, 0, 1) * Math.PI);
          avatar.blink(b);
          if (blinkAt > 0.17) blinkAt = -1;
        }
        const talking = current === "talk" || current === "wave" || current === "above" || current === "point" || current === "present";
        avatar.mouth(talking ? gWeight * (0.1 + 0.75 * Math.abs(Math.sin(clock * 8.3) * Math.sin(clock * 5.1 + 1))) : current === "cheer" ? gWeight * 0.8 : 0, 0.5 + 0.5 * Math.sin(clock * 3.7));
        avatar.smile(current === "sorry" ? 0 : 0.25 + (current ? 0.55 : 0) * gWeight);
      }

      scale += (actor.presence - scale) * (still ? 1 : 1 - Math.exp(-13 * dt));
      if (Math.abs(actor.presence - scale) < 0.004) scale = actor.presence;
      group.visible = shadow.visible = scale > 0.02;
      group.scale.setScalar(Math.max(0.001, scale));
      shadow.position.set(group.position.x, 0.026, group.position.z);
      shadow.scale.setScalar(scale * clamp(1.1 - p.root[2] * 0.6, 0.5, 1.1));
      shadowMat.uniforms.k.value = 0.62 * clamp(1.1 - p.root[2], 0.3, 1);
      if (group.visible) group.updateMatrixWorld(true);
    },
  };
  // Cible hors d'atteinte : l'os « vers le bas » sert de repère au montage
  aim(q1, DOWN, az.set(0, 0, 1));
  actor.update(0.001);
  return actor;
}

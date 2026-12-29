// Balade libre : on dirige le personnage, caméra derrière lui, avec collisions (murs, portes, mobilier)
import * as THREE from "three";
import { DOOR_W, H, HALF_W, type Layout, type Pose } from "./world";

/** Emprise au sol d'un objet : [xMin, xMax, zMin, zMax] */
export type Obstacle = [number, number, number, number];

const R = 0.3; // rayon du personnage
const WALL_T = 0.24;
const SPEED = 2.6;
const TURN = 1.9;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Plan au sol : ce qui bloque le passage */
export interface Space {
  wall: (x: number, z: number, r?: number) => boolean;
  obstacle: (x: number, z: number, r?: number) => Obstacle | undefined;
  blocked: (x: number, z: number, r?: number) => boolean;
}

export function createSpace(layout: Layout, obstacles: Obstacle[]): Space {
  const wall = (x: number, z: number, r = R) => {
    if (Math.abs(x) > HALF_W - r || z > -r || z < -layout.length + r) return true;
    return layout.rooms.some((o) => o.doorX !== null && z < o.z1 + r && z > o.z1 - WALL_T - r && Math.abs(x - o.doorX) > DOOR_W / 2 - r);
  };
  const obstacle = (x: number, z: number, r = R) => obstacles.find(([x0, x1, z0, z1]) => x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r);
  return { wall, obstacle, blocked: (x, z, r) => wall(x, z, r) || obstacle(x, z, r) !== undefined };
}

export interface Walker {
  /** Part de la position du personnage, dans la direction regardée par la caméra */
  enter: (x: number, z: number, dir: THREE.Vector3) => void;
  /** Caméra d'épaule, qui se rapproche quand un mur la gêne */
  pose: () => Pose;
  /** Position au sol et cap du personnage */
  body: () => { x: number; z: number; yaw: number };
  update: (dt: number) => boolean;
  /** Touche physique (e.code) : WASD et ZQSD tombent aux mêmes endroits */
  key: (code: string, down: boolean) => boolean;
  joystick: (x: number, y: number) => void;
  turn: (dYaw: number, dPitch: number) => void;
  push: (forward: number) => void;
  walkTo: (x: number, z: number) => void;
  release: () => void;
}

const KEYS = ["KeyW", "KeyS", "KeyA", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight"];

export function createWalker(layout: Layout, space: Space, distance: number): Walker {
  const pos = new THREE.Vector3(0, 0, -1);
  let heading = Math.PI;
  let back = distance; // recul actuel de la caméra
  let yaw = 0;
  let pitch = 0;
  const vel = new THREE.Vector2();
  const joy = new THREE.Vector2();
  const keys = new Set<string>();
  let target: { x: number; z: number } | null = null;

  // Si la visite guidée nous a laissés dans un meuble, on peut toujours en sortir
  const free = (x: number, z: number) => !space.wall(x, z) && (!space.obstacle(x, z) || !!space.obstacle(pos.x, pos.z));
  /** Contre un meuble, on le contourne par le bord le plus proche. */
  const sidestep = (x: number, z: number, axis: "x" | "z", amount: number) => {
    const o = space.obstacle(x, z);
    if (!o) return;
    const [a, b] = axis === "x" ? [o[0], o[1]] : [o[2], o[3]];
    const at = axis === "x" ? pos.x : pos.z;
    const shift = (at < (a + b) / 2 ? -1 : 1) * amount;
    if (axis === "x" && free(pos.x + shift, pos.z)) pos.x += shift;
    if (axis === "z" && free(pos.x, pos.z + shift)) pos.z += shift;
  };
  const held = (...codes: string[]) => codes.some((c) => keys.has(c));

  // Épaule droite du personnage : le centre de l'écran reste dégagé
  const anchor = () => {
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    let side = 0.42;
    while (side > 0 && space.wall(pos.x + rx * side, pos.z + rz * side, 0.18)) side -= 0.06;
    return new THREE.Vector3(pos.x + rx * side, 1.52, pos.z + rz * side);
  };
  const view = () => new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  /** Recul possible avant de toucher un mur */
  const room = (from: THREE.Vector3, dir: THREE.Vector3) => {
    let d = 0.3;
    while (d < distance && !space.wall(from.x - dir.x * (d + 0.08), from.z - dir.z * (d + 0.08), 0.18)) d += 0.08;
    return Math.min(d, distance);
  };

  return {
    enter: (x, z, dir) => {
      const r = layout.rooms.find((o) => z <= o.z0 && z > o.z1) ?? layout.rooms[0];
      pos.set(clamp(x, -HALF_W + R + 0.05, HALF_W - R - 0.05), 0, clamp(z, r.z1 + R + 0.05, r.z0 - WALL_T - R - 0.05));
      heading = Math.atan2(dir.x, dir.z);
      yaw = Math.atan2(-dir.x, -dir.z);
      pitch = 0;
      vel.set(0, 0);
      target = null;
      back = room(anchor(), view());
    },
    pose: () => {
      const from = anchor();
      const dir = view();
      const at = from.addScaledVector(dir, -back);
      at.y = clamp(at.y + 0.28, 0.35, H - 0.35);
      return { pos: at, dir: dir.setY(dir.y - 0.07).normalize() };
    },
    body: () => ({ x: pos.x, z: pos.z, yaw: heading }),
    key: (code, down) => {
      if (!KEYS.includes(code)) return false;
      if (down) keys.add(code);
      else keys.delete(code);
      return true;
    },
    joystick: (x, y) => void joy.set(x, y),
    turn: (dYaw, dPitch) => {
      yaw += dYaw;
      pitch = clamp(pitch + dPitch, -0.7, 0.7);
    },
    push: (forward) => {
      target = null;
      vel.x = clamp(vel.x - Math.sin(yaw) * forward, -4, 4);
      vel.y = clamp(vel.y - Math.cos(yaw) * forward, -4, 4);
    },
    walkTo: (x, z) => void (target = { x, z }),
    release: () => {
      keys.clear();
      joy.set(0, 0);
      target = null;
    },
    update: (dt) => {
      const spin = (held("ArrowLeft") ? 1 : 0) - (held("ArrowRight") ? 1 : 0);
      yaw += spin * TURN * dt;
      let f = (held("KeyW", "ArrowUp") ? 1 : 0) - (held("KeyS", "ArrowDown") ? 1 : 0) + joy.y;
      let s = (held("KeyD") ? 1 : 0) - (held("KeyA") ? 1 : 0) + joy.x;
      const n = Math.hypot(f, s);
      if (n > 1) {
        f /= n;
        s /= n;
      }
      let wx = -Math.sin(yaw) * f + Math.cos(yaw) * s;
      let wz = -Math.cos(yaw) * f - Math.sin(yaw) * s;
      if (n > 0.05) target = null;
      else if (target) {
        const dx = target.x - pos.x;
        const dz = target.z - pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.12) target = null;
        else {
          wx = (dx / d) * Math.min(1, d * 1.5);
          wz = (dz / d) * Math.min(1, d * 1.5);
        }
      }
      const speed = SPEED * (held("ShiftLeft", "ShiftRight") ? 1.8 : 1);
      const k = 1 - Math.exp(-(n > 0.05 || target ? 9 : 6) * dt);
      vel.x += (wx * speed - vel.x) * k;
      vel.y += (wz * speed - vel.y) * k;
      if (vel.length() < 0.01 && !target) vel.set(0, 0);
      const x0 = pos.x;
      const z0 = pos.z;
      // Axe par axe : on glisse le long des murs au lieu de s'y coller
      if (free(pos.x + vel.x * dt, pos.z)) pos.x += vel.x * dt;
      else {
        sidestep(pos.x + vel.x * dt, pos.z, "z", Math.abs(wx) * 1.6 * dt);
        vel.x = 0;
      }
      if (free(pos.x, pos.z + vel.y * dt)) pos.z += vel.y * dt;
      else {
        sidestep(pos.x, pos.z + vel.y * dt, "x", Math.abs(wz) * 1.6 * dt);
        vel.y = 0;
      }
      const moved = Math.hypot(pos.x - x0, pos.z - z0);
      // Le personnage se tourne vers où il va ; la caméra se replace doucement derrière lui
      if (vel.length() > 0.25) {
        const want = Math.atan2(vel.x, vel.y);
        const diff = Math.atan2(Math.sin(want - heading), Math.cos(want - heading));
        heading += diff * (1 - Math.exp(-10 * dt));
        const side = Math.sin(want - (yaw + Math.PI)); // 0 : il avance droit devant la caméra
        if (!spin && n > 0.05) yaw += side * 0.9 * dt;
        else if (target) yaw += side * 1.6 * dt;
      }
      const open = room(anchor(), view());
      const before = back;
      back = open < back ? open : back + (open - back) * (1 - Math.exp(-3.5 * dt));
      if (target && moved < 0.05 * dt && vel.length() < 0.05) target = null; // bloqué par un meuble
      return moved > 0 || spin !== 0 || Math.abs(back - before) > 0.0005;
    },
  };
}

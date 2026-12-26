// Balade libre : déplacement à la première personne, avec collisions (murs, portes, mobilier)
import * as THREE from "three";
import { DOOR_W, EYE, HALF_W, type Layout, type Pose } from "./world";

/** Emprise au sol d'un objet : [xMin, xMax, zMin, zMax] */
export type Obstacle = [number, number, number, number];

const R = 0.3; // rayon du visiteur
const WALL_T = 0.24;
const SPEED = 2.6;
const TURN = 1.9;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export interface Walker {
  enter: (from: Pose) => void;
  pose: () => Pose;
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

export function createWalker(layout: Layout, obstacles: Obstacle[]): Walker {
  const pos = new THREE.Vector3(0, EYE, -1);
  let yaw = 0;
  let pitch = 0;
  const vel = new THREE.Vector2();
  const joy = new THREE.Vector2();
  const keys = new Set<string>();
  let target: { x: number; z: number } | null = null;

  const inWall = (x: number, z: number) => {
    if (Math.abs(x) > HALF_W - R || z > -R || z < -layout.length + R) return true;
    return layout.rooms.some((r) => r.doorX !== null && z < r.z1 + R && z > r.z1 - WALL_T - R && Math.abs(x - r.doorX) > DOOR_W / 2 - R);
  };
  const inObstacle = (x: number, z: number) => obstacles.some(([x0, x1, z0, z1]) => x > x0 - R && x < x1 + R && z > z0 - R && z < z1 + R);
  // Si la visite guidée nous a laissés dans un meuble, on peut toujours en sortir
  const free = (x: number, z: number) => !inWall(x, z) && (!inObstacle(x, z) || inObstacle(pos.x, pos.z));
  /** Contre un meuble, on le contourne par le bord le plus proche. */
  const sidestep = (x: number, z: number, axis: "x" | "z", amount: number) => {
    const o = obstacles.find(([x0, x1, z0, z1]) => x > x0 - R && x < x1 + R && z > z0 - R && z < z1 + R);
    if (!o) return;
    const [a, b] = axis === "x" ? [o[0], o[1]] : [o[2], o[3]];
    const at = axis === "x" ? pos.x : pos.z;
    const shift = (at < (a + b) / 2 ? -1 : 1) * amount;
    if (axis === "x" && free(pos.x + shift, pos.z)) pos.x += shift;
    if (axis === "z" && free(pos.x, pos.z + shift)) pos.z += shift;
  };
  const held = (...codes: string[]) => codes.some((c) => keys.has(c));

  return {
    enter: ({ pos: from, dir }) => {
      const room = layout.rooms.find((r) => from.z <= r.z0 && from.z > r.z1) ?? layout.rooms[0];
      pos.set(clamp(from.x, -HALF_W + R + 0.05, HALF_W - R - 0.05), EYE, clamp(from.z, room.z1 + R + 0.05, room.z0 - WALL_T - R - 0.05));
      yaw = Math.atan2(-dir.x, -dir.z);
      pitch = 0;
      vel.set(0, 0);
      target = null;
    },
    pose: () => ({
      pos: pos.clone(),
      dir: new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)),
    }),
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
      if (target && moved < 0.05 * dt && vel.length() < 0.05) target = null; // bloqué par un meuble
      return moved > 0 || spin !== 0;
    },
  };
}

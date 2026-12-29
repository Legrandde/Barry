// Le guide de la visite : où il se tient à chaque arrêt, par où il passe, et quand il montre ou parle.
// En visite guidée sa place dépend de p, comme la caméra : il la précède, et tout se rejoue à l'envers.
import * as THREE from "three";
import { wrap, type Actor } from "./actor";
import type { Space } from "./walker";
import { OFFICE_CHAIR, type Layout, type Pose, type TourStop } from "./world";

interface Spot {
  /** Là où il parle, et là où il s'écarte ensuite (téléphone) */
  talk: THREE.Vector2;
  rest: THREE.Vector2;
  yaw: number;
  /** Fauteuil : il contourne le bureau par `via`, puis s'assied */
  via?: THREE.Vector2;
}
interface Path {
  points: THREE.Vector2[];
  cum: number[];
  length: number;
}

const CELL = 0.25;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Plus court chemin au sol (A* sur grille), raccourci en ligne droite puis arrondi. */
export function findPath(space: Space, a: THREE.Vector2, b: THREE.Vector2): THREE.Vector2[] {
  const z0 = Math.min(a.y, b.y) - 3;
  const nx = 40;
  const nz = Math.ceil((Math.max(a.y, b.y) + 3 - z0) / CELL);
  const X = (i: number) => -5 + (i + 0.5) * CELL;
  const Z = (j: number) => z0 + (j + 0.5) * CELL;
  const cell = (p: THREE.Vector2) => clamp(Math.floor((p.x + 5) / CELL), 0, nx - 1) + nx * clamp(Math.floor((p.y - z0) / CELL), 0, nz - 1);
  const start = cell(a);
  const goal = cell(b);
  const cost = new Float32Array(nx * nz).fill(Infinity);
  const from = new Int32Array(nx * nz).fill(-1);
  const closed = new Uint8Array(nx * nz);
  const free = new Int8Array(nx * nz).fill(-1);
  const isFree = (c: number) => {
    if (free[c] < 0) free[c] = c === start || c === goal || !space.blocked(X(c % nx), Z(Math.floor(c / nx)), 0.34) ? 1 : 0;
    return free[c] === 1;
  };
  const gx = goal % nx;
  const gz = Math.floor(goal / nx);
  const h = (c: number) => Math.hypot((c % nx) - gx, Math.floor(c / nx) - gz);
  // File de priorité binaire
  const heap: Array<[number, number]> = [[h(start), start]];
  const swap = (i: number, j: number) => ([heap[i], heap[j]] = [heap[j], heap[i]]);
  const pushHeap = (f: number, c: number) => {
    let i = heap.push([f, c]) - 1;
    while (i > 0 && heap[(i - 1) >> 1][0] > heap[i][0]) {
      swap(i, (i - 1) >> 1);
      i = (i - 1) >> 1;
    }
  };
  const popHeap = () => {
    const top = heap[0];
    const end = heap.pop()!;
    if (heap.length) {
      heap[0] = end;
      for (let i = 0; ; ) {
        let m = i;
        for (const k of [2 * i + 1, 2 * i + 2]) if (k < heap.length && heap[k][0] < heap[m][0]) m = k;
        if (m === i) break;
        swap(i, m);
        i = m;
      }
    }
    return top[1];
  };
  cost[start] = 0;
  while (heap.length) {
    const c = popHeap();
    if (c === goal) break;
    if (closed[c]) continue;
    closed[c] = 1;
    const i = c % nx;
    const j = Math.floor(c / nx);
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        if ((!di && !dj) || i + di < 0 || i + di >= nx || j + dj < 0 || j + dj >= nz) continue;
        const n = i + di + nx * (j + dj);
        if (closed[n] || !isFree(n) || (di && dj && (!isFree(i + di + nx * j) || !isFree(i + nx * (j + dj))))) continue;
        const g = cost[c] + Math.hypot(di, dj);
        if (g < cost[n]) {
          cost[n] = g;
          from[n] = c;
          pushHeap(g + h(n), n);
        }
      }
    }
  }
  if (from[goal] < 0 && start !== goal) return [a, b];
  const raw: THREE.Vector2[] = [b.clone()];
  for (let c = from[goal]; c >= 0 && c !== start; c = from[c]) raw.push(new THREE.Vector2(X(c % nx), Z(Math.floor(c / nx))));
  raw.push(a.clone());
  raw.reverse();
  const clear = (p: THREE.Vector2, q: THREE.Vector2) => {
    const n = Math.ceil(p.distanceTo(q) / 0.12);
    for (let i = 1; i < n; i++) if (space.blocked(p.x + ((q.x - p.x) * i) / n, p.y + ((q.y - p.y) * i) / n, 0.34)) return false;
    return true;
  };
  let pts = [raw[0]];
  for (let i = 0; i < raw.length - 1; ) {
    let j = raw.length - 1;
    while (j > i + 1 && !clear(raw[i], raw[j])) j--;
    pts.push(raw[j]);
    i = j;
  }
  // Virages arrondis (Chaikin), extrémités conservées ; on ne coupe pas à plus de 40 cm d'un angle
  pts = pts.flatMap((p, i) => {
    if (i === 0 || i === pts.length - 1) return [p];
    return [pts[i - 1], pts[i + 1]].map((q) => p.clone().lerp(q, Math.min(0.5, 0.4 / Math.max(0.01, p.distanceTo(q)))));
  });
  for (let r = 0; r < 4; r++) {
    const next = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const k0 = i === 0 ? 0.5 : 0.25;
      const k1 = i === pts.length - 2 ? 0.5 : 0.75;
      next.push(pts[i].clone().lerp(pts[i + 1], k0));
      if (k1 !== k0) next.push(pts[i].clone().lerp(pts[i + 1], k1));
    }
    next.push(pts[pts.length - 1]);
    pts = next;
  }
  return pts;
}

function measure(points: THREE.Vector2[]): Path {
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + points[i].distanceTo(points[i - 1]));
  return { points, cum, length: cum[cum.length - 1] };
}

function along(path: Path, s: number, out: THREE.Vector2) {
  const { points, cum } = path;
  let lo = 0;
  let hi = cum.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (cum[m] <= s) lo = m;
    else hi = m;
  }
  const d = cum[hi] - cum[lo];
  return out.copy(points[lo]).lerp(points[hi], d > 0 ? clamp((s - cum[lo]) / d, 0, 1) : 0);
}

const AHEAD = 3.3; // il marche à cette distance devant la caméra
const STEPS = 80;

/**
 * Avance du guide sur un tronçon, échantillonnée : il reste devant la caméra, dans le champ, et
 * finit son trajet un peu avant elle. Dans le hall, il attend ainsi que le visiteur approche.
 */
function schedule(path: Path, camera: (t: number) => THREE.Vector3): { lead: number[]; near: number } {
  const v = new THREE.Vector2();
  const forward = path.points[0].y - path.points[path.points.length - 1].y > 5; // changement de salle
  let raw: number[] = [];
  let s = 0;
  if (!forward) {
    // Même salle : on choisit le départ et l'arrivée qui le tiennent le plus loin de la caméra
    const eye = Array.from({ length: STEPS + 1 }, (_, i) => camera(i / STEPS));
    let best = -Infinity;
    let dist = 0;
    for (const a of [0, 0.15, 0.3, 0.45]) {
      for (const b of [0.55, 0.7, 0.85, 1]) {
        if (b - a < 0.5) continue;
        const run = eye.map((_, i) => path.length * smooth(clamp((i / STEPS - a) / (b - a), 0, 1)));
        const near = Math.min(...run.map((d, i) => Math.hypot(along(path, d, v).x - eye[i].x, v.y - eye[i].z)));
        const score = Math.min(near, 1.6) + (b - a) * 0.4;
        if (score > best) {
          best = score;
          raw = run;
          dist = near;
        }
      }
    }
    return { lead: raw, near: dist };
  }
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    const z = camera(t).z - AHEAD;
    while (s < path.length && along(path, s, v).y > z) s += 0.05;
    raw.push(clamp(Math.max(s, path.length * smooth(clamp((t - 0.62) / 0.34, 0, 1))), 0, path.length));
  }
  // Départs et rattrapages adoucis, extrémités exactes
  let out = raw;
  for (let k = 0; k < 4; k++) {
    out = out.map((_, i) => {
      const r = Math.min(7, i, STEPS - i);
      let sum = 0;
      for (let j = -r; j <= r; j++) sum += out[i + j];
      return sum / (2 * r + 1);
    });
  }
  return { lead: out.map((d, i) => d * smooth(clamp(i / (STEPS * 0.12), 0, 1))), near: AHEAD };
}

export type GuideMode = "tour" | "walk" | "game";

export interface Guide {
  /** À rappeler quand le cadrage change */
  arrange: (poses: Pose[], camera: (p: number) => THREE.Vector3, view: { fov: number; aspect: number; compact: boolean }) => void;
  /** Longueur du trajet entre deux arrêts consécutifs (m) */
  distance: (i: number) => number;
  /** Position prévue pour p (visite guidée) */
  at: (p: number, out: THREE.Vector2) => THREE.Vector2;
  /** Le visiteur est arrivé à un arrêt : le guide présente l'endroit */
  present: (stop: number, first: boolean) => void;
  update: (dt: number, mode: GuideMode, p: number, camera: THREE.Vector3, body: { x: number; z: number; yaw: number } | null) => void;
}

export function createGuide(actor: Actor, layout: Layout, stops: TourStop[], space: Space, gameSpots: Map<number, THREE.Vector3>, still: boolean): Guide {
  let spots: Spot[] = [];
  let paths: Path[] = [];
  let leads: number[][] = [];
  let travel: number[] = [];
  const target = new THREE.Vector2();
  const before = new THREE.Vector2();
  const offset = new THREE.Vector2();
  let mode: GuideMode = "tour";
  let started = false;
  let shown = -1; // arrêt en cours de présentation
  let since = 0;
  let aside = 0;
  let speed = 0;
  let sitting = false;
  let compact = false;
  const focus = new THREE.Vector3();

  const at = (p: number, out: THREE.Vector2) => {
    const i = clamp(Math.floor(p), 0, spots.length - 1);
    const t = p - i;
    if (t < 1e-4 || !paths[i]) return out.copy(spots[i].talk);
    const k = t * STEPS;
    const j = Math.min(STEPS - 1, Math.floor(k));
    return along(paths[i], leads[i][j] + (leads[i][j + 1] - leads[i][j]) * (k - j), out);
  };

  /** Ce que le guide montre à cet arrêt */
  const subject = (i: number) => {
    const stop = stops[i];
    const room = layout.rooms.find((r) => r.key === stop.room)!;
    return stop.project !== undefined ? focus.copy(layout.frames[stop.project].center) : focus.copy(room.panelCenter);
  };

  return {
    at,
    distance: (i) => travel[i] ?? 0,
    arrange: (poses, camera, view) => {
      compact = view.compact;
      const tanH = Math.tan(THREE.MathUtils.degToRad(view.fov / 2)) * view.aspect;
      spots = stops.map((_, i) => {
        const { pos, dir } = poses[i];
        const f = new THREE.Vector2(dir.x, dir.z).normalize();
        const r = new THREE.Vector2(-f.y, f.x); // droite de l'écran
        const point = (d: number, k: number) => new THREE.Vector2(pos.x + f.x * d + r.x * k * d * tanH, pos.z + f.y * d + r.y * k * d * tanH);
        const facing = (p: THREE.Vector2, k: number) => Math.atan2(pos.x - p.x, pos.z - p.y) + k;
        if (i === 0) {
          // Premier regard : il attend à l'entrée de la première salle, dans l'axe du hall
          const p = new THREE.Vector2(0.35, layout.rooms[0].z1 - 1.5);
          return { talk: p, rest: p, yaw: 0 };
        }
        const room = layout.rooms.find((o) => o.key === stops[i].room)!;
        if (stops[i].room === "contact" && room.doorX === null) {
          // Dernier arrêt : son fauteuil, derrière le bureau
          const seat = new THREE.Vector2(0, room.z1 + OFFICE_CHAIR);
          return { talk: seat, rest: seat, yaw: 0, via: new THREE.Vector2(-0.68, seat.y - 0.05) };
        }
        const game = gameSpots.get(i);
        if (game) {
          const p = new THREE.Vector2(game.x, game.z);
          return { talk: p, rest: p, yaw: facing(p, 0) };
        }
        // Du côté de la sortie, dans la marge du panneau
        const side = r.y > 0.2 ? -1 : 1;
        const ds = compact ? [2.3, 2.6, 2.0, 3.0] : [3.0, 3.3, 2.7, 3.7, 2.4, 4.2, 4.8];
        const ks = compact ? [0.42, 0.5, 0.3] : [0.81, 0.77, 0.86, 0.72];
        let best = point(ds[0], side * ks[0]);
        search: for (const k of ks) {
          for (const d of ds) {
            const p = point(d, side * k);
            if (space.blocked(p.x, p.y, 0.3)) continue;
            best = p;
            break search;
          }
        }
        // Sur téléphone il s'efface ensuite hors du cadre pour laisser lire
        let rest = best;
        if (compact) {
          for (const k of [2.0, 1.7, -2.0, 2.4]) {
            const p = point(1.9, side * k);
            if (!space.blocked(p.x, p.y, 0.3)) {
              rest = p;
              break;
            }
          }
        }
        return { talk: best, rest, yaw: facing(best, -side * 0.3) };
      });
      paths = [];
      leads = [];
      spots.slice(0, -1).forEach(({ talk: a }, i) => {
        const b = spots[i + 1].talk;
        const { via: door } = spots[i + 1];
        if (door) {
          const path = measure([...findPath(space, a, new THREE.Vector2(-1.62, door.y)), door, b]);
          paths.push(path);
          leads.push(schedule(path, (t) => camera(i + t)).lead);
          return;
        }
        let path = measure(findPath(space, a, b));
        let plan = schedule(path, (t) => camera(i + t));
        // La caméra passerait trop près de lui : il fait un détour
        if (plan.near < 1.2) {
          const side = new THREE.Vector2(a.y - b.y, b.x - a.x).normalize();
          for (const k of [1.2, -1.2, 2.2, -2.2]) {
            const via = a.clone().lerp(b, 0.5).addScaledVector(side, k);
            if (space.blocked(via.x, via.y, 0.35)) continue;
            const detour = measure([...findPath(space, a, via), ...findPath(space, via, b).slice(1)]);
            const other = schedule(detour, (t) => camera(i + t));
            if (other.near > plan.near + 0.15) [path, plan] = [detour, other];
          }
        }
        paths.push(path);
        leads.push(plan.lead);
      });
      travel = paths.map((path, i) => Math.max(path.length, poses[i].pos.distanceTo(poses[i + 1].pos)));
    },
    present: (stop, first) => {
      if (stop === shown) return;
      shown = stop;
      since = 0;
      if (stop === 0) return;
      if (stops[stop].game) actor.gesture("present", 2.6);
      else if (spots[stop].via) actor.gesture("above", 3);
      else if (first) actor.gesture("wave", 2.2);
      else actor.gesture("point", 2.4, subject(stop));
    },
    update: (dt, next, p, camera, body) => {
      since += dt;
      if (next === "game") {
        mode = next;
        shown = -1;
        actor.seat = 0;
        return;
      }
      if (next === "walk" && body) target.set(body.x, body.z);
      else at(p, target);
      // Écart au spot (téléphone), seulement une fois la présentation finie
      if (next === "tour") {
        const i = Math.round(p);
        const settled = clamp(1 - Math.abs(p - i) * 5, 0, 1);
        const want = compact && settled === 1 && shown === i && since > 5 ? 1 : 0;
        aside += clamp(want - aside, -dt * 1.2, dt * 0.6);
        if (still) aside = compact ? 1 : 0;
        const { talk, rest } = spots[i];
        const k = smooth(aside) * smooth(settled);
        target.x += (rest.x - talk.x) * k;
        target.y += (rest.y - talk.y) * k;
      }
      if (!started) {
        started = true;
        before.copy(target);
        actor.teleport(target.x, target.y, spots[clamp(Math.round(p), 0, spots.length - 1)].yaw);
      }
      if (next !== mode) {
        // Changement de mode : il rejoint sa nouvelle place en marchant, sans saut
        offset.set(actor.pos.x - target.x, actor.pos.z - target.y);
        before.copy(target);
        mode = next;
      }
      const jump = target.distanceTo(before) / Math.max(dt, 1e-3);
      before.copy(target);
      speed += (jump - speed) * (1 - Math.exp(-10 * dt));
      // Trop vite pour un humain (saut de plusieurs salles) : il disparaît et vous attend là-bas
      if (still) actor.presence = 1;
      else if (speed > 13) actor.presence = 0;
      else if (speed < 7) actor.presence = 1;
      const len = offset.length();
      if (len > 0) offset.multiplyScalar(Math.max(0, len - Math.max(1.2, Math.min(3.6, len * 2.6)) * dt) / len);
      if (still) offset.set(0, 0);

      const x = target.x + offset.x;
      const z = target.y + offset.y;
      const vx = (x - actor.pos.x) / Math.max(dt, 1e-3);
      const vz = (z - actor.pos.z) / Math.max(dt, 1e-3);
      actor.pos.set(x, 0, z);
      const v = Math.hypot(vx, vz);
      let yaw: number;
      if (mode === "walk" && body && offset.length() < 0.05) yaw = body.yaw;
      else if (v > 0.35 && !still) yaw = Math.atan2(vx, vz);
      else if (mode === "walk" && body) yaw = body.yaw;
      else {
        const i = clamp(Math.round(p), 0, spots.length - 1);
        yaw = Math.abs(p - i) < 0.12 ? (aside > 0.5 ? Math.atan2(camera.x - x, camera.z - z) : spots[i].yaw) : actor.yaw;
      }
      // Il se tourne vers le visiteur en s'asseyant, et se relève dès qu'il repart
      const chair = spots.find((s) => s.via);
      const near = mode === "tour" && chair && actor.presence === 1 ? Math.hypot(x - chair.talk.x, z - chair.talk.y) : 9;
      if (near < 0.5) yaw = chair!.yaw;
      sitting = near < 0.12;
      actor.seat = still ? Number(sitting) : clamp(actor.seat + (sitting ? 1 : -1) * dt * 1.7, 0, 1);
      actor.yaw = still ? yaw : actor.yaw + wrap(yaw - actor.yaw) * (1 - Math.exp(-(mode === "walk" ? 16 : 7.5) * dt));
      actor.lookAt = mode === "walk" ? null : camera;

      // Assis, il invite de temps en temps à appuyer sur le bouton au-dessus de lui
      if (sitting && shown > 0 && Math.floor(since / 11) > Math.floor((since - dt) / 11)) actor.gesture("above", 2.6);
      // Après avoir montré le panneau, il en parle
      if (mode === "tour" && shown > 0 && since > 2.9 && since - dt <= 2.9) actor.gesture("talk", 3.6);
      if (v > 0.6 && mode === "tour") {
        actor.gesture(null);
        if (Math.abs(p - shown) > 0.3) shown = -1;
      }
    },
  };
}

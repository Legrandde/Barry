// Mini-jeu de basket : on vise à gauche ou à droite, on maintient pour doser, on relâche pour tirer.
// Repère local : mur du panier en z = 0, le terrain s'étend vers +z.
import * as THREE from "three";
import { GAME_IDLE, SHOTS, type GameOutcome, type GameState, type MiniGame } from "./games";
import { HALF_W, HOOP_Y, gameCenterZ, type RoomGeom } from "./world";

type Track = <T extends { dispose: () => void }>(o: T) => T;

const COURT_HW = 2.3;
const COURT_L = 5;
const BOARD_Z = 0.3;
const RIM_R = 0.235;
const RIM_Z = BOARD_Z + 0.1 + RIM_R;
const BALL_R = 0.12;
const G = 9.8;
const ANGLE = THREE.MathUtils.degToRad(64);
const V_MIN = 4.6;
const V_MAX = 8.4;
const TOLERANCE = 0.35; // demi-largeur de la zone verte (m/s)
// Positions de tir successives [x, z]
const SPOTS: Array<[number, number]> = [
  [0, 3.2],
  [-0.75, 3.4],
  [0.8, 3.3],
  [0.35, 3.9],
  [-0.4, 4.0],
];

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function buildHoops(scene: THREE.Scene, room: RoomGeom, o: { accent: string; onChange: (s: GameState) => void }, track: Track): MiniGame {
  const opp = room.side === "left" ? 1 : -1;
  const root = new THREE.Group();
  root.position.set(opp * HALF_W, 0, gameCenterZ(room));
  root.rotation.y = -opp * (Math.PI / 2);
  scene.add(root);
  root.updateMatrixWorld(true);

  const std = (color: string, roughness = 0.7, metalness = 0) => track(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const texture = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d")!);
    const t = track(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };

  // ── Parquet et tracés ──────────────────────────────────────────────────────
  const px = 1024 / (2 * COURT_HW);
  const courtTex = texture(1024, Math.round(COURT_L * px), (g) => {
    const h = COURT_L * px;
    for (let i = 0; i < 32; i++) {
      for (let y = -((i * 137) % 300); y < h; y += 300) {
        g.fillStyle = `hsl(30, 52%, ${54 + ((i * 7 + Math.round(y)) % 5) * 1.6}%)`;
        g.fillRect(i * 32, y, 31, 298);
      }
    }
    const X = (x: number) => (x + COURT_HW) * px;
    g.fillStyle = o.accent;
    g.globalAlpha = 0.85;
    g.fillRect(X(-0.95), 0, 1.9 * px, 3 * px);
    g.globalAlpha = 1;
    g.strokeStyle = "#fff";
    g.lineWidth = 11;
    g.strokeRect(X(-0.95), 0, 1.9 * px, 3 * px);
    g.beginPath();
    g.arc(X(0), 3 * px, 0.95 * px, 0, Math.PI);
    g.stroke();
    g.beginPath();
    g.arc(X(0), RIM_Z * px, 4.1 * px, 0, Math.PI);
    g.stroke();
    g.strokeRect(5, 5, 1014, h - 10);
  });
  const court = add(root, track(new THREE.PlaneGeometry(2 * COURT_HW, COURT_L)), track(new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.35 })), 0, 0.02, COURT_L / 2);
  court.rotation.x = -Math.PI / 2;

  // ── Panneau, cercle, filet ─────────────────────────────────────────────────
  const steel = std("#3a3a40", 0.4, 0.6);
  add(root, track(new THREE.BoxGeometry(0.12, 0.12, BOARD_Z - 0.04)), steel, 0, HOOP_Y + 0.35, (BOARD_Z - 0.04) / 2);
  const boardTex = texture(720, 432, (g) => {
    g.fillStyle = "#f6f6f4";
    g.fillRect(0, 0, 720, 432);
    g.strokeStyle = o.accent;
    g.lineWidth = 18;
    g.strokeRect(9, 9, 702, 414);
    g.lineWidth = 13;
    g.strokeRect(255, 185, 210, 165);
  });
  const boardMat = std("#e6e6e2", 0.4);
  const faceMat = track(new THREE.MeshBasicMaterial({ map: boardTex, color: "#dcdcdc" }));
  const BOARD_W = 1.3;
  const BOARD_H = 0.8;
  const boardY = HOOP_Y + 0.29;
  const board = new THREE.Mesh(track(new THREE.BoxGeometry(BOARD_W, BOARD_H, 0.04)), [boardMat, boardMat, boardMat, boardMat, faceMat, boardMat]);
  board.position.set(0, boardY, BOARD_Z - 0.02);
  root.add(board);
  const rimMat = std("#e2501f", 0.35, 0.3);
  add(root, track(new THREE.TorusGeometry(RIM_R, 0.016, 12, 44)), rimMat, 0, HOOP_Y, RIM_Z).rotation.x = Math.PI / 2;
  add(root, track(new THREE.BoxGeometry(0.12, 0.03, 0.12)), rimMat, 0, HOOP_Y - 0.01, BOARD_Z + 0.05);
  // Filet : losanges entre le cercle et un anneau plus étroit
  const netPts: number[] = [];
  const N = 14;
  const rows = 6;
  const netAt = (i: number, r: number) => {
    const u = r / rows;
    const rad = RIM_R * (1 - 0.42 * Math.sin((u * Math.PI) / 2));
    const a = ((i + (r % 2) / 2) / N) * Math.PI * 2;
    return [Math.cos(a) * rad, -u * 0.42, Math.sin(a) * rad];
  };
  for (let r = 0; r < rows; r++) for (let i = 0; i < N; i++) netPts.push(...netAt(i, r), ...netAt(i, r + 1), ...netAt(i, r), ...netAt(i + (r % 2 ? 1 : -1), r + 1));
  const netGeo = track(new THREE.BufferGeometry());
  netGeo.setAttribute("position", new THREE.Float32BufferAttribute(netPts, 3));
  const net = new THREE.LineSegments(netGeo, track(new THREE.LineBasicMaterial({ color: "#ffffff" })));
  net.position.set(0, HOOP_Y, RIM_Z);
  root.add(net);

  // ── Ballon : grain orange et coutures ──────────────────────────────────────
  const ball = new THREE.Group();
  add(ball, track(new THREE.SphereGeometry(BALL_R, 32, 24)), std("#d9702b", 0.75), 0, 0, 0);
  const seam = track(new THREE.TorusGeometry(BALL_R * 1.002, 0.0028, 6, 48));
  const seamMat = std("#2a1a12", 0.8);
  add(ball, seam, seamMat, 0, 0, 0);
  add(ball, seam, seamMat, 0, 0, 0).rotation.y = Math.PI / 2;
  const curved = track(new THREE.TorusGeometry(BALL_R * 0.8, 0.0028, 6, 40));
  [-1, 1].forEach((s) => (add(ball, curved, seamMat, s * BALL_R * 0.6, 0, 0).rotation.y = Math.PI / 2));
  root.add(ball);
  const shadow = add(root, track(new THREE.CircleGeometry(BALL_R, 20)), track(new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.35, depthWrite: false })), 0, 0.03, 0);
  shadow.rotation.x = -Math.PI / 2;

  // ── Viseur et jauge de puissance ───────────────────────────────────────────
  const overlay = (color: string, opacity: number) => track(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, side: THREE.DoubleSide }));
  const reticle = add(root, track(new THREE.RingGeometry(0.07, 0.095, 32)), overlay(o.accent, 0.95), 0, boardY, BOARD_Z + 0.02);
  reticle.renderOrder = 10;
  const BAR_H = 0.62;
  const gauge = new THREE.Group();
  const unit = track(new THREE.PlaneGeometry(1, 1));
  const bar = (w: number, h: number, mat: THREE.Material, order: number) => {
    const m = add(gauge, unit, mat, 0, 0, 0);
    m.scale.set(w, h, 1);
    m.renderOrder = order;
    return m;
  };
  bar(0.085, BAR_H + 0.03, overlay("#111114", 0.8), 11);
  const zone = bar(0.06, ((2 * TOLERANCE) / (V_MAX - V_MIN)) * BAR_H, overlay("#22c55e", 1), 12);
  const cursor = bar(0.12, 0.016, overlay("#ffffff", 1), 13);
  root.add(gauge);

  // ── Règles et physique ─────────────────────────────────────────────────────
  let state = GAME_IDLE;
  const set = (patch: Partial<GameState>) => {
    state = { ...state, ...patch };
    o.onChange(state);
  };
  const from = new THREE.Vector3();
  const vel = new THREE.Vector3();
  let aimX = 0;
  let charge: number | null = null; // temps de maintien
  let clock = 0;
  let scored = false;
  let swish = 0;
  const plane = new THREE.Plane();
  const tmp = new THREE.Vector3();

  const powerOf = (t: number) => 1 - Math.abs(1 - ((t / 1.15) % 2)); // monte puis redescend
  /** Vitesse qui fait passer le ballon au centre du cercle depuis la position actuelle */
  const idealSpeed = () => {
    const d = Math.hypot(from.x, from.z - RIM_Z);
    const h = HOOP_Y - from.y;
    return Math.sqrt((G * d * d) / (2 * Math.cos(ANGLE) ** 2 * (d * Math.tan(ANGLE) - h)));
  };
  const barY = (power: number) => (power - 0.5) * BAR_H;

  const reset = () => {
    const [x, z] = SPOTS[state.outcomes.length % SPOTS.length];
    from.set(x, 1.35, z);
    ball.position.copy(from);
    ball.rotation.set(0.3, 0.5, 0.2);
    vel.set(0, 0, 0);
    charge = null;
    clock = 0;
    scored = false;
    const on = state.mode === "hoops";
    gauge.visible = reticle.visible = on;
    gauge.position.set(x + 0.32, from.y, z);
    zone.position.y = barY((idealSpeed() - V_MIN) / (V_MAX - V_MIN));
    cursor.position.y = barY(0);
    if (!on) ball.position.set(0.9, BALL_R + 0.02, 2.4); // au repos sur le parquet
    shadow.position.set(ball.position.x, 0.03, ball.position.z);
  };
  reset();

  const physics = (dt: number) => {
    const y0 = ball.position.y;
    vel.y -= G * dt;
    ball.position.addScaledVector(vel, dt);
    const b = ball.position;
    // Panneau
    if (b.z < BOARD_Z + BALL_R && b.z > BOARD_Z - 0.1 && vel.z < 0 && Math.abs(b.x) < BOARD_W / 2 + BALL_R * 0.5 && Math.abs(b.y - boardY) < BOARD_H / 2 + BALL_R * 0.5) {
      b.z = BOARD_Z + BALL_R;
      vel.z *= -0.55;
    }
    // Cercle : point du tore le plus proche
    const rx = b.x;
    const rz = b.z - RIM_Z;
    const rd = Math.hypot(rx, rz) || 1e-4;
    tmp.set(b.x - (rx / rd) * RIM_R, b.y - HOOP_Y, b.z - (RIM_Z + (rz / rd) * RIM_R));
    const gap = tmp.length();
    if (gap < BALL_R + 0.016 && gap > 1e-4) {
      tmp.divideScalar(gap);
      b.addScaledVector(tmp, BALL_R + 0.016 - gap);
      const vn = vel.dot(tmp);
      if (vn < 0) vel.addScaledVector(tmp, -1.5 * vn);
    }
    // Panier : le centre du ballon descend à travers le cercle
    if (!scored && y0 >= HOOP_Y && b.y < HOOP_Y && rd < RIM_R - 0.05) {
      scored = true;
      swish = 1;
    }
    if (scored && b.y < HOOP_Y && b.y > HOOP_Y - 0.45) {
      const drag = Math.exp(-7 * dt); // freiné par le filet
      vel.x *= drag;
      vel.z *= drag;
      vel.y = Math.max(vel.y, -2.6);
    }
    if (b.z < BALL_R) {
      b.z = BALL_R;
      vel.z = Math.abs(vel.z) * 0.5;
    }
    if (b.y < BALL_R + 0.02) {
      b.y = BALL_R + 0.02;
      vel.y = Math.abs(vel.y) * 0.68;
      vel.x *= 0.9;
      vel.z *= 0.9;
    }
    ball.rotation.x += dt * 5;
  };

  return {
    playing: () => state.mode !== "idle",
    keeping: () => false,
    start: () => {
      aimX = 0;
      set({ mode: "hoops", phase: "ready", outcomes: [] });
      reset();
    },
    stop: () => {
      if (state.mode === "idle") return;
      set(GAME_IDLE);
      reset();
    },
    aim: (ray) => {
      plane.setFromNormalAndCoplanarPoint(tmp.set(-opp, 0, 0), new THREE.Vector3(opp * (HALF_W - RIM_Z), 0, 0));
      const hit = ray.intersectPlane(plane, new THREE.Vector3());
      if (hit) aimX = clamp(root.worldToLocal(hit).x, -1.2, 1.2);
    },
    nudge: (dx) => {
      aimX = clamp(aimX + dx * 0.4, -1.2, 1.2);
    },
    press: () => {
      if (state.mode === "hoops" && state.phase === "ready" && clock > 0.2 && charge === null) charge = 0;
    },
    release: () => {
      if (charge === null || state.phase !== "ready") return;
      let speed = V_MIN + (V_MAX - V_MIN) * powerOf(charge);
      charge = null;
      ball.position.copy(from); // le tir part de la hauteur qui a servi à calculer la zone verte
      // Légère aide : un dosage dans la zone verte est ramené près du tir idéal
      const ideal = idealSpeed();
      if (Math.abs(speed - ideal) < TOLERANCE) speed = ideal + (speed - ideal) * 0.15;
      const dx = aimX - from.x;
      const dz = RIM_Z - from.z;
      const d = Math.hypot(dx, dz);
      vel.set((dx / d) * speed * Math.cos(ANGLE), speed * Math.sin(ANGLE), (dz / d) * speed * Math.cos(ANGLE));
      clock = 0;
      set({ phase: "flight" });
    },
    update: (dt) => {
      if (state.mode === "idle") return false;
      clock += dt;
      const ready = state.phase === "ready";
      gauge.visible = reticle.visible = ready;
      reticle.position.x = aimX;
      if (ready) {
        if (charge !== null) {
          charge += dt;
          cursor.position.y = barY(powerOf(charge));
        }
        ball.position.y = from.y + (charge === null ? Math.sin(clock * 3) * 0.012 : -0.05);
      } else {
        for (let i = 0; i < 6; i++) physics(dt / 6);
        const fell = ball.position.y < HOOP_Y - 0.5 && vel.y < 0;
        if (state.phase === "flight" && (scored || (fell && clock > 0.5) || clock > 4)) {
          clock = 0;
          const outcome: GameOutcome = scored ? "goal" : "miss";
          set({ phase: "result", outcomes: [...state.outcomes, outcome] });
        } else if (state.phase === "result" && clock > 1.3) {
          if (state.outcomes.length >= SHOTS) set({ phase: "over" });
          else {
            set({ phase: "ready" });
            reset();
          }
        }
      }
      swish = Math.max(0, swish - dt * 1.6);
      net.scale.set(1 + 0.12 * Math.sin(swish * 18) * swish, 1 + 0.25 * Math.sin(swish * 14) * swish, 1 + 0.12 * Math.sin(swish * 18) * swish);
      shadow.position.set(ball.position.x, 0.03, ball.position.z);
      return state.phase !== "over";
    },
  };
}

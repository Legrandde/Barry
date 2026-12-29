// Mini-jeu de basket : on vise à gauche ou à droite, on maintient pour doser, on relâche pour tirer.
// Repère local : mur du panier en z = 0, le terrain s'étend vers +z.
import * as THREE from "three";
import { poseWith, sampleClip, type Clip, type PosePatch } from "./actor";
import { ANKLE } from "./avatar";
import { GAME_IDLE, SHOTS, fieldFrame, type GameOptions, type GameOutcome, type GameState, type MiniGame } from "./games";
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
const RELEASE_Y = 2.28; // le ballon quitte la main en haut du saut
const RELEASE_Z = 0.34; // devant lui
const LEAVE = 0.24; // entre le relâchement et le départ du ballon (s)
// Positions de tir successives [x, z]
const SPOTS: Array<[number, number]> = [
  [0, 3.2],
  [-0.75, 3.4],
  [0.8, 3.3],
  [0.35, 3.9],
  [-0.4, 4.0],
];

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Ballon armé devant le front, genoux fléchis */
const SET: PosePatch = {
  hips: [0, -0.15, -0.05], hipsRot: [0.12, 0, 0], spine: [0.12, 0, 0], head: [-0.2, 0, 0],
  handR: [-0.11, 1.5, 0.2], handL: [0.135, 1.53, 0.22], elbowR: [-0.35, -1, 0.35], elbowL: [0.7, -1, 0.2],
  wristR: [-0.7, 0.4, 0], wristL: [-0.1, 0.2, 0], curlL: [0.12, 0.12], curlR: [0.12, 0.12],
  footL: [0.13, ANKLE, -0.03], footR: [-0.13, ANKLE, 0.05],
};
const LOW: PosePatch = { ...SET, hips: [0, -0.06, -0.02], handR: [-0.13, 1.1, 0.27], handL: [0.14, 1.12, 0.28], wristR: [-0.2, 0.3, 0] };
/** Tir en suspension : impulsion, extension, fouetté du poignet, réception */
const SHOT: Clip = [
  [0, SET],
  [0.12, { ...SET, hips: [0, -0.02, 0], hipsRot: [0.02, 0, 0], spine: [0, 0, 0], handR: [-0.1, 1.68, 0.2], handL: [0.13, 1.69, 0.22], footRotL: [0.35, 0.1, 0], footRotR: [0.35, -0.1, 0], root: [0, 0, 0.03] }],
  [LEAVE, { ...SET, hips: [0, 0, 0.01], hipsRot: [-0.03, 0, 0], spine: [-0.05, 0, 0], handR: [-0.09, 1.88, 0.25], handL: [0.15, 1.8, 0.2], wristR: [0.3, 0.4, 0], footRotL: [0.7, 0.1, 0], footRotR: [0.7, -0.1, 0], root: [0, 0, 0.2] }],
  [0.42, { ...SET, hips: [0, 0, 0.01], hipsRot: [-0.02, 0, 0], spine: [-0.03, 0, 0], handR: [-0.1, 1.86, 0.3], handL: [0.22, 1.62, 0.2], wristR: [1.15, 0.4, 0], footRotL: [0.5, 0.1, 0], footRotR: [0.5, -0.1, 0], root: [0, 0, 0.13] }],
  [0.56, { ...SET, hips: [0, -0.1, -0.03], spine: [0.06, 0, 0], handR: [-0.12, 1.8, 0.3], handL: [0.25, 1.4, 0.2], wristR: [1.15, 0.4, 0], footRotL: [0, 0.15, 0], footRotR: [0, -0.15, 0], root: [0, 0, 0] }],
  [1, { ...SET, hips: [0, -0.01, 0], hipsRot: [0, 0, 0], spine: [0, 0, 0], handR: [-0.2, 1.45, 0.34], handL: [0.27, 1.0, 0.12], wristR: [1, 0.3, 0], root: [0, 0, 0] }],
];

export function buildHoops(scene: THREE.Scene, room: RoomGeom, o: GameOptions, track: Track): MiniGame {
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
  const gaze = new THREE.Vector3();

  const powerOf = (t: number) => 1 - Math.abs(1 - ((t / 1.15) % 2)); // monte puis redescend
  /** Vitesse qui fait passer le ballon au centre du cercle depuis la position actuelle */
  const idealSpeed = () => {
    const d = Math.hypot(from.x, from.z - RIM_Z);
    const h = HOOP_Y - from.y;
    return Math.sqrt((G * d * d) / (2 * Math.cos(ANGLE) ** 2 * (d * Math.tan(ANGLE) - h)));
  };
  const barY = (power: number) => (power - 0.5) * BAR_H;

  // Le personnage de la visite tient le ballon
  const field = fieldFrame(root);
  const hero = o.hero;
  const spot = field.at(o.compact ? 0.7 : 1.05, 2.75).clone();
  const stand = new THREE.Vector3();
  const palm = new THREE.Vector3();
  let placed = false;
  let left = true; // ballon parti
  let held = false;
  let bounce = 0;
  const yawTo = () => Math.atan2(-stand.x, RIM_Z - stand.z);
  /** Point du corps du personnage (repère du terrain) */
  const ofHero = (x: number, y: number, z: number, out: THREE.Vector3) => {
    const s = Math.sin(hero.yaw);
    const c = Math.cos(hero.yaw);
    return root.worldToLocal(out.set(hero.pos.x + x * c + z * s, y, hero.pos.z - x * s + z * c));
  };
  /** Dribble de la main droite : la main suit le ballon en haut de sa course */
  const dribble = (dt: number) => {
    bounce = (bounce + dt / 0.62) % 1;
    const w = 1 - Math.abs(2 * bounce - 1); // 0 en haut, 1 au sol
    const y = BALL_R + 0.02 + 0.68 * (1 - w * w);
    ofHero(-0.33, y, 0.34, palm);
    if (held && ball.position.distanceTo(palm) > 0.35) ball.position.lerp(palm, 1 - Math.exp(-14 * dt));
    else ball.position.copy(palm);
    ball.rotation.x += dt * 4;
    const hand = Math.max(y + 0.13, 0.84);
    hero.overlay = { handR: [-0.31, hand, 0.27], elbowR: [-0.6, 0, -1], wristR: [-0.9, 0.9, 0], curlR: [0.15, 0.15], handL: [0.31, 0.98, 0.16], hips: [0, -0.05, 0], spine: [0.1, 0, 0] };
  };

  const reset = () => {
    const [x, z] = SPOTS[state.outcomes.length % SPOTS.length];
    from.set(x, RELEASE_Y, z);
    const d = Math.hypot(x, z - RIM_Z);
    stand.set(x + (x / d) * RELEASE_Z, 0, z + ((z - RIM_Z) / d) * RELEASE_Z);
    placed = false;
    left = false;
    held = true;
    hero.pose(null, 0.35);
    ball.rotation.set(0.3, 0.5, 0.2);
    vel.set(0, 0, 0);
    charge = null;
    clock = 0;
    scored = false;
    const on = state.mode === "hoops";
    gauge.visible = reticle.visible = false;
    gauge.position.set(x + (o.compact ? 0.48 : 0.62), 1.55, z);
    zone.position.y = barY((idealSpeed() - V_MIN) / (V_MAX - V_MIN));
    cursor.position.y = barY(0);
    if (!on) {
      ball.position.set(0.45, BALL_R + 0.02, 2.5); // au repos sur le parquet
      hero.overlay = null;
      held = false;
    }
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
    spot,
    start: () => {
      aimX = 0;
      hero.gesture(null);
      set({ mode: "hoops", phase: "ready", outcomes: [] });
      reset();
    },
    stop: () => {
      if (state.mode === "idle") return;
      set(GAME_IDLE);
      hero.gesture(null);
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
      if (state.mode === "hoops" && state.phase === "ready" && placed && charge === null) {
        charge = 0;
        hero.overlay = null;
      }
    },
    release: () => {
      if (charge === null || state.phase !== "ready") return;
      let speed = V_MIN + (V_MAX - V_MIN) * powerOf(charge);
      charge = null;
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
      hero.lookAt = placed && state.phase === "ready" ? root.localToWorld(gaze.set(0, HOOP_Y, RIM_Z)) : ball.getWorldPosition(gaze);
      clock += dt;
      const ready = state.phase === "ready";
      gauge.visible = reticle.visible = ready && placed;
      reticle.position.x = aimX;
      if (ready) {
        const w = root.localToWorld(gaze.copy(stand));
        if (hero.walkTo(w.x, w.z, field.yaw(yawTo()), 2.4, dt)) placed = true;
        if (charge !== null) {
          charge += dt;
          cursor.position.y = barY(powerOf(charge));
          const k = clamp(charge / 0.32, 0, 1);
          const e = k * k * (3 - 2 * k);
          hero.pose(poseWith(sampleClip([[0, LOW], [1, SET]], e)), 0.16);
          ofHero(0.01, 1.2 + 0.42 * e, 0.36 - 0.05 * e, palm);
          ball.position.lerp(palm, 1 - Math.exp(-22 * dt));
        } else dribble(dt);
      } else if (!left) {
        // Extension du tir : le ballon monte avec les mains et part au sommet
        const u = clamp(clock / LEAVE, 0, 1);
        hero.pose(poseWith(sampleClip(SHOT, clock)), 0.06);
        ofHero(0.01, 1.62, 0.31, palm);
        ball.position.lerpVectors(palm, from, u * u * (1.5 - 0.5 * u));
        if (u >= 1) {
          left = true;
          held = false;
          clock = 0;
          ball.position.copy(from); // la hauteur qui a servi à calculer la zone verte
        }
      } else {
        hero.pose(state.phase === "flight" && clock + LEAVE < 1 ? poseWith(sampleClip(SHOT, clock + LEAVE)) : null, 0.3);
        for (let i = 0; i < 6; i++) physics(dt / 6);
        const fell = ball.position.y < HOOP_Y - 0.5 && vel.y < 0;
        if (state.phase === "flight" && (scored || (fell && clock > 0.5) || clock > 4)) {
          clock = 0;
          const outcome: GameOutcome = scored ? "goal" : "miss";
          set({ phase: "result", outcomes: [...state.outcomes, outcome] });
          hero.pose(null, 0.25);
          hero.gesture(scored ? "cheer" : "sorry", 1.1);
        } else if (state.phase === "result" && clock > 1.3) {
          if (state.outcomes.length >= SHOTS) {
            set({ phase: "over" });
            if (state.outcomes.filter((x) => x === "goal").length >= 3) hero.gesture("cheer", 2.5);
          }
          else {
            set({ phase: "ready" });
            reset();
          }
        }
      }
      swish = Math.max(0, swish - dt * 1.6);
      net.scale.set(1 + 0.12 * Math.sin(swish * 18) * swish, 1 + 0.25 * Math.sin(swish * 14) * swish, 1 + 0.12 * Math.sin(swish * 18) * swish);
      shadow.position.set(ball.position.x, 0.03, ball.position.z);
      hero.update(dt);
      return true;
    },
  };
}

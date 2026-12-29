// Mini-jeu de penaltys dans le salon : une petite pelouse, un but, et deux rôles au choix.
// Repère local : ligne de but en z = 0, le terrain s'étend vers +z, x latéral, y vers le haut.
import * as THREE from "three";
import { createActor, poseWith, sampleClip, type Actor, type Clip, type PosePatch } from "./actor";
import { ANKLE, type AvatarLook } from "./avatar";
import { GAME_IDLE, SHOTS, fieldFrame, type GameOptions, type GameOutcome, type GameState, type MiniGame } from "./games";
import { GAME_GOAL_X, gameCenterZ, type RoomGeom } from "./world";

type Track = <T extends { dispose: () => void }>(o: T) => T;

const GOAL_HW = 1.6;
const GOAL_H = 2.05;
const GOAL_D = 0.85;
const BALL_R = 0.11;
const SPOT_Z = 2.4;
const LAWN_HW = 2.3;
const LAWN_Z1 = 4.1;
const REACH = 1.9; // pieds → gants du gardien, bras tendus
const RUN = 0.72; // course d'élan (s)
const KEEPER_Z = 0.04;
const START: [number, number] = [-0.85, SPOT_Z + 1.35];
const PLANT: [number, number] = [-0.11, SPOT_Z + 0.33];

const RIVAL: AvatarLook = { model: "rival", signature: false, gloves: "#e9e9e6" };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.75;

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, track: Track) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = track(new THREE.CanvasTexture(c));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Frappe du droit : armé, contact en t = 0, accompagnement */
const KICK: Clip = [
  [-0.18, { footR: [-0.13, 0.4, -0.42], footRotR: [1.05, -0.1, 0], footL: [0.1, ANKLE, 0.16], hips: [0.02, -0.06, 0], hipsRot: [-0.06, -0.3, 0], spine: [-0.08, 0.4, 0], handL: [0.52, 1.2, 0.3], handR: [-0.42, 1.0, -0.32] }],
  [0, { footR: [-0.11, 0.13, 0.22], footRotR: [0.3, -0.15, 0], footL: [0.1, ANKLE, 0], hips: [0.03, -0.07, 0.03], hipsRot: [0.06, 0.18, 0], spine: [0.16, -0.12, 0], handL: [0.54, 1.12, -0.08], handR: [-0.5, 1.12, 0.16] }],
  [0.16, { footR: [-0.03, 0.56, 0.6], footRotR: [-0.45, 0, 0], footL: [0.1, ANKLE + 0.03, -0.1], hips: [0.02, -0.02, 0.05], hipsRot: [-0.02, 0.32, 0], spine: [0.12, -0.4, 0], handL: [0.5, 1.15, -0.28], handR: [-0.46, 1.2, 0.32] }],
  [0.4, { footR: [-0.05, 0.42, 0.46], footRotR: [-0.1, 0, 0], footL: [0.1, ANKLE, -0.06], hips: [0.02, -0.03, 0.03], hipsRot: [0, 0.16, 0], spine: [0.06, -0.18, 0], handL: [0.42, 1.0, -0.1], handR: [-0.4, 1.02, 0.15] }],
  [0.7, { footR: [-0.12, ANKLE, 0.12], footRotR: [0, -0.2, 0], footL: [0.11, ANKLE, -0.04], hips: [0, -0.01, 0], hipsRot: [0, 0, 0], spine: [0, 0, 0], handL: [0.28, 0.88, 0.05], handR: [-0.28, 0.88, 0.05] }],
];

/** Gardien sur ses appuis ; x : position latérale, qui fait avancer les petits pas chassés */
const guard = (t: number, x: number): PosePatch => {
  const bob = Math.abs(Math.sin(t * 4.6));
  const s = Math.sin(x * 13);
  return {
    hips: [0, -0.15 + 0.02 * bob, -0.06],
    hipsRot: [0.12, 0, 0],
    spine: [0.26, 0, 0],
    head: [-0.3, 0, 0],
    handL: [0.44, 1.0 + 0.02 * bob, 0.3],
    handR: [-0.44, 1.0 + 0.02 * bob, 0.3],
    elbowL: [0.7, -0.6, -0.6],
    elbowR: [-0.7, -0.6, -0.6],
    wristL: [0.1, -1.2, 0],
    wristR: [0.1, 1.2, 0],
    curlL: [0.12, 0.12],
    curlR: [0.12, 0.12],
    footL: [0.25, ANKLE + 0.045 * Math.max(0, s), 0.02],
    footR: [-0.25, ANKLE + 0.045 * Math.max(0, -s), 0.02],
    footRotL: [0.06, 0.35, 0],
    footRotR: [0.06, -0.35, 0],
  };
};

export function buildPenalty(
  scene: THREE.Scene,
  room: RoomGeom,
  o: GameOptions,
  track: Track
): MiniGame {
  const opp = room.side === "left" ? 1 : -1;
  const root = new THREE.Group();
  root.position.set(opp * GAME_GOAL_X, 0, gameCenterZ(room));
  root.rotation.y = -opp * (Math.PI / 2);
  scene.add(root);
  root.updateMatrixWorld(true);

  const std = (color: string, roughness = 0.8) => track(new THREE.MeshStandardMaterial({ color, roughness }));
  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  // ── Pelouse : bandes tondues, lignes blanches, brins d'herbe ───────────────
  const z0 = -0.95;
  const lawnL = LAWN_Z1 - z0;
  const lawnTex = canvasTexture(
    512,
    560,
    (g) => {
      for (let i = 0; i < 7; i++) {
        g.fillStyle = i % 2 ? "#3f8a36" : "#357a2e";
        g.fillRect(0, i * 80, 512, 80);
      }
      for (let i = 0; i < 9000; i++) {
        g.fillStyle = Math.random() < 0.5 ? "rgba(20,60,15,0.22)" : "rgba(150,205,100,0.16)";
        g.fillRect(Math.random() * 512, Math.random() * 560, 1.5, 4);
      }
      const X = (x: number) => ((x + LAWN_HW) / (2 * LAWN_HW)) * 512;
      const Z = (z: number) => ((z - z0) / lawnL) * 560;
      g.strokeStyle = g.fillStyle = "rgba(255,255,255,0.92)";
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(0, Z(0));
      g.lineTo(512, Z(0));
      g.moveTo(X(-2.05), Z(0));
      g.lineTo(X(-2.05), Z(1.5));
      g.lineTo(X(2.05), Z(1.5));
      g.lineTo(X(2.05), Z(0));
      g.stroke();
      g.beginPath();
      g.arc(X(0), Z(SPOT_Z), 9, 0, Math.PI * 2);
      g.fill();
    },
    track
  );
  const lawn = add(root, track(new THREE.PlaneGeometry(2 * LAWN_HW, lawnL)), track(new THREE.MeshStandardMaterial({ map: lawnTex, roughness: 1 })), 0, 0.02, (z0 + LAWN_Z1) / 2);
  lawn.rotation.x = -Math.PI / 2;
  // Bordure en bois de la pelouse
  const wood = std("#8a5f3f", 0.6);
  [-1, 1].forEach((s) => add(root, track(new THREE.BoxGeometry(0.07, 0.07, lawnL)), wood, s * (LAWN_HW + 0.035), 0.035, (z0 + LAWN_Z1) / 2));
  add(root, track(new THREE.BoxGeometry(2 * LAWN_HW + 0.14, 0.07, 0.07)), wood, 0, 0.035, LAWN_Z1 + 0.035);
  const bladeGeo = track(new THREE.BufferGeometry());
  bladeGeo.setAttribute("position", new THREE.Float32BufferAttribute([-0.006, 0, 0, 0.006, 0, 0, 0.003, 0.05, 0.012], 3));
  bladeGeo.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  const nBlades = o.compact ? 5000 : 14000;
  const blades = track(new THREE.InstancedMesh(bladeGeo, track(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 })), nBlades));
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  for (let i = 0; i < nBlades; i++) {
    const x = (Math.random() * 2 - 1) * LAWN_HW;
    const z = z0 + Math.random() * lawnL;
    dummy.position.set(x, 0.02, z);
    dummy.rotation.set((Math.random() - 0.5) * 0.6, Math.random() * Math.PI * 2, 0);
    dummy.scale.setScalar(0.6 + Math.random() * 0.7);
    dummy.updateMatrix();
    blades.setMatrixAt(i, dummy.matrix);
    const line = Math.abs(z) < 0.035 || (Math.abs(z - 1.5) < 0.035 && Math.abs(x) < 2.05) || (Math.abs(Math.abs(x) - 2.05) < 0.035 && z > 0 && z < 1.5) || Math.hypot(x, z - SPOT_Z) < 0.08;
    blades.setColorAt(i, line ? col.set("#f2f5ee") : col.setHSL(0.29 + Math.random() * 0.03, 0.45, 0.28 + Math.random() * 0.12));
  }
  root.add(blades);

  // ── But : poteaux et filet ─────────────────────────────────────────────────
  const white = std("#f5f5f5", 0.35);
  const bar = (len: number, r = 0.045) => track(new THREE.CylinderGeometry(r, r, len, 14));
  [-1, 1].forEach((s) => add(root, bar(GOAL_H + 0.045), white, s * (GOAL_HW + 0.045), (GOAL_H + 0.045) / 2, 0));
  add(root, bar(2 * GOAL_HW + 0.18), white, 0, GOAL_H + 0.045, 0).rotation.z = Math.PI / 2;
  const net = (w: number, h: number) => {
    const tex = canvasTexture(
      64,
      64,
      (g) => {
        g.strokeStyle = "rgba(255,255,255,0.85)";
        g.lineWidth = 5;
        g.strokeRect(0, 0, 64, 64);
      },
      track
    );
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(w / 0.13, h / 0.13);
    return new THREE.Mesh(track(new THREE.PlaneGeometry(w, h)), track(new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false })));
  };
  const backNet = net(2 * GOAL_HW, GOAL_H);
  backNet.position.set(0, GOAL_H / 2, -GOAL_D);
  const topNet = net(2 * GOAL_HW, GOAL_D);
  topNet.rotation.x = Math.PI / 2;
  topNet.position.set(0, GOAL_H, -GOAL_D / 2);
  root.add(backNet, topNet);
  [-1, 1].forEach((s) => {
    const side = net(GOAL_D, GOAL_H);
    side.rotation.y = Math.PI / 2;
    side.position.set(s * GOAL_HW, GOAL_H / 2, -GOAL_D / 2);
    root.add(side);
  });

  // ── Ballon : cuir blanc, pastilles sombres ─────────────────────────────────
  const ball = new THREE.Group();
  add(ball, track(new THREE.SphereGeometry(BALL_R, 28, 20)), std("#f7f7f4", 0.4), 0, 0, 0);
  const patchGeo = track(new THREE.CircleGeometry(BALL_R * 0.36, 5));
  const patchMat = std("#1c1c1f", 0.5);
  const phi = (1 + Math.sqrt(5)) / 2;
  [-1, 1].forEach((a) =>
    [-phi, phi].forEach((b) =>
      [
        [0, a, b],
        [a, b, 0],
        [b, 0, a],
      ].forEach(([x, y, z]) => {
        const n = new THREE.Vector3(x, y, z).normalize();
        const patch = add(ball, patchGeo, patchMat, 0, 0, 0);
        patch.position.copy(n).multiplyScalar(BALL_R * 0.965);
        patch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
        patch.position.addScaledVector(n, BALL_R * 0.045);
      })
    )
  );
  root.add(ball);
  const ballShadow = add(root, track(new THREE.CircleGeometry(BALL_R * 1.1, 20)), track(new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.35, depthWrite: false })), 0, 0.045, SPOT_Z);
  ballShadow.rotation.x = -Math.PI / 2;

  // Viseur du tireur
  const reticle = new THREE.Group();
  const retMat = track(new THREE.MeshBasicMaterial({ color: o.accent, transparent: true, opacity: 0.95, depthTest: false, side: THREE.DoubleSide }));
  const ring = add(reticle, track(new THREE.RingGeometry(0.1, 0.125, 36)), retMat, 0, 0, 0);
  const dot = add(reticle, track(new THREE.CircleGeometry(0.022, 18)), retMat, 0, 0, 0);
  ring.renderOrder = dot.renderOrder = 10;
  reticle.visible = false;
  root.add(reticle);

  // ── Joueurs : le personnage de la visite et un adversaire ─────────────────
  const field = fieldFrame(root);
  const hero = o.hero;
  const rival = createActor(scene, RIVAL, track, o.still);
  rival.avatar.gloves(true);
  const goalLine = field.at(0, KEEPER_Z);
  rival.teleport(goalLine.x, goalLine.z, field.yaw(0));
  const put = (a: Actor, x: number, z: number) => {
    const w = field.at(x, z);
    a.pos.x = w.x;
    a.pos.z = w.z;
  };
  const go = (a: Actor, x: number, z: number, yaw: number, speed: number, dt: number) => {
    const w = field.at(x, z);
    return a.walkTo(w.x, w.z, field.yaw(yaw), speed, dt);
  };
  const localX = (a: Actor) => root.worldToLocal(tmp.copy(a.pos)).x;

  // ── Règles et animation ────────────────────────────────────────────────────
  let state = GAME_IDLE;
  const set = (patch: Partial<GameState>) => {
    state = { ...state, ...patch };
    o.onChange(state);
  };
  const aimAt = new THREE.Vector3(0, 0.9, 0);
  const hands = new THREE.Vector3(0, 1, 0); // gants du gardien dirigé par le joueur
  const target = new THREE.Vector3();
  const vel = new THREE.Vector3();
  let clock = 0; // temps écoulé dans la phase
  let life = 0;
  let flight = 0.6;
  let struck = false;
  let placed = false; // les deux joueurs sont en place
  let verdict: GameOutcome = "goal";
  let wait = 1.4;
  let keeperX = 0;
  const shot = { x: 0, z: 0 }; // départ de la course d'élan
  const dive = { x: 0, y: 1, k: 0 };
  const plane = new THREE.Plane();
  const tmp = new THREE.Vector3();
  const { at: spotAt } = field;
  const spot = spotAt(o.compact ? 0.75 : 1.05, SPOT_Z + 0.35).clone();
  const keeper = () => (state.mode === "keep" ? hero : rival);
  const striker = () => (state.mode === "keep" ? rival : hero);

  const resetBall = () => {
    ball.position.set(0, BALL_R + 0.03, SPOT_Z);
    ball.rotation.set(0.4, 0.3, 0);
  };
  const ready = () => {
    clock = 0;
    struck = false;
    placed = false;
    dive.k = 0;
    resetBall();
    keeper().pose(null, 0.3);
    striker().pose(null, 0.25);
    hands.set(keeperX, 1, 0);
  };
  resetBall();

  const placeAim = () => {
    if (state.mode === "shoot") aimAt.set(clamp(aimAt.x, -2.1, 2.1), clamp(aimAt.y, 0.12, 2.5), 0);
    else aimAt.set(clamp(aimAt.x, -GOAL_HW, GOAL_HW), clamp(aimAt.y, 0.15, GOAL_H), 0);
  };

  const launch = () => {
    clock = 0;
    struck = false;
    const w = root.worldToLocal(tmp.copy(striker().pos));
    shot.x = w.x;
    shot.z = w.z;
    if (state.mode === "shoot") {
      target.set(aimAt.x + gauss() * 0.05, Math.max(BALL_R + 0.03, aimAt.y + gauss() * 0.05), 0);
      flight = 0.62;
      const inside = Math.abs(target.x) < GOAL_HW - BALL_R * 0.7 && target.y < GOAL_H - BALL_R * 0.7;
      // Le gardien lit parfois le tir ; plus il est placé loin du centre, moins il est précis
      const reads = Math.random() < 0.58;
      const sd = 0.1 + 0.42 * Math.abs(target.x / GOAL_HW) + 0.18 * (target.y / GOAL_H);
      if (reads) {
        dive.x = target.x + gauss() * sd;
        dive.y = target.y + gauss() * sd;
      } else {
        dive.x = -Math.sign(target.x || Math.random() - 0.5) * (0.5 + Math.random() * 0.8);
        dive.y = 0.25 + Math.random() * 1.2;
      }
      dive.x = clamp(dive.x, -1.45, 1.45);
      dive.y = clamp(dive.y, 0.2, 1.9);
      verdict = !inside ? "miss" : Math.hypot(target.x - dive.x, target.y - dive.y) < 0.3 ? "save" : "goal";
      if (verdict === "save") {
        // Les gants finissent sur le ballon
        dive.x = target.x;
        dive.y = target.y;
      }
    } else {
      target.set((Math.random() * 2 - 1) * (GOAL_HW - 0.2), 0.2 + Math.random() * (GOAL_H - 0.4), 0);
      flight = 0.98 - 0.06 * state.outcomes.length; // de plus en plus rapide
    }
    set({ phase: "flight" });
  };

  const settle = () => {
    // Ballon sur la ligne : verdict, puis rebond ou filet
    const b = ball.position;
    if (state.mode === "keep") verdict = Math.hypot(b.x - hands.x, b.y - hands.y) < 0.34 ? "save" : "goal";
    const vz = SPOT_Z / flight;
    if (verdict === "save") vel.set(target.x * 0.8 + gauss() * 0.4, 1.0, vz * 0.42);
    else vel.set((target.x / flight) * 0.5, 0.2, -vz * 0.6);
    clock = 0;
    set({ phase: "result", outcomes: [...state.outcomes, verdict] });
  };

  const moveBall = (dt: number) => {
    vel.y -= 9.8 * dt;
    ball.position.addScaledVector(vel, dt);
    ball.rotation.x += vel.z * dt * 5;
    if (ball.position.y < BALL_R + 0.03) {
      ball.position.y = BALL_R + 0.03;
      vel.y = Math.abs(vel.y) * 0.45;
      vel.x *= 0.85;
      vel.z *= 0.85;
    }
    const back = verdict === "goal" ? -GOAL_D + BALL_R : z0 + BALL_R + 0.02; // filet ou mur
    if (ball.position.z < back) {
      ball.position.z = back;
      vel.z = verdict === "goal" ? 0.25 : Math.abs(vel.z) * 0.4;
      vel.x *= 0.4;
    }
    if (verdict === "goal") ball.position.x = clamp(ball.position.x, -GOAL_HW + BALL_R, GOAL_HW - BALL_R);
  };

  const smooth = (a: number, b: number, v: number) => {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

  /** Plongeon vers (dive.x, dive.y) : k = avancement, fall = retombée au sol (0 → 1) */
  const divePose = (a: Actor, k: number, fall: number) => {
    const dx = dive.x - keeperX;
    const side = Math.sign(dx) || 1;
    const far = smooth(0.28, 0.75, Math.abs(dx));
    const full = far * Math.max(Math.acos(Math.min(1, dive.y / REACH)), Math.abs(dx) * 0.6);
    // Corps moins tendu sur un ballon proche : les pieds ne partent pas à l'opposé
    const reach = clamp((Math.abs(dx) + 0.4) / Math.max(0.2, Math.sin(full)), 1.25, REACH);
    const lay = full * k + (far * 1.42 - full * k) * fall;
    const x = keeperX + (dx - side * far * reach * Math.sin(full)) * k * (0.35 + 0.65 * far);
    const y = far * Math.max(0, dive.y - reach * Math.cos(full)) * k * (1 - fall) + 0.13 * fall * far;
    const roll = -side * lay;
    put(a, x, KEEPER_Z);
    // Gants ramenés dans le repère du corps incliné
    const reachY = dive.y * (1 - fall) + 0.2 * fall * far + dive.y * fall * (1 - far);
    const hx = dive.x + side * 0.12 * fall * far - x;
    const hy = reachY - y;
    const c = Math.cos(roll);
    const s = Math.sin(roll);
    const gx = c * hx + s * hy;
    const gy = -s * hx + c * hy;
    const low = (1 - far) * smooth(0.9, 0.2, dive.y); // ballon au sol, devant lui : il s'accroupit
    const g = guard(life, 0);
    const p = poseWith(g, {
      root: [0, roll, y],
      hips: [0, -0.15 + 0.15 * far * k - 0.42 * low * k, -0.06 * (1 - far * k)],
      hipsRot: [0.12 * (1 - far * k) + 0.25 * low * k, 0, 0],
      spine: [0.26 * (1 - far * k) + 0.55 * low * k, 0, 0],
      head: [-0.25, 0, 0],
    });
    const mix = (from: number, to: number) => from + (to - from) * k;
    p.handL = [mix(0.44, gx + 0.1), mix(1, gy - 0.05), mix(0.3, 0.16 + 0.12 * low)];
    p.handR = [mix(-0.44, gx - 0.1), mix(1, gy - 0.05), mix(0.3, 0.16 + 0.12 * low)];
    // Jambes : celle du dessous pousse, l'autre se plie
    const lead = far * k;
    const under = side > 0 ? "footL" : "footR";
    const over = side > 0 ? "footR" : "footL";
    p[under] = [side * (0.25 - 0.13 * lead), ANKLE - 0.01 * lead, 0.02 - 0.1 * lead];
    p[over] = [-side * (0.25 - 0.1 * lead), ANKLE + 0.3 * lead, 0.02 + 0.16 * lead];
    a.pose(p, 0.12);
  };

  const animate = (dt: number) => {
    const k = keeper();
    const s = striker();
    k.lookAt = s.lookAt = ball.getWorldPosition(gaze);
    if (state.phase === "ready" || state.phase === "over") {
      // Gardien : se replace, puis suit la visée avant le tir
      const want = state.phase === "ready" && state.mode === "keep" ? clamp(aimAt.x * 0.55, -0.6, 0.6) : 0.12 * Math.sin(life * 1.3);
      const near = Math.abs(localX(k) - keeperX) < 0.5 && root.worldToLocal(tmp.copy(k.pos)).z < 0.5;
      if (state.phase === "over") {
        go(k, 0, 0.5, state.mode === "keep" ? 0 : 0, 2, dt);
        if (k === rival) k.pose(null, 0.3);
      } else if (!placed && !(near && go(k, keeperX, KEEPER_Z, 0, 2.6, dt))) {
        if (!near) go(k, keeperX, KEEPER_Z, 0, 2.6, dt);
      } else {
        keeperX += clamp(want - keeperX, -1.6 * dt, 1.6 * dt);
        put(k, keeperX, KEEPER_Z);
        k.yaw = field.yaw(0);
        k.pose(poseWith(guard(life, keeperX)), 0.25);
      }
    }
    if (state.phase === "ready") {
      const home = go(s, START[0], START[1], Math.PI - 0.45, 2.4, dt);
      const kz = root.worldToLocal(tmp.copy(k.pos)).z;
      if (home && kz < 0.12 && !placed) {
        placed = true;
        clock = 0;
      }
    } else if (state.phase === "flight") {
      const u = clamp(clock / RUN, 0, 1);
      if (clock < RUN) {
        // Course d'élan en courbe douce jusqu'au pied d'appui
        const e = u * u * (1.6 - 0.6 * u);
        const x = shot.x + (PLANT[0] - shot.x) * e;
        const z = shot.z + (PLANT[1] - shot.z) * e;
        put(s, x, z);
        const yaw = field.yaw(Math.PI - 0.45 * (1 - smooth(0.4, 1, u)));
        s.yaw += Math.atan2(Math.sin(yaw - s.yaw), Math.cos(yaw - s.yaw)) * (1 - Math.exp(-14 * dt));
      }
      if (clock > RUN - 0.18) s.pose(poseWith(sampleClip(KICK, clock - RUN)), 0.09);
    } else if (state.phase === "result") {
      const t = clock + flight;
      if (t < 0.75) s.pose(poseWith(sampleClip(KICK, t)), 0.1);
      else {
        s.pose(null, 0.3);
        // Il s'écarte : on voit le gardien
        if (state.mode === "keep") go(s, -1.75, SPOT_Z + 0.5, Math.PI - 0.6, 2.4, dt);
      }
    }
    // Plongeon, retombée, puis il se relève
    if (state.phase === "flight" && clock > RUN) {
      const t = clock - RUN;
      if (state.mode === "shoot") dive.k = smooth(0.06, flight * 0.96, t);
      else {
        dive.x = hands.x;
        dive.y = hands.y;
        dive.k = Math.min(1, dive.k + dt * 4.5);
      }
      divePose(k, dive.k, 0);
    } else if (state.phase === "result") {
      const rise = smooth(0.85, 1.35, clock);
      if (clock < 1.35) divePose(k, Math.max(dive.k * (1 - rise), 0), smooth(0, 0.4, clock) * (1 - rise));
      else k.pose(null, 0.35);
      if (rise > 0) keeperX = clamp(localX(k), -1, 1);
    }
  };
  const gaze = new THREE.Vector3();

  return {
    spot,
    playing: () => state.mode !== "idle",
    start: (mode) => {
      aimAt.set(0, 0.9, 0);
      wait = 1;
      keeperX = 0;
      hero.gesture(null);
      hero.pose(null);
      rival.pose(null);
      set({ mode, phase: "ready", outcomes: [] });
      hero.avatar.gloves(mode === "keep");
      rival.avatar.gloves(mode !== "keep");
      ready();
    },
    stop: () => {
      if (state.mode === "idle") return;
      set(GAME_IDLE);
      hero.pose(null, 0.3);
      hero.gesture(null);
      hero.avatar.gloves(false);
      rival.avatar.gloves(true);
      rival.pose(null, 0.3);
      keeperX = 0;
      reticle.visible = false;
      resetBall();
      ballShadow.position.set(0, 0.045, SPOT_Z);
      ballShadow.scale.setScalar(1.1);
    },
    aim: (ray) => {
      plane.setFromNormalAndCoplanarPoint(tmp.set(-opp, 0, 0), root.position);
      const hit = ray.intersectPlane(plane, new THREE.Vector3());
      if (!hit) return;
      root.worldToLocal(hit);
      aimAt.copy(hit);
      placeAim();
    },
    nudge: (dx, dy) => {
      aimAt.x += dx;
      aimAt.y += dy;
      placeAim();
    },
    press: () => undefined,
    release: () => {
      if (state.mode === "shoot" && state.phase === "ready" && placed && clock > 0.1) launch();
    },
    update: (dt, near) => {
      life += dt;
      if (state.mode === "idle") {
        // Au repos, l'adversaire garde son but pendant que le guide présente le jeu
        rival.group.visible = near;
        if (!near) return false;
        go(rival, 0, KEEPER_Z, 0, 2.4, dt);
        if (Math.abs(localX(rival)) < 0.1) rival.pose(poseWith(guard(life * 0.6, 0)), 0.4);
        rival.lookAt = hero.pos.clone().setY(1.6);
        rival.update(dt);
        return !o.still;
      }
      clock += dt;
      reticle.position.set(aimAt.x, aimAt.y, 0.02);
      reticle.visible = state.phase === "ready" && placed;
      if (state.mode === "keep") {
        // Les gants suivent le pointeur, à vitesse humaine
        tmp.copy(aimAt).sub(hands);
        const d = tmp.length();
        const max = 5.5 * dt;
        if (d > max) tmp.multiplyScalar(max / d);
        hands.add(tmp);
      }

      if (state.phase === "ready") {
        if (state.mode === "keep" && placed && clock >= wait) launch();
      } else if (state.phase === "flight" && clock > RUN) {
        const t = clamp((clock - RUN) / flight, 0, 1);
        if (!struck) {
          struck = true;
          if (state.mode === "keep") hands.set(keeperX, 1, 0);
        }
        const y0 = BALL_R + 0.03;
        ball.position.set(target.x * t, y0 + (target.y - y0) * t + 4 * 0.12 * t * (1 - t), SPOT_Z * (1 - t));
        ball.rotation.x -= dt * 16;
        if (t >= 0.93) settle();
      } else if (state.phase === "result") {
        moveBall(dt);
        const won = verdict === (state.mode === "keep" ? "save" : "goal");
        const from = state.mode === "keep" ? 1.4 : 0.35;
        if (clock > from && clock - dt <= from) hero.gesture(won ? "cheer" : "sorry", state.mode === "keep" ? 1.1 : 1.6);
        if (clock > (state.mode === "keep" ? 2.3 : 2)) {
          if (state.outcomes.length >= SHOTS) {
            set({ phase: "over" });
            const good = state.outcomes.filter((x) => x === (state.mode === "keep" ? "save" : "goal")).length;
            hero.pose(null, 0.3);
            if (good >= 3) hero.gesture("cheer", 2.5);
          } else {
            wait = 0.6 + Math.random() * 0.7;
            set({ phase: "ready" });
            ready();
          }
        }
      }
      animate(dt);
      hero.update(dt);
      rival.update(dt);
      const s = ball.position;
      ballShadow.position.set(s.x, 0.045, s.z);
      ballShadow.scale.setScalar(clamp(1.1 - s.y * 0.3, 0.4, 1.1));
      return true;
    },
  };
}

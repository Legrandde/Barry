// Mini-jeu de penaltys dans le salon : une petite pelouse, un but, et deux rôles au choix.
// Repère local : ligne de but en z = 0, le terrain s'étend vers +z, x latéral, y vers le haut.
import * as THREE from "three";
import { GAME_IDLE, SHOTS, type GameOutcome, type GameState, type MiniGame } from "./games";
import { GAME_GOAL_X, gameCenterZ, type RoomGeom } from "./world";

type Track = <T extends { dispose: () => void }>(o: T) => T;

const GOAL_HW = 1.5;
const GOAL_H = 1.7;
const GOAL_D = 0.85;
const BALL_R = 0.11;
const SPOT_Z = 2.4;
const LAWN_HW = 2.3;
const LAWN_Z1 = 4.1;
const REACH = 1.55; // pieds → gants du gardien, bras tendus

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

export function buildPenalty(
  scene: THREE.Scene,
  room: RoomGeom,
  o: { accent: string; compact: boolean; onChange: (s: GameState) => void },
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
  // Prolongement derrière le mur, visible seulement depuis la caméra du gardien
  const behind = add(root, track(new THREE.PlaneGeometry(14, 8)), std("#357a2e", 1), 0, 0.012, z0 - 4);
  behind.rotation.x = -Math.PI / 2;
  behind.visible = false;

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

  // ── Joueurs : silhouettes simples, membres articulés ───────────────────────
  const skin = std("#6b4430", 0.7);
  const dark = std("#1f1f24", 0.8);
  const cap = (r: number, l: number) => track(new THREE.CapsuleGeometry(r, l, 6, 14));
  const figure = (shirt: THREE.Material, shorts: THREE.Material, gloves: THREE.Material | null) => {
    const g = new THREE.Group();
    add(g, cap(0.135, 0.26), shirt, 0, 0.82, 0).scale.z = 0.72;
    add(g, cap(0.13, 0.08), shorts, 0, 0.6, 0).scale.z = 0.75;
    add(g, track(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 12)), skin, 0, 1.07, 0);
    add(g, track(new THREE.SphereGeometry(0.105, 20, 16)), skin, 0, 1.19, 0).scale.y = 1.15;
    add(g, track(new THREE.SphereGeometry(0.108, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.45)), dark, 0, 1.215, 0).scale.y = 1.1;
    const limb = (x: number, y: number, r: number, l: number, mat: THREE.Material, end: THREE.Material, endR: number, lower: THREE.Material) => {
      const j = new THREE.Group();
      j.position.set(x, y, 0);
      add(j, cap(r, l * 0.4), mat, 0, -l * 0.27, 0);
      add(j, cap(r * 0.85, l * 0.4), lower, 0, -l * 0.72, 0);
      const tip = add(j, track(new THREE.SphereGeometry(endR, 14, 12)), end, 0, -l, 0);
      g.add(j);
      return { j, tip };
    };
    const armL = limb(-0.19, 1.0, 0.048, 0.5, shirt, gloves ?? skin, gloves ? 0.075 : 0.05, gloves ? shirt : skin);
    const armR = limb(0.19, 1.0, 0.048, 0.5, shirt, gloves ?? skin, gloves ? 0.075 : 0.05, gloves ? shirt : skin);
    const legL = limb(-0.08, 0.56, 0.065, 0.5, skin, dark, 0.07, white);
    const legR = limb(0.08, 0.56, 0.065, 0.5, skin, dark, 0.07, white);
    [legL, legR].forEach(({ tip }) => {
      tip.scale.set(0.8, 0.7, 1.5);
      tip.position.z = 0.03;
    });
    root.add(g);
    return { g, armL: armL.j, armR: armR.j, legL: legL.j, legR: legR.j };
  };
  const gloveMat = std("#f4f4f4", 0.6);
  const keeper = figure(std(o.accent, 0.75), dark, gloveMat);
  const striker = figure(std("#2f6db3", 0.75), white, null);
  striker.g.rotation.y = Math.PI; // face au but
  striker.g.visible = false;

  // Gants du joueur gardien (vue depuis le but)
  const gloves = new THREE.Group();
  const gloveAccent = std(o.accent, 0.6);
  [-1, 1].forEach((s) => {
    const h = new THREE.Group();
    add(h, track(new THREE.SphereGeometry(0.1, 18, 14)), gloveMat, 0, 0, 0).scale.set(0.95, 1.05, 0.45);
    for (let f = 0; f < 4; f++) add(h, cap(0.024, 0.09), gloveMat, (f - 1.5) * 0.047, 0.13 - Math.abs(f - 1.5) * 0.012, 0);
    add(h, cap(0.026, 0.06), gloveMat, s * 0.1, 0.03, 0).rotation.z = -s * 0.8;
    add(h, track(new THREE.CylinderGeometry(0.065, 0.075, 0.09, 18)), gloveAccent, 0, -0.12, 0);
    h.position.x = -s * 0.13;
    h.rotation.z = s * 0.12;
    gloves.add(h);
  });
  gloves.visible = false;
  root.add(gloves);

  // Viseur du tireur
  const reticle = new THREE.Group();
  const retMat = track(new THREE.MeshBasicMaterial({ color: o.accent, transparent: true, opacity: 0.95, depthTest: false, side: THREE.DoubleSide }));
  const ring = add(reticle, track(new THREE.RingGeometry(0.1, 0.125, 36)), retMat, 0, 0, 0);
  const dot = add(reticle, track(new THREE.CircleGeometry(0.022, 18)), retMat, 0, 0, 0);
  ring.renderOrder = dot.renderOrder = 10;
  reticle.visible = false;
  root.add(reticle);

  // ── Règles et animation ────────────────────────────────────────────────────
  let state = GAME_IDLE;
  const set = (patch: Partial<GameState>) => {
    state = { ...state, ...patch };
    o.onChange(state);
  };
  const aimAt = new THREE.Vector3(0, 0.9, 0);
  const target = new THREE.Vector3();
  const vel = new THREE.Vector3();
  let clock = 0; // temps écoulé dans la phase
  let flight = 0.6;
  let crossed = false;
  let verdict: GameOutcome = "goal";
  let wait = 1.4;
  const dive = { x: 0, y: 0, angle: 0, side: 1, stand: true };
  const plane = new THREE.Plane();
  const tmp = new THREE.Vector3();

  const posture = (f: typeof keeper, arms: number, spread: number, stride: number) => {
    f.armL.rotation.set(0, 0, -arms);
    f.armR.rotation.set(0, 0, arms);
    f.legL.rotation.set(stride, 0, -spread);
    f.legR.rotation.set(-stride, 0, spread);
  };
  const resetScene = () => {
    clock = 0;
    crossed = false;
    ball.position.set(0, BALL_R + 0.03, SPOT_Z);
    ball.rotation.set(0.4, 0.3, 0);
    keeper.g.position.set(0, 0.02, 0.08);
    keeper.g.rotation.set(0, 0, 0);
    posture(keeper, 0.75, 0.22, 0);
    striker.g.position.set(-0.45, 0.02, 3.7);
    posture(striker, 0.2, 0.08, 0);
    const keep = state.mode === "keep";
    keeper.g.visible = !keep;
    striker.g.visible = keep;
    gloves.visible = keep;
    behind.visible = keep;
    backNet.visible = !keep;
    reticle.visible = state.mode === "shoot";
    ballShadow.position.set(0, 0.045, SPOT_Z);
  };
  resetScene();

  const placeAim = () => {
    if (state.mode === "shoot") aimAt.set(clamp(aimAt.x, -2, 2), clamp(aimAt.y, 0.12, 2.15), 0);
    else aimAt.set(clamp(aimAt.x, -GOAL_HW, GOAL_HW), clamp(aimAt.y, 0.15, GOAL_H), 0);
  };

  const launch = () => {
    clock = 0;
    crossed = false;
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
        dive.y = 0.25 + Math.random() * 1.1;
      }
      dive.x = clamp(dive.x, -1.35, 1.35);
      dive.y = clamp(dive.y, 0.2, 1.6);
      dive.side = Math.sign(dive.x) || 1;
      dive.stand = Math.abs(dive.x) < 0.32;
      dive.angle = dive.stand ? 0 : Math.max(Math.acos(Math.min(1, dive.y / REACH)), Math.abs(dive.x) * 0.55);
      const near = dive.stand ? Math.abs(target.x - dive.x) < 0.3 && target.y < 1.5 : Math.hypot(target.x - dive.x, target.y - dive.y) < 0.3;
      verdict = !inside ? "miss" : near ? "save" : "goal";
    } else {
      target.set((Math.random() * 2 - 1) * (GOAL_HW - 0.2), 0.2 + Math.random() * (GOAL_H - 0.4), 0);
      flight = 0.98 - 0.06 * state.outcomes.length; // de plus en plus rapide
    }
    set({ phase: "flight" });
  };

  const settle = () => {
    // Ballon sur la ligne : verdict, puis rebond ou filet
    crossed = true;
    if (state.mode === "keep") verdict = Math.hypot(target.x - gloves.position.x, target.y - gloves.position.y) < 0.33 ? "save" : "goal";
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
    if (state.mode !== "keep" || verdict === "goal") {
      if (ball.position.z < back) {
        ball.position.z = back;
        vel.z = verdict === "goal" ? 0.25 : Math.abs(vel.z) * 0.4;
        vel.x *= 0.4;
      }
    }
    if (verdict === "goal") ball.position.x = clamp(ball.position.x, -GOAL_HW + BALL_R, GOAL_HW - BALL_R);
  };

  return {
    playing: () => state.mode !== "idle",
    keeping: () => state.mode === "keep",
    start: (mode) => {
      aimAt.set(0, 0.9, 0);
      gloves.position.set(0, 0.9, 0);
      wait = 1.5;
      set({ mode, phase: "ready", outcomes: [] });
      resetScene();
    },
    stop: () => {
      if (state.mode === "idle") return;
      set(GAME_IDLE);
      resetScene();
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
      // Vu du but, la droite de l'écran est le -x local
      aimAt.x += state.mode === "keep" ? -dx : dx;
      aimAt.y += dy;
      placeAim();
    },
    press: () => undefined,
    release: () => {
      if (state.mode === "shoot" && state.phase === "ready" && clock > 0.25) launch();
    },
    update: (dt) => {
      if (state.mode === "idle") return false;
      clock += dt;
      reticle.position.set(aimAt.x, aimAt.y, 0.02);
      reticle.visible = state.mode === "shoot" && state.phase === "ready";
      if (state.mode === "keep") {
        // Les gants suivent le pointeur, à vitesse humaine
        tmp.copy(aimAt).sub(gloves.position);
        const d = tmp.length();
        const max = 5.5 * dt;
        if (d > max) tmp.multiplyScalar(max / d);
        gloves.position.add(tmp);
        gloves.rotation.z = -gloves.position.x * 0.35;
      }

      if (state.phase === "ready") {
        // Gardien sur ses appuis / course d'élan du tireur
        keeper.g.position.x = Math.sin(clock * 2.4) * 0.12;
        keeper.g.position.y = 0.02 + Math.abs(Math.sin(clock * 4.8)) * 0.02;
        if (state.mode === "keep") {
          const run = clamp((clock - (wait - 0.7)) / 0.7, 0, 1);
          striker.g.position.set(-0.45 + 0.33 * run, 0.02, 3.7 - 1.05 * run);
          posture(striker, 0.25, 0.05, run > 0 && run < 1 ? Math.sin(run * Math.PI * 4) * 0.7 : 0);
          if (clock >= wait) launch();
        }
      } else if (state.phase === "flight") {
        const t = clamp(clock / flight, 0, 1);
        const y0 = BALL_R + 0.03;
        ball.position.set(target.x * t, y0 + (target.y - y0) * t + 4 * 0.12 * t * (1 - t), SPOT_Z * (1 - t));
        ball.rotation.x -= dt * 16;
        if (state.mode === "keep") striker.legR.rotation.x = -1.1 * Math.sin(Math.min(1, t * 2.5) * Math.PI);
        if (t >= 1) settle();
      } else if (state.phase === "result") {
        moveBall(dt);
        if (clock > 1.5) {
          if (state.outcomes.length >= SHOTS) set({ phase: "over" });
          else {
            wait = 1.1 + Math.random() * 0.8;
            set({ phase: "ready" });
            resetScene();
          }
        }
      }

      // Plongeon : il commence juste après la frappe et tient jusqu'au tir suivant
      if (state.mode === "shoot" && (state.phase === "flight" || state.phase === "result")) {
        const u = crossed ? 1 : clamp((clock - 0.1) / (flight - 0.1), 0, 1);
        const k = 1 - (1 - u) ** 2;
        const a = dive.angle * k;
        const fall = crossed && !dive.stand ? clamp(clock / 0.45, 0, 1) ** 2 : 0;
        const up = REACH * Math.cos(dive.angle);
        const ox = dive.stand ? dive.x : dive.x - dive.side * REACH * Math.sin(dive.angle);
        const oy = dive.stand ? 0 : Math.max(0, dive.y - up) * k;
        const lay = a + (1.45 - a) * fall;
        keeper.g.position.set(ox * k, 0.02 + oy * (1 - fall) + 0.1 * fall, 0.08);
        keeper.g.rotation.z = -dive.side * lay;
        posture(keeper, dive.stand ? 0.75 - 0.3 * k : 0.75 + 2.25 * k, 0.22, 0);
      }
      const s = ball.position;
      ballShadow.position.set(s.x, 0.045, s.z);
      ballShadow.scale.setScalar(clamp(1.1 - s.y * 0.3, 0.4, 1.1));
      return state.phase !== "over";
    },
  };
}

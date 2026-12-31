// Monde 3D de la visite : plan des salles, construction de la scène et trajet de la caméra.
// Le bâtiment est une enfilade de salles le long de l'axe -Z ; chaque salle expose une section
// du portfolio (panneau HTML posé sur un mur) et la galerie accroche les projets au mur droit.
import * as THREE from "three";

/** Bureau final : distance entre le mur du fond et le fauteuil */
export const OFFICE_CHAIR = 0.8;

export type RoomKey = "hero" | "about" | "services" | "skills" | "projects" | "parcours" | "formation" | "testimonials" | "contact";

export type GameKind = "penalty" | "hoops";

/** Arrêt de la visite : une salle, ou un projet précis dans la galerie. */
export interface TourStop {
  room: RoomKey;
  /** Index du projet (galerie uniquement) ; absent pour le panneau de la salle */
  project?: number;
  /** Terrain de jeu de la salle */
  game?: GameKind;
}

export interface RoomGeom {
  key: RoomKey;
  /** Entrée (z0) et fond (z1) de la salle ; z1 < z0 */
  z0: number;
  z1: number;
  /** Mur portant le panneau principal */
  side: "left" | "right" | "front";
  /** Porte dans la cloison du fond (null : mur plein, dernière salle) */
  doorX: number | null;
  panelCenter: THREE.Vector3;
  panelNormal: THREE.Vector3;
}

export interface FrameGeom {
  project: number;
  center: THREE.Vector3;
  normal: THREE.Vector3;
}

export interface Layout {
  rooms: RoomGeom[];
  frames: FrameGeom[];
  length: number;
}

// ── Dimensions (mètres) ───────────────────────────────────────────────────────
export const HALF_W = 5;
export const H = 4.4;
export const EYE = 1.7;
export const PANEL_Y = 2.05;
export const M_PER_PX = 0.005;
export const DOOR_W = 2.2;
export const DOOR_H = 3.05;
export const FRAME_W = 2.6;
export const FRAME_H = 1.62;
export const FRAME_Y = 2.4;
const ROOM_L = 11;
const HERO_L = 14;
const HERO_DOOR_X = 0;
/** Hauteur du panneau du bureau final (au-dessus du bureau) */
const OFFICE_PANEL_Y = 2.85;

/** Caméra du hall : au centre du couloir, regard vers la porte du fond (composition « affiche »). */
export function heroCamera(z0: number, compact: boolean): Pose {
  return { pos: new THREE.Vector3(0, compact ? 1.85 : 2.0, z0 - (compact ? 0.3 : 0.6)), dir: new THREE.Vector3(0, 0, -1) };
}
const FRAME_STEP = 3.6;

export function buildLayout(rooms: RoomKey[], projectCount: number, compact = false): Layout {
  const out: RoomGeom[] = [];
  const frames: FrameGeom[] = [];
  let z = 0;
  let sideToggle = 0;
  rooms.forEach((key, i) => {
    const last = i === rooms.length - 1;
    const isProjects = key === "projects";
    const length = key === "hero" ? HERO_L : isProjects ? Math.max(ROOM_L, 7 + Math.max(0, projectCount - 1) * FRAME_STEP) : ROOM_L;
    const z0 = z;
    const z1 = z - length;
    const doorX = last ? null : key === "hero" ? HERO_DOOR_X : 0;
    let side: RoomGeom["side"];
    if (key === "hero" || (key === "contact" && last)) side = "front";
    else if (isProjects) side = "right"; // les cadres occupent le mur gauche
    else side = sideToggle++ % 2 === 0 ? "left" : "right";

    let panelCenter: THREE.Vector3;
    let panelNormal: THREE.Vector3;
    if (key === "hero") {
      // Carte compacte posée de biais à gauche, tournée vers la caméra (au centre sur téléphone)
      if (compact) {
        panelCenter = new THREE.Vector3(0, 1.1, z0 - 2.6);
        panelNormal = new THREE.Vector3(0, 0.35, 1).normalize();
      } else {
        panelCenter = new THREE.Vector3(-1.2, 1.4, z0 - 3.4);
        panelNormal = new THREE.Vector3(1.2, 0.35, 2.8).normalize();
      }
    } else if (side === "front") {
      // Sur la cloison du fond, à gauche de la porte s'il y en a une
      const x = doorX === null ? 0 : (-HALF_W + (doorX - DOOR_W / 2)) / 2;
      // Bureau final : l'affiche « Commencer » est accrochée haut, au-dessus du bureau
      panelCenter = new THREE.Vector3(x, doorX === null ? OFFICE_PANEL_Y : PANEL_Y, z1 + 0.03);
      panelNormal = new THREE.Vector3(0, 0, 1);
    } else {
      const sign = side === "left" ? -1 : 1;
      const pz = isProjects ? z0 - 4 : (z0 + z1) / 2;
      panelCenter = new THREE.Vector3(sign * (HALF_W - 0.03), PANEL_Y, pz);
      panelNormal = new THREE.Vector3(-sign, 0, 0);
    }
    if (isProjects) {
      for (let k = 0; k < projectCount; k++) {
        // Mur gauche : en avançant, le projet suivant arrive par la droite de l'écran
        frames.push({ project: k, center: new THREE.Vector3(-(HALF_W - 0.04), FRAME_Y, z0 - 3 - k * FRAME_STEP), normal: new THREE.Vector3(1, 0, 0) });
      }
    }
    out.push({ key, z0, z1, side, doorX, panelCenter, panelNormal });
    z = z1;
  });
  return { rooms: out, frames, length: -z };
}

// ── Trajet de la caméra ───────────────────────────────────────────────────────
export interface Pose {
  pos: THREE.Vector3;
  dir: THREE.Vector3;
}

/** Salon de la visite : la salle au canapé, qui accueille la pelouse de penaltys. */
export const salonOf = (rooms: RoomKey[]): RoomKey | undefined => (["parcours", "testimonials", "about"] as RoomKey[]).find((r) => rooms.includes(r));
/** Salle du panier de basket (jamais le salon) */
export const hoopsRoomOf = (rooms: RoomKey[]): RoomKey | undefined => (["formation", "skills", "services"] as RoomKey[]).find((r) => rooms.includes(r));
export const HOOP_Y = 2.6;
/** Ligne de but : distance à l'axe du bâtiment, et position le long de la salle */
export const GAME_GOAL_X = 4;
export const gameCenterZ = (room: RoomGeom) => (room.z0 + room.z1) / 2 - 1.2;

/** Caméra du basket : derrière le tireur, le panier dans le haut de l'image. */
export function hoopsPose(room: RoomGeom): Pose {
  const opp = room.side === "left" ? 1 : -1;
  return { pos: new THREE.Vector3(opp * (HALF_W - 7.6), 2.15, gameCenterZ(room)), dir: new THREE.Vector3(opp, -0.03, 0).normalize() };
}

/** Caméra des penaltys, façon jeu vidéo : derrière le tireur et au-dessus de lui, face au but. */
export function gamePose(room: RoomGeom, vp: Viewport): Pose {
  const opp = room.side === "left" ? 1 : -1;
  const tanH = Math.tan(THREE.MathUtils.degToRad(vp.fov / 2)) * (vp.width / vp.height);
  const fit = 1.75 / tanH;
  return { pos: new THREE.Vector3(opp * (GAME_GOAL_X - Math.min(8.6, Math.max(7.2, fit))), 2.35, gameCenterZ(room)), dir: new THREE.Vector3(opp, -0.17, 0).normalize() };
}

export interface Viewport {
  width: number;
  height: number;
  fov: number;
  /** Bandeaux d'interface en haut et en bas (px) */
  top: number;
  bottom: number;
  /** Part de la largeur occupée par le panneau à l'arrêt */
  fill: number;
}

/** Distance à laquelle un objet (largeur × hauteur en mètres) tient dans la zone utile de l'écran. */
export function fitDistance(w: number, h: number, vp: Viewport): number {
  const tanV = Math.tan(THREE.MathUtils.degToRad(vp.fov / 2));
  const tanH = tanV * (vp.width / vp.height);
  const usable = Math.max(0.3, (vp.height - vp.top - vp.bottom) / vp.height);
  return Math.max(w / (2 * tanH * vp.fill), h / (2 * tanV * usable * 0.94));
}

/**
 * Pose devant un objet mural, vue légèrement de biais (le mur fuit en perspective, on sent la pièce),
 * et décalée vers le bas pour laisser la place aux bandeaux d'interface.
 */
function facing(center: THREE.Vector3, normal: THREE.Vector3, d: number, vp: Viewport, angle = 0.2): Pose {
  const tanV = Math.tan(THREE.MathUtils.degToRad(vp.fov / 2));
  const visH = 2 * d * tanV;
  const shift = ((vp.bottom - vp.top) / 2 / vp.height) * visH;
  // Côté de l'entrée pour les murs latéraux, côté de la porte pour les cloisons
  const tangent = Math.abs(normal.z) > 0.5 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
  const pos = center.clone().addScaledVector(normal, d * Math.cos(angle)).addScaledVector(tangent, d * Math.sin(angle));
  pos.y = center.y - shift;
  const dir = new THREE.Vector3(center.x - pos.x, 0, center.z - pos.z).normalize();
  return { pos, dir };
}

export interface PanelSize {
  /** Largeur et hauteur maximale du panneau, en mètres */
  w: number;
  h: number;
}

export function stopPoses(layout: Layout, stops: TourStop[], vp: Viewport, panel: (room: RoomKey) => PanelSize): Pose[] {
  return stops.map((stop) => {
    const room = layout.rooms.find((r) => r.key === stop.room)!;
    if (stop.game === "hoops") return hoopsPose(room);
    if (stop.game) return gamePose(room, vp);
    if (stop.room === "hero") return heroCamera(room.z0, vp.width < 820 || vp.width < vp.height);
    if (room.side === "front" && room.doorX === null) {
      // Bureau final : on se tient devant le bureau, l'affiche au-dessus, le tout dans le cadre
      const compact = vp.width < 820 || vp.width < vp.height;
      return { pos: new THREE.Vector3(0, 1.75, room.z1 + (compact ? 5.4 : 5.2)), dir: new THREE.Vector3(0, compact ? 0.04 : 0.02, -1).normalize() };
    }
    const maxD = room.side === "front" ? room.z0 - room.z1 - 1.2 : 2 * HALF_W - 0.6;
    if (stop.project !== undefined) {
      const frame = layout.frames[stop.project];
      const target = frame.center.clone();
      target.y = FRAME_Y - 0.42; // cadre + légende dessous
      const d = Math.min(maxD, fitDistance(FRAME_W + 0.5, FRAME_H + 1.25, vp));
      return facing(target, frame.normal, d, vp, 0.24);
    }
    const size = panel(stop.room);
    const d = Math.min(maxD, Math.max(1.6, fitDistance(size.w, size.h, vp)));
    return facing(room.panelCenter, room.panelNormal, d, vp, room.side === "front" ? 0.12 : 0.2);
  });
}

export interface Segment {
  curve: THREE.CatmullRomCurve3 | null;
  a: Pose;
  b: Pose;
  mid: Pose | null;
}

const FORWARD = new THREE.Vector3(0, 0, -1);

/** Tronçons entre deux arrêts : on passe par la porte (regard droit devant) pour changer de salle. */
export function buildSegments(layout: Layout, stops: TourStop[], poses: Pose[]): Segment[] {
  const segments: Segment[] = [];
  for (let i = 0; i < stops.length - 1; i++) {
    const a = poses[i];
    const b = poses[i + 1];
    let mid: Pose | null = null;
    if (stops[i].room !== stops[i + 1].room) {
      const room = layout.rooms.find((r) => r.key === stops[i].room)!;
      mid = { pos: new THREE.Vector3(room.doorX ?? 0, EYE, room.z1), dir: FORWARD.clone() };
    } else if (a.dir.dot(b.dir) < 0.2) {
      // Demi-tour dans la même salle : on passe par le milieu en regardant devant
      const pos = a.pos.clone().lerp(b.pos, 0.5);
      pos.x *= 0.3;
      pos.z -= 0.8;
      mid = { pos, dir: FORWARD.clone() };
    }
    const curve = mid ? new THREE.CatmullRomCurve3([a.pos, mid.pos, b.pos], false, "centripetal") : null;
    segments.push({ curve, a, b, mid });
  }
  return segments;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

function nlerp(a: THREE.Vector3, b: THREE.Vector3, t: number): THREE.Vector3 {
  return a.clone().lerp(b, t).normalize();
}

export function poseAt(p: number, poses: Pose[], segments: Segment[]): Pose {
  if (poses.length === 1 || p <= 0) return poses[0];
  if (p >= poses.length - 1) return poses[poses.length - 1];
  const i = Math.floor(p);
  const t = p - i;
  const seg = segments[i];
  if (!seg.curve || !seg.mid) {
    return { pos: seg.a.pos.clone().lerp(seg.b.pos, smooth(t)), dir: nlerp(seg.a.dir, seg.b.dir, smooth(t)) };
  }
  const pos = seg.curve.getPoint(t);
  const dir = t < 0.5 ? nlerp(seg.a.dir, seg.mid.dir, smooth(t * 2)) : nlerp(seg.mid.dir, seg.b.dir, smooth(t * 2 - 1));
  return { pos, dir };
}

// ── Construction de la scène ──────────────────────────────────────────────────
export interface Palette {
  background: string;
  wall: Array<[number, string]>;
  floorA: string;
  floorB: string;
  ceiling: string;
  baseboard: string;
  light: string;
  glow: string;
  glowOpacity: number;
  sign: string;
  fogNear: number;
  fogFar: number;
}

export const PALETTES: Record<"light" | "dark", Palette> = {
  dark: {
    background: "#1d1b22",
    wall: [[0, "#18161c"], [0.16, "#26232c"], [0.62, "#2b2831"], [0.9, "#24212a"], [1, "#1a181e"]],
    floorA: "#1b191f",
    floorB: "#211e25",
    ceiling: "#1f1c24",
    baseboard: "#141217",
    light: "#fff1dc",
    glow: "255,196,120",
    glowOpacity: 0.9,
    sign: "#f2ece2",
    fogNear: 9,
    fogFar: 34,
  },
  light: {
    background: "#ece6dc",
    wall: [[0, "#d9d1c4"], [0.14, "#ece6dc"], [0.6, "#f4efe7"], [0.9, "#ede7dd"], [1, "#e2dbcf"]],
    floorA: "#cdbfa9",
    floorB: "#c4b59e",
    ceiling: "#f3eee6",
    baseboard: "#b9ab95",
    light: "#ffffff",
    glow: "255,176,90",
    glowOpacity: 0.42,
    sign: "#2a2730",
    fogNear: 12,
    fogFar: 40,
  },
};

type Track = <T extends { dispose: () => void }>(o: T) => T;

function gradientTexture(stops: Array<[number, string]>, track: Track): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 256, 0, 0);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 256);
  const tex = track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function floorTexture(a: string, b: string, track: Track): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = a;
  ctx.fillRect(0, 0, 512, 512);
  // Lames de parquet décalées, légères variations de teinte
  const plank = 64;
  for (let row = 0; row < 512 / plank; row++) {
    const offset = (row % 2) * 160;
    for (let x = -offset; x < 512; x += 320) {
      ctx.fillStyle = (row + x / 320) % 3 === 0 ? b : a;
      ctx.globalAlpha = 0.55 + ((row * 7 + x) % 5) * 0.08;
      ctx.fillRect(x, row * plank, 320, plank);
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = "#000";
      ctx.fillRect(x, row * plank, 2, plank);
    }
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, row * plank, 512, 2);
  }
  ctx.globalAlpha = 1;
  const tex = track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2 * HALF_W / 4, 1);
  return tex;
}

function glowTexture(rgb: string, track: Track): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  ctx.save();
  ctx.translate(128, 150);
  ctx.scale(1, 1.4);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 128);
  g.addColorStop(0, `rgba(${rgb},0.85)`);
  g.addColorStop(0.35, `rgba(${rgb},0.45)`);
  g.addColorStop(0.7, `rgba(${rgb},0.12)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(-128, -150, 256, 512);
  ctx.restore();
  ctx.globalCompositeOperation = "destination-in";
  const mask = ctx.createLinearGradient(0, 0, 0, 512);
  mask.addColorStop(0, "rgba(0,0,0,1)");
  mask.addColorStop(0.45, "rgba(0,0,0,0.9)");
  mask.addColorStop(0.85, "rgba(0,0,0,0)");
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, 256, 512);
  const tex = track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function signTexture(index: string, label: string, color: string, font: string, track: Track): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 34px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const idx = `${index}  ·  `;
  ctx.font = `800 64px ${font}`;
  const labelW = ctx.measureText(label.toUpperCase()).width;
  ctx.font = `600 34px ui-monospace, monospace`;
  const idxW = ctx.measureText(idx).width;
  const startX = 512 - (labelW + idxW) / 2;
  ctx.textAlign = "left";
  ctx.globalAlpha = 0.6;
  ctx.fillText(idx, startX, 66);
  ctx.globalAlpha = 1;
  ctx.font = `800 64px ${font}`;
  ctx.fillText(label.toUpperCase(), startX + idxW, 66);
  const tex = track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function resolveImageUrl(path: string): string {
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  return new URL(path.replace(/^\/+/, ""), `${window.location.origin}/`).href;
}

export interface WorldOptions {
  palette: Palette;
  accent: string;
  font: string;
  roomLabel: (key: RoomKey) => string;
  projectImages: string[];
  maxAnisotropy: number;
  onTexture: () => void;
}

/** Construit les salles ; renvoie les cadres cliquables (userData.project = index). */
export function buildWorld(scene: THREE.Scene, layout: Layout, opts: WorldOptions, track: Track): THREE.Mesh[] {
  const { palette } = opts;
  scene.background = new THREE.Color(palette.background);
  scene.fog = new THREE.Fog(palette.background, palette.fogNear, palette.fogFar);

  const L = layout.length;
  const wallMat = track(new THREE.MeshBasicMaterial({ map: gradientTexture(palette.wall, track) }));
  const partitionMat = wallMat;
  const baseMat = track(new THREE.MeshBasicMaterial({ color: palette.baseboard }));
  const accentMat = track(new THREE.MeshBasicMaterial({ color: opts.accent }));
  const lightMat = track(new THREE.MeshBasicMaterial({ color: palette.light }));
  const glowMat = track(new THREE.MeshBasicMaterial({ map: glowTexture(palette.glow, track), transparent: true, opacity: palette.glowOpacity, depthWrite: false }));

  // Sol, plafond et murs latéraux d'un seul tenant
  const floorTex = floorTexture(palette.floorA, palette.floorB, track);
  floorTex.repeat.set(2, L / 4);
  floorTex.anisotropy = Math.min(8, opts.maxAnisotropy); // lames nettes au loin, sans scintillement
  const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(2 * HALF_W, L)), track(new THREE.MeshBasicMaterial({ map: floorTex })));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -L / 2);
  const ceiling = new THREE.Mesh(track(new THREE.PlaneGeometry(2 * HALF_W, L)), track(new THREE.MeshBasicMaterial({ color: palette.ceiling })));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, H, -L / 2);
  const wallGeo = track(new THREE.PlaneGeometry(L, H));
  const left = new THREE.Mesh(wallGeo, wallMat);
  left.rotation.y = Math.PI / 2;
  left.position.set(-HALF_W, H / 2, -L / 2);
  const right = new THREE.Mesh(wallGeo, wallMat);
  right.rotation.y = -Math.PI / 2;
  right.position.set(HALF_W, H / 2, -L / 2);
  const back = new THREE.Mesh(track(new THREE.PlaneGeometry(2 * HALF_W, H)), wallMat);
  back.position.set(0, H / 2, 0);
  back.rotation.y = Math.PI;
  scene.add(floor, ceiling, left, right, back);

  // Plinthes
  const baseGeo = track(new THREE.BoxGeometry(0.04, 0.12, L));
  [-1, 1].forEach((s) => {
    const b = new THREE.Mesh(baseGeo, baseMat);
    b.position.set(s * (HALF_W - 0.02), 0.06, -L / 2);
    scene.add(b);
  });

  const boxGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const box = (mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(boxGeo, mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  };

  const font = opts.font;
  layout.rooms.forEach((room, i) => {
    const len = room.z0 - room.z1;
    // Bandeaux lumineux au plafond (le hall a son propre plafond)
    if (room.key !== "hero") box(lightMat, 0.18, 0.02, len - 2.4, -1.6, H - 0.01, (room.z0 + room.z1) / 2);
    if (room.key !== "hero") box(lightMat, 0.18, 0.02, len - 2.4, 1.6, H - 0.01, (room.z0 + room.z1) / 2);

    // Cloison du fond, percée d'une porte encadrée de la couleur d'accent
    const z = room.z1;
    const t = 0.24;
    if (room.doorX === null) {
      box(partitionMat, 2 * HALF_W, H, t, 0, H / 2, z - t / 2);
    } else {
      const dl = room.doorX - DOOR_W / 2;
      const dr = room.doorX + DOOR_W / 2;
      box(partitionMat, dl + HALF_W, H, t, (-HALF_W + dl) / 2, H / 2, z - t / 2);
      box(partitionMat, HALF_W - dr, H, t, (dr + HALF_W) / 2, H / 2, z - t / 2);
      box(partitionMat, DOOR_W, H - DOOR_H, t, room.doorX, (H + DOOR_H) / 2, z - t / 2);
      // Le cadre déborde de 1 cm dans l'ouverture : sur le même plan que la cloison, les deux clignoteraient
      box(accentMat, 0.08, DOOR_H, t + 0.04, dl - 0.03, DOOR_H / 2, z - t / 2);
      box(accentMat, 0.08, DOOR_H, t + 0.04, dr + 0.03, DOOR_H / 2, z - t / 2);
      box(accentMat, DOOR_W + 0.14, 0.08, t + 0.04, room.doorX, DOOR_H + 0.03, z - t / 2);
      // Enseigne de la salle suivante, au-dessus de la porte
      const next = layout.rooms[i + 1];
      if (next) {
        const mat = track(new THREE.MeshBasicMaterial({ map: signTexture(String(i + 2).padStart(2, "0"), opts.roomLabel(next.key), palette.sign, font, track), transparent: true }));
        const sign = new THREE.Mesh(track(new THREE.PlaneGeometry(3.2, 0.4)), mat);
        sign.position.set(room.doorX, DOOR_H + 0.62, z + 0.01);
        scene.add(sign);
      }
    }

    // Halo chaud au-dessus du panneau (le hall a son propre éclairage)
    if (room.key === "hero") return;
    const glowW = room.side === "front" ? 6 : 7;
    const glow = new THREE.Mesh(track(new THREE.PlaneGeometry(glowW, 4.2)), glowMat);
    glow.position.copy(room.panelCenter).addScaledVector(room.panelNormal, -0.01);
    glow.position.y = 2.4;
    glow.lookAt(glow.position.clone().add(room.panelNormal));
    scene.add(glow);
  });

  // Galerie : cadres accrochés au mur droit
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin("anonymous");
  const frameGeo = track(new THREE.BoxGeometry(FRAME_W + 0.1, FRAME_H + 0.1, 0.06));
  const printGeo = track(new THREE.PlaneGeometry(FRAME_W, FRAME_H));
  const frameGlowGeo = track(new THREE.PlaneGeometry(FRAME_W * 1.8, FRAME_H * 2.2));
  const pickables: THREE.Mesh[] = [];
  layout.frames.forEach((frame) => {
    const group = new THREE.Group();
    group.position.copy(frame.center);
    group.lookAt(frame.center.clone().add(frame.normal));
    const g = new THREE.Mesh(frameGlowGeo, glowMat);
    g.position.set(0, 0.45, -0.02);
    const border = new THREE.Mesh(frameGeo, accentMat);
    const printMat = track(new THREE.MeshBasicMaterial({ color: "#3a3542" }));
    const print = new THREE.Mesh(printGeo, printMat);
    print.position.z = 0.032;
    print.userData = { project: frame.project };
    pickables.push(print);
    group.add(g, border, print);
    scene.add(group);

    const src = opts.projectImages[frame.project];
    if (!src) {
      opts.onTexture();
      return;
    }
    loader.load(
      resolveImageUrl(src),
      (tex) => {
        track(tex);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = opts.maxAnisotropy;
        const img = tex.image as { width: number; height: number };
        const imgAspect = img.width / img.height;
        const frameAspect = FRAME_W / FRAME_H;
        if (imgAspect > frameAspect) {
          tex.repeat.set(frameAspect / imgAspect, 1);
          tex.offset.set((1 - tex.repeat.x) / 2, 0);
        } else {
          tex.repeat.set(1, imgAspect / frameAspect);
          tex.offset.set(0, (1 - tex.repeat.y) / 2);
        }
        printMat.map = tex;
        printMat.color.set("#ffffff");
        printMat.needsUpdate = true;
        opts.onTexture();
      },
      undefined,
      () => opts.onTexture() // image introuvable : cadre sombre, la visite continue
    );
  });
  return pickables;
}

/**
 * Double porte de la dernière salle (le bureau) : fermée de loin, elle s'ouvre vers l'intérieur
 * quand la caméra approche. Renvoie la fonction de mise à jour (position z de la caméra et du guide), ou null.
 */
export function buildFinalDoor(scene: THREE.Scene, layout: Layout, accent: string, track: Track): ((camZ: number, guideZ: number) => boolean) | null {
  const n = layout.rooms.length;
  const before = layout.rooms[n - 2];
  if (!before || before.doorX === null || before.key === "hero") return null;
  const z = before.z1 - 0.2; // gonds côté bureau, la porte s'ouvre vers lui
  const dl = before.doorX - DOOR_W / 2;
  const dr = before.doorX + DOOR_W / 2;
  const leafW = DOOR_W / 2 - 0.01;
  const leafH = DOOR_H - 0.02;
  const wood = track(new THREE.MeshStandardMaterial({ color: "#6b4630", roughness: 0.55, metalness: 0.05 }));
  const inset = track(new THREE.MeshStandardMaterial({ color: "#5a3a27", roughness: 0.6 }));
  const brass = track(new THREE.MeshStandardMaterial({ color: "#d4a531", roughness: 0.25, metalness: 0.9 }));
  const trim = track(new THREE.MeshStandardMaterial({ color: accent, roughness: 0.4, metalness: 0.3 }));
  const unit = track(new THREE.BoxGeometry(1, 1, 1));
  const add = (g: THREE.Group, mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, zz: number) => {
    const m = new THREE.Mesh(unit, mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, zz);
    g.add(m);
  };
  const leaf = (dirX: 1 | -1) => {
    // Le battant s'étend depuis son gond dans la direction dirX
    const pivot = new THREE.Group();
    const g = new THREE.Group();
    pivot.add(g);
    add(g, wood, leafW, leafH, 0.06, (dirX * leafW) / 2, leafH / 2, 0);
    [1, -1].forEach((face) => {
      const fz = face * 0.034;
      add(g, inset, leafW - 0.34, leafH * 0.46, 0.012, (dirX * leafW) / 2, leafH * 0.7, fz);
      add(g, inset, leafW - 0.34, leafH * 0.3, 0.012, (dirX * leafW) / 2, leafH * 0.24, fz);
      add(g, trim, leafW - 0.2, 0.025, 0.014, (dirX * leafW) / 2, leafH * 0.45, fz); // filet d'accent
      add(g, brass, 0.03, 0.34, 0.03, dirX * (leafW - 0.1), 1.05, face * 0.06); // poignée
    });
    pivot.position.set(dirX > 0 ? dl : dr, 0.01, z);
    scene.add(pivot);
    return pivot;
  };
  const left = leaf(1);
  const right = leaf(-1);
  const doorZ = before.z1;
  let last = -1;
  return (camZ: number, guideZ: number) => {
    // La porte s'ouvre aussi devant le guide, qui passe le premier
    const d = Math.min(camZ, guideZ + 2.6) - doorZ;
    const u = THREE.MathUtils.clamp((4.2 - d) / 3.0, 0, 1);
    const open = u * u * (3 - 2 * u);
    if (Math.abs(open - last) < 1e-4) return false;
    last = open;
    left.rotation.y = open * 1.7;
    right.rotation.y = -open * 1.7;
    return true;
  };
}

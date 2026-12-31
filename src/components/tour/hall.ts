// Hall d'entrée = bannière de la visite, sur le modèle de l'affiche fournie : monochrome vert profond,
// titre en lettres géantes qui couvrent les deux murs et fuient vers le centre, portrait au milieu,
// tuiles 3D brillantes aux logos des technologies de part et d'autre, lignes lumineuses au sol et
// au plafond, halo clair derrière le personnage et citations manuscrites.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { IconType } from "react-icons";
import {
  SiDjango,
  SiDocker,
  SiFastapi,
  SiFlutter,
  SiGithub,
  SiLaravel,
  SiNestjs,
  SiPostgresql,
  SiPython,
  SiReact,
  SiTailwindcss,
  SiTypescript,
} from "react-icons/si";
import { DOOR_H, DOOR_W, H, HALF_W, type RoomGeom } from "./world";

type Track = <T extends { dispose: () => void }>(o: T) => T;

const LOGOS: Record<string, IconType> = {
  github: SiGithub,
  docker: SiDocker,
  django: SiDjango,
  laravel: SiLaravel,
  react: SiReact,
  tailwind: SiTailwindcss,
  tailwindcss: SiTailwindcss,
  nestjs: SiNestjs,
  postgresql: SiPostgresql,
  postgres: SiPostgresql,
  typescript: SiTypescript,
  python: SiPython,
  fastapi: SiFastapi,
  flutter: SiFlutter,
};

// Palette de l'affiche, déclinée en camaïeu de la couleur du site (thème choisi dans le back-office)
interface HallPalette {
  wallA: string;
  wallB: string;
  letter: string;
  quote: string;
  line: string;
  floor: string;
  ceiling: string;
  tile: string;
  icon: string;
  glow: string;
  light: string;
}

function tone(accent: string, l: number, s = 1): string {
  const hsl = { h: 0, s: 0, l: 0 };
  new THREE.Color(accent).getHSL(hsl);
  return `#${new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * s), l).getHexString()}`;
}

function hallPalette(accent: string): HallPalette {
  const c = new THREE.Color(tone(accent, 0.72, 0.9));
  return {
    wallA: tone(accent, 0.09, 0.75),
    wallB: tone(accent, 0.17, 0.7),
    letter: tone(accent, 0.42, 0.45),
    quote: tone(accent, 0.88, 0.6),
    line: tone(accent, 0.45, 0.8),
    floor: tone(accent, 0.07, 0.7),
    ceiling: tone(accent, 0.08, 0.7),
    tile: tone(accent, 0.15, 0.8),
    icon: tone(accent, 0.86, 0.7),
    glow: `${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)}`,
    light: tone(accent, 0.75, 0.9),
  };
}

export interface HallOptions {
  accent: string;
  leftWord: string;
  rightWord: string;
  quotes: [string, string];
  portrait: string;
  logos: string[];
  compact: boolean;
  onTexture: () => void;
}

/** Mur entier : fond vert dégradé + mot géant étiré sur toute la surface + citation. */
function wallTexture(HALL: HallPalette, word: string, quote: string, quoteAtStart: boolean, track: Track): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 4096;
  canvas.height = 1280;
  const ctx = canvas.getContext("2d")!;
  const bg = ctx.createLinearGradient(0, 0, 0, 1280);
  bg.addColorStop(0, HALL.wallA);
  bg.addColorStop(0.5, HALL.wallB);
  bg.addColorStop(1, HALL.wallA);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 4096, 1280);

  // Lettres condensées qui remplissent la hauteur du mur
  const text = word.toUpperCase();
  ctx.font = `900 400px Impact, "Arial Narrow", "Roboto Condensed", sans-serif`;
  const m = ctx.measureText(text);
  const ascent = m.actualBoundingBoxAscent || 300;
  const sx = 3960 / Math.max(1, m.width);
  const sy = 1180 / ascent;
  ctx.save();
  ctx.translate(68, 1230);
  ctx.scale(sx, sy);
  ctx.fillStyle = HALL.letter;
  ctx.fillText(text, 0, 0);
  ctx.restore();

  // Ombre douce en bas du mur, comme sur l'affiche
  const shade = ctx.createLinearGradient(0, 900, 0, 1280);
  shade.addColorStop(0, "rgba(0,0,0,0)");
  shade.addColorStop(1, "rgba(0,0,0,0.45)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 900, 4096, 380);

  ctx.font = `italic 400 70px "Segoe Script", "Brush Script MT", "Snell Roundhand", cursive`;
  ctx.fillStyle = HALL.quote;
  ctx.textAlign = quoteAtStart ? "left" : "right";
  ctx.fillText(quote, quoteAtStart ? 260 : 3830, 150);

  const tex = track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Sol ou plafond : vert sombre et lignes claires dans l'axe du couloir (elles convergent en perspective). */
function stripesTexture(HALL: HallPalette, base: string, lines: number[], track: Track): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 1024, 1024);
  ctx.fillStyle = HALL.line;
  lines.forEach((u) => ctx.fillRect(u * 1024 - 2, 0, 4, 1024));
  // Lignes transversales très discrètes
  ctx.globalAlpha = 0.25;
  for (let y = 0; y < 1024; y += 128) ctx.fillRect(0, y, 1024, 2);
  ctx.globalAlpha = 1;
  const tex = track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function radialTexture(rgb: string, alpha: number, track: Track): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, `rgba(${rgb},${alpha})`);
  g.addColorStop(0.4, `rgba(${rgb},${alpha * 0.45})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Logo react-icons en texte SVG (rendu statique, sans toucher à l'arbre React de la page). */
function iconSvg(Icon: IconType, color: string): string {
  const svg = renderToStaticMarkup(createElement(Icon, { size: 256, color }));
  return svg.includes("xmlns") ? svg : svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
}

function iconTexture(svg: string, track: Track, onReady: () => void): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const tex = track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  const img = new Image();
  img.onload = () => {
    canvas.getContext("2d")!.drawImage(img, 40, 40, 176, 176);
    tex.needsUpdate = true;
    onReady();
  };
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return tex;
}

function resolveImageUrl(path: string): string {
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  return new URL(path.replace(/^\/+/, ""), `${window.location.origin}/`).href;
}

/** Drapeau peint sur toile (le côté de la hampe est à gauche de l'image) */
function flagTexture(country: "guinea" | "senegal", track: Track): THREE.CanvasTexture {
  const w = 300;
  const h = 200;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  const bands = country === "guinea" ? ["#CE1126", "#FCD116", "#009460"] : ["#00853F", "#FDEF42", "#E31B23"];
  bands.forEach((color, i) => {
    g.fillStyle = color;
    g.fillRect((i * w) / 3, 0, w / 3 + 1, h);
  });
  if (country === "senegal") {
    // Étoile verte à cinq branches au centre
    const cx = w / 2;
    const cy = h / 2;
    const r = h * 0.2;
    g.fillStyle = "#00853F";
    g.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const rr = k % 2 === 0 ? r : r * 0.382;
      g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    g.closePath();
    g.fill();
  }
  const tex = track(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Mât métallique avec un drapeau qui flotte vers la droite ; renvoie la fonction d'ondulation */
function buildFlag(scene: THREE.Scene, tex: THREE.Texture, poleX: number, z: number, track: Track): (t: number) => void {
  const poleH = 3.1;
  const metal = track(new THREE.MeshStandardMaterial({ color: "#d9d9d9", roughness: 0.3, metalness: 0.85 }));
  const gold = track(new THREE.MeshStandardMaterial({ color: "#d4a531", roughness: 0.25, metalness: 0.9 }));
  const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.04, poleH, 16)), metal);
  pole.position.set(poleX, poleH / 2, z);
  const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.2, 0.26, 0.12, 24)), metal);
  base.position.set(poleX, 0.06, z);
  const top = new THREE.Mesh(track(new THREE.SphereGeometry(0.07, 16, 12)), gold);
  top.position.set(poleX, poleH + 0.05, z);
  scene.add(pole, base, top);

  const fw = 1.3;
  const fh = 0.86;
  const geo = track(new THREE.PlaneGeometry(fw, fh, 24, 8));
  geo.translate(fw / 2, 0, 0); // x = 0 contre la hampe
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const rest = Float32Array.from(pos.array as Float32Array);
  const colors = new Float32Array(pos.count * 3).fill(1);
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const cloth = new THREE.Mesh(geo, track(new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, vertexColors: true })));
  cloth.position.set(poleX + 0.035, poleH - 0.12 - fh / 2, z);
  scene.add(cloth);

  const wave = (t: number) => {
    for (let i = 0; i < pos.count; i++) {
      const x = rest[i * 3];
      const y = rest[i * 3 + 1];
      const k = x / fw; // l'amplitude croît en s'éloignant de la hampe
      const phase = x * 4.2 - t * 3.1 + y * 0.8;
      pos.setZ(i, Math.sin(phase) * 0.09 * k);
      pos.setY(i, y - k * k * 0.05); // le bout retombe légèrement
      // Ombrage simulé : les creux de la vague sont plus sombres
      const shade = 0.82 + 0.18 * Math.cos(phase) * (0.4 + k);
      colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = shade;
    }
    pos.needsUpdate = true;
    (geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  };
  wave(0);
  return wave;
}

export interface Hall {
  /** Flottement des tuiles et halos (appelé à chaque image tant que le hall est visible) */
  animate: (time: number, cameraZ: number) => void;
}

export function buildHall(scene: THREE.Scene, room: RoomGeom, o: HallOptions, track: Track): Hall {
  const HALL = hallPalette(o.accent);
  const len = room.z0 - room.z1;
  const zc = (room.z0 + room.z1) / 2;
  const basic = (opts: THREE.MeshBasicMaterialParameters) => track(new THREE.MeshBasicMaterial(opts));

  // ── Murs couverts par le titre ───────────────────────────────────────────
  const wallGeo = track(new THREE.PlaneGeometry(len, H));
  const left = new THREE.Mesh(wallGeo, basic({ map: wallTexture(HALL, o.leftWord, o.quotes[0], false, track) }));
  left.rotation.y = Math.PI / 2; // le texte se lit de l'entrée vers le fond
  left.position.set(-HALF_W + 0.012, H / 2, zc);
  const right = new THREE.Mesh(wallGeo, basic({ map: wallTexture(HALL, o.rightWord, o.quotes[1], true, track) }));
  right.rotation.y = -Math.PI / 2; // se lit du fond vers l'entrée
  right.position.set(HALF_W - 0.012, H / 2, zc);
  scene.add(left, right);

  // ── Sol, plafond et cloison du fond en vert ──────────────────────────────
  const floorTex = stripesTexture(HALL, HALL.floor, [0.14, 0.32, 0.68, 0.86], track);
  const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(2 * HALF_W, len)), basic({ map: floorTex }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.004, zc);
  const ceilTex = stripesTexture(HALL, HALL.ceiling, [0.2, 0.4, 0.6, 0.8], track);
  const ceiling = new THREE.Mesh(track(new THREE.PlaneGeometry(2 * HALF_W, len)), basic({ map: ceilTex }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, H - 0.004, zc);
  scene.add(floor, ceiling);
  const back = basic({ color: HALL.wallA });
  const dx = room.doorX ?? 0;
  const zb = room.z1 + 0.03;
  const seg = (w: number, h: number, x: number, y: number) => {
    const m = new THREE.Mesh(track(new THREE.PlaneGeometry(w, h)), back);
    m.position.set(x, y, zb);
    scene.add(m);
  };
  const dl = dx - DOOR_W / 2 - 0.08;
  const dr = dx + DOOR_W / 2 + 0.08;
  seg(dl + HALF_W, H, (-HALF_W + dl) / 2, H / 2);
  seg(HALF_W - dr, H, (dr + HALF_W) / 2, H / 2);
  seg(dr - dl, H - DOOR_H - 0.08, dx, (H + DOOR_H + 0.08) / 2);
  // Entrée (derrière la caméra) aussi en vert
  const entry = new THREE.Mesh(track(new THREE.PlaneGeometry(2 * HALF_W, H)), back);
  entry.rotation.y = Math.PI;
  entry.position.set(0, H / 2, room.z0 - 0.01);
  scene.add(entry);

  // Halo lumineux au point de fuite, derrière le personnage
  const endGlow = new THREE.Mesh(track(new THREE.PlaneGeometry(9, 7)), basic({ map: radialTexture(HALL.glow, 0.7, track), transparent: true, depthWrite: false }));
  endGlow.position.set(dx, 2.0, room.z1 + 0.06);
  scene.add(endGlow);

  // ── Portrait au centre ───────────────────────────────────────────────────
  const pz = room.z0 - (o.compact ? 3.1 : 2.75);
  const halo = new THREE.Mesh(track(new THREE.PlaneGeometry(5.5, 5.5)), basic({ map: radialTexture(HALL.glow, 0.42, track), transparent: true, depthWrite: false }));
  halo.position.set(0, 2.2, pz - 0.6);
  const shadow = new THREE.Mesh(track(new THREE.PlaneGeometry(1.8, 0.7)), basic({ map: radialTexture("0,0,0", 0.55, track), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, 0.01, pz + 0.05);
  scene.add(halo, shadow);
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin("anonymous");
  loader.load(
    resolveImageUrl(o.portrait),
    (tex) => {
      track(tex);
      tex.colorSpace = THREE.SRGBColorSpace;
      const img = tex.image as { width: number; height: number };
      const height = o.compact ? 3.45 : 3.25;
      const width = (height * img.width) / img.height;
      const mesh = new THREE.Mesh(track(new THREE.PlaneGeometry(width, height)), basic({ map: tex, transparent: true, alphaTest: 0.3 }));
      mesh.position.set(0, height / 2, pz);
      scene.add(mesh);
      o.onTexture();
    },
    undefined,
    () => o.onTexture()
  );

  // ── Tuiles flottantes (placement de l'affiche : trois à gauche, trois à droite) ──
  const known = o.logos.map((l) => l.toLowerCase().trim()).filter((l) => LOGOS[l]);
  const logos = (known.length ? known : ["react", "typescript", "python", "docker", "postgresql", "github"]).slice(0, 6);
  // [x, y, distance devant le portrait, taille, inclinaison]
  const slots: Array<[number, number, number, number, number]> = o.compact
    ? [
        [-0.78, 3.15, 0.5, 0.48, 0.35],
        [0.8, 3.35, 0.3, 0.46, -0.35],
        [-0.9, 2.05, 0.8, 0.44, 0.4],
        [0.92, 2.25, 0.7, 0.44, -0.4],
        [-0.7, 1.05, 1.2, 0.4, 0.3],
        [0.75, 1.2, 1.1, 0.42, -0.45],
      ]
    : [
        [-1.0, 2.45, 0.3, 0.56, 0.32],
        [1.05, 2.5, 0.25, 0.54, -0.3],
        [-2.0, 2.15, 0.5, 0.5, 0.42],
        [1.95, 1.85, 0.5, 0.5, -0.42],
        [-1.5, 2.95, -0.4, 0.46, 0.3],
        [1.6, 1.1, 0.7, 0.52, -0.55],
      ];
  const bodyMat = track(new THREE.MeshStandardMaterial({ color: HALL.tile, roughness: 0.22, metalness: 0.4 }));
  const tiles: Array<{ g: THREE.Group; baseY: number; phase: number; rot: number }> = [];
  logos.forEach((key, i) => {
    const [x, y, ahead, rawSize, rot] = slots[i];
    const size = rawSize * 0.5; // la personne domine, les logos l'accompagnent
    const g = new THREE.Group();
    g.add(new THREE.Mesh(track(new RoundedBoxGeometry(size, size, size * 0.3, 4, size * 0.2)), bodyMat));
    const face = new THREE.Mesh(
      track(new THREE.PlaneGeometry(size * 0.68, size * 0.68)),
      basic({ map: iconTexture(iconSvg(LOGOS[key], HALL.icon), track, () => o.onTexture()), transparent: true })
    );
    face.position.z = size * 0.15 + 0.002;
    g.add(face);
    g.position.set(x, y, pz + ahead);
    g.rotation.set(0.1 * Math.sin(i * 2.1), rot, 0.1 * Math.cos(i * 1.7));
    scene.add(g);
    tiles.push({ g, baseY: y, phase: i * 1.37, rot });
  });
  // Lumières vertes pour les reflets sur les tuiles
  const key = new THREE.PointLight(HALL.light, 18, 8, 1.5);
  key.position.set(0, 3.4, pz + 2.4);
  const fill = new THREE.PointLight(HALL.line, 10, 7, 1.5);
  fill.position.set(0, 0.6, pz + 1.6);
  scene.add(key, fill);

  // ── Deux mâts au fond : Guinée et Sénégal ───────────────────────────────
  const flagZ = room.z0 - Math.min(7.5, len - 2);
  const flags = [
    buildFlag(scene, flagTexture("guinea", track), -4.3, flagZ, track),
    buildFlag(scene, flagTexture("senegal", track), 2.9, flagZ, track),
  ];

  return {
    animate: (time: number, cameraZ: number) => {
      const t = time / 1000;
      // La caméra traverse ces halos : ils s'effacent à son approche, sinon tout l'écran s'illumine d'un coup
      [endGlow, halo].forEach((m) => (m.material.opacity = THREE.MathUtils.smoothstep(cameraZ - m.position.z, 0.3, m === halo ? 1.8 : 4.5)));
      flags.forEach((wave, i) => wave(t + i * 1.9));
      tiles.forEach(({ g, baseY, phase, rot }) => {
        g.position.y = baseY + Math.sin(t * 0.9 + phase) * 0.06;
        g.rotation.y = rot + Math.sin(t * 0.5 + phase) * 0.08;
        g.rotation.x = 0.08 * Math.sin(t * 0.6 + phase);
      });
    },
  };
}

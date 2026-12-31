// Décor intérieur de la visite : mobilier en volumes simples (style low-poly), éclairé par une
// lumière d'ambiance chaude. Les murs restent non éclairés (dégradés) ; seuls les meubles le sont.
import * as THREE from "three";
import { createPlants, type PlantKind } from "./plants";
import type { Obstacle } from "./walker";
import { OFFICE_CHAIR, H, HALF_W, gameCenterZ, hoopsRoomOf, salonOf, type Layout, type RoomGeom } from "./world";

type Track = <T extends { dispose: () => void }>(o: T) => T;

interface DecorColors {
  wood: string;
  woodDark: string;
  metal: string;
  pot: string;
  soil: string;
  leaves: string[];
  fabrics: string[];
  books: string[];
  rug: Array<[string, string]>;
  shade: string;
  bulb: string;
  screen: string;
  sky: string;
  ground: string;
  hemi: number;
  sun: number;
}

const COLORS: Record<"light" | "dark", DecorColors> = {
  light: {
    wood: "#b07f55",
    woodDark: "#7a5236",
    metal: "#2f2d33",
    pot: "#c26d45",
    soil: "#3b2a20",
    leaves: ["#4f7f45", "#3f6b3a", "#5e9150", "#2f5530"],
    fabrics: ["#d9cbb5", "#8a9a7b", "#c98b62", "#7d8ea3", "#b9a089"],
    books: ["#c0563f", "#2f5d7c", "#d6a640", "#3f6b4a", "#7b4a7a", "#e3dccf", "#2b2a30", "#a8743f"],
    rug: [["#d8c7ad", "#b5643c"], ["#cbd2c3", "#55705a"], ["#e0cfb8", "#3f5f80"], ["#d6c2b0", "#8a3f3f"]],
    shade: "#2f2d33",
    bulb: "#fff4dd",
    screen: "#1d2733",
    sky: "#fff6ea",
    ground: "#b8a68e",
    hemi: 2.1,
    sun: 1.6,
  },
  dark: {
    wood: "#8a5f3f",
    woodDark: "#5a3c27",
    metal: "#1c1b20",
    pot: "#a55a39",
    soil: "#2a1e17",
    leaves: ["#3f6b3a", "#2f5530", "#4f7f45", "#27472a"],
    fabrics: ["#4a4e69", "#3d5a6c", "#6b4f3a", "#55634a", "#7a3b3b"],
    books: ["#9e4535", "#2a4f69", "#b88a33", "#335a3d", "#64395f", "#c9c0b0", "#1d1c21", "#8a5f33"],
    rug: [["#2e2b35", "#b5643c"], ["#2c3230", "#6f8f6a"], ["#2b2e38", "#6f8fb0"], ["#332a2c", "#b06060"]],
    shade: "#c9a27a",
    bulb: "#ffd9a0",
    screen: "#0f141b",
    sky: "#ffd9b0",
    ground: "#2a2630",
    hemi: 1.25,
    sun: 0.9,
  },
};

/** Générateur pseudo-aléatoire déterministe : le décor est identique à chaque visite. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function furnish(scene: THREE.Scene, layout: Layout, theme: "light" | "dark", accent: string, track: Track, onLoaded: () => void): Obstacle[] {
  const obstacles: Obstacle[] = [];
  const c = COLORS[theme];
  const rand = rng(7);

  const hemi = new THREE.HemisphereLight(c.sky, c.ground, c.hemi);
  const sun = new THREE.DirectionalLight("#ffffff", c.sun);
  sun.position.set(2, 6, 3);
  scene.add(hemi, sun);

  // Géométries partagées (mises à l'échelle à la pose)
  const box = track(new THREE.BoxGeometry(1, 1, 1));
  const cyl = track(new THREE.CylinderGeometry(1, 1, 1, 20));
  const cylLow = track(new THREE.CylinderGeometry(1, 1, 1, 8));
  const cone = track(new THREE.CylinderGeometry(0.35, 1, 1, 20, 1, true));
  const sphere = track(new THREE.SphereGeometry(1, 16, 12));
  const ico = track(new THREE.IcosahedronGeometry(1, 0));

  const mats = new Map<string, THREE.Material>();
  const std = (color: string, opts: { rough?: number; metal?: number; flat?: boolean } = {}) => {
    const key = `${color}|${opts.rough ?? 0.8}|${opts.metal ?? 0}|${opts.flat ?? false}`;
    let m = mats.get(key);
    if (!m) {
      m = track(new THREE.MeshStandardMaterial({ color, roughness: opts.rough ?? 0.8, metalness: opts.metal ?? 0, flatShading: opts.flat ?? false }));
      mats.set(key, m);
    }
    return m;
  };
  const basic = (color: string) => {
    const key = `basic|${color}`;
    let m = mats.get(key);
    if (!m) {
      m = track(new THREE.MeshBasicMaterial({ color }));
      mats.set(key, m);
    }
    return m;
  };

  // Ombre de contact douce sous les meubles
  const shadowCanvas = document.createElement("canvas");
  shadowCanvas.width = shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext("2d")!;
  const sg = sctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  sg.addColorStop(0, `rgba(0,0,0,${theme === "dark" ? 0.55 : 0.32})`);
  sg.addColorStop(0.55, `rgba(0,0,0,${theme === "dark" ? 0.3 : 0.16})`);
  sg.addColorStop(1, "rgba(0,0,0,0)");
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 128, 128);
  const shadowMat = track(new THREE.MeshBasicMaterial({ map: track(new THREE.CanvasTexture(shadowCanvas)), transparent: true, depthWrite: false }));
  const plane = track(new THREE.PlaneGeometry(1, 1));

  const part = (g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, sx: number, sy: number, sz: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  const shadow = (g: THREE.Object3D, w: number, d: number) => {
    const m = new THREE.Mesh(plane, shadowMat);
    m.rotation.x = -Math.PI / 2;
    m.scale.set(w * 1.35, d * 1.5, 1);
    m.position.y = 0.006;
    g.add(m);
  };
  /** Pose un meuble : sa face avant (+z) regarde vers `facing` (radians autour de Y). */
  const place = (g: THREE.Group, x: number, z: number, facing: number) => {
    g.position.set(x, 0, z);
    g.rotation.y = facing;
    scene.add(g);
    // Emprise au sol pour la balade libre (ombres et abat-jour ignorés ; plante : son pot)
    const foot = new THREE.Box3();
    g.updateMatrixWorld(true);
    g.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.geometry === plane) return;
      const b = new THREE.Box3().setFromObject(o);
      if (b.min.y < 1.1) foot.union(b);
    });
    if (foot.isEmpty()) foot.setFromCenterAndSize(new THREE.Vector3(x, 0, z), new THREE.Vector3(0.4, 1, 0.4));
    obstacles.push([foot.min.x, foot.max.x, foot.min.z, foot.max.z]);
    return g;
  };

  // ── Meubles ──────────────────────────────────────────────────────────────
  const legs = (g: THREE.Group, w: number, d: number, h: number, mat: THREE.Material, r = 0.025) => {
    [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => part(g, cylLow, mat, r, h, r, sx * (w / 2 - 0.06), h / 2, sz * (d / 2 - 0.06))));
  };

  const sofa = (w: number, fabric: string) => {
    const g = new THREE.Group();
    const f = std(fabric, { rough: 0.95 });
    const f2 = std(new THREE.Color(fabric).offsetHSL(0, 0, 0.05).getStyle(), { rough: 0.95 });
    shadow(g, w, 0.9);
    legs(g, w, 0.85, 0.1, std(c.woodDark));
    part(g, box, f, w, 0.32, 0.88, 0, 0.26, 0);
    part(g, box, f, w, 0.5, 0.2, 0, 0.62, -0.34);
    [-1, 1].forEach((s) => part(g, box, f, 0.18, 0.56, 0.88, s * (w / 2 - 0.09), 0.38, 0));
    const seats = Math.max(1, Math.round((w - 0.36) / 0.62));
    const sw = (w - 0.36) / seats;
    for (let i = 0; i < seats; i++) {
      const x = -w / 2 + 0.18 + sw * (i + 0.5);
      part(g, box, f2, sw - 0.03, 0.12, 0.62, x, 0.48, 0.08);
      part(g, box, f2, sw - 0.05, 0.38, 0.12, x, 0.72, -0.2).rotation.x = -0.12;
    }
    // Coussin d'accent
    part(g, box, std(accent, { rough: 0.9 }), 0.34, 0.3, 0.1, -w / 2 + 0.42, 0.68, -0.1).rotation.set(-0.2, 0.25, 0.1);
    return g;
  };

  const coffeeTable = () => {
    const g = new THREE.Group();
    shadow(g, 1.1, 0.6);
    const wood = std(c.wood, { rough: 0.6 });
    part(g, box, wood, 1.1, 0.05, 0.6, 0, 0.42, 0);
    part(g, box, std(c.woodDark), 1.0, 0.03, 0.5, 0, 0.16, 0);
    legs(g, 1.1, 0.6, 0.42, std(c.woodDark));
    // Livres et vase
    part(g, box, std(c.books[0]), 0.3, 0.04, 0.22, -0.25, 0.467, 0.02);
    part(g, box, std(c.books[1]), 0.27, 0.035, 0.2, -0.24, 0.505, 0.03).rotation.y = 0.2;
    tablePlant(g, 0.28, 0.445, -0.05);
    return g;
  };

  const sideTable = () => {
    const g = new THREE.Group();
    shadow(g, 0.55, 0.55);
    part(g, cyl, std(c.wood, { rough: 0.6 }), 0.28, 0.04, 0.28, 0, 0.56, 0);
    part(g, cyl, std(c.metal, { metal: 0.6, rough: 0.4 }), 0.025, 0.54, 0.025, 0, 0.27, 0);
    part(g, cyl, std(c.metal, { metal: 0.6, rough: 0.4 }), 0.2, 0.02, 0.2, 0, 0.01, 0);
    part(g, cyl, std("#efe8dc", { rough: 0.3 }), 0.05, 0.1, 0.05, 0.08, 0.63, 0.05);
    return g;
  };

  const floorLamp = () => {
    const g = new THREE.Group();
    shadow(g, 0.5, 0.5);
    const metal = std(c.metal, { metal: 0.7, rough: 0.35 });
    part(g, cyl, metal, 0.18, 0.03, 0.18, 0, 0.015, 0);
    part(g, cylLow, metal, 0.015, 1.5, 0.015, 0, 0.77, 0);
    const shade = part(g, cone, std(c.shade, { rough: 0.9 }), 0.24, 0.32, 0.24, 0, 1.62, 0);
    (shade.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    part(g, sphere, basic(c.bulb), 0.06, 0.06, 0.06, 0, 1.55, 0);
    return g;
  };

  // Plante simplifiée, seulement si un modèle ne se charge pas
  const simplePlant = (size: number) => {
    const g = new THREE.Group();
    part(g, cyl, std(c.pot, { rough: 0.85 }), 0.22 * size, 0.42 * size, 0.22 * size, 0, 0.21 * size, 0);
    part(g, cyl, std(c.pot, { rough: 0.85 }), 0.25 * size, 0.05 * size, 0.25 * size, 0, 0.42 * size, 0);
    part(g, cyl, std(c.soil), 0.2 * size, 0.02, 0.2 * size, 0, 0.43 * size, 0);
    part(g, cylLow, std(c.woodDark), 0.025 * size, 0.7 * size, 0.025 * size, 0, 0.75 * size, 0);
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand();
      const r = (0.12 + rand() * 0.18) * size;
      const y = (0.75 + rand() * 0.7) * size;
      const s = (0.18 + rand() * 0.12) * size;
      const leaf = part(g, ico, std(c.leaves[i % c.leaves.length], { flat: true, rough: 0.7 }), s, s * 1.3, s, Math.cos(a) * r, y, Math.sin(a) * r);
      leaf.rotation.set(rand(), rand(), rand());
    }
    part(g, ico, std(c.leaves[1], { flat: true }), 0.26 * size, 0.32 * size, 0.26 * size, 0, 1.45 * size, 0);
    return g;
  };

  const potted = createPlants(track, onLoaded, simplePlant);
  const floorKinds: PlantKind[] = ["tall", "calathea", "anthurium"];
  let plantCount = 0;
  const plant = (size = 1) => {
    const g = new THREE.Group();
    shadow(g, 0.55 * size, 0.55 * size);
    g.add(potted(floorKinds[plantCount++ % floorKinds.length], size, rand() * Math.PI * 2));
    return g;
  };
  /** Petite plante de table, posée à la hauteur y */
  const tablePlant = (g: THREE.Group, x: number, y: number, z: number, size = 1) => {
    const p = potted("small", size, rand() * Math.PI * 2);
    p.position.set(x, y, z);
    g.add(p);
  };

  const bookshelf = (w = 1.5, h = 2.2) => {
    const g = new THREE.Group();
    const d = 0.38;
    shadow(g, w, d);
    const wood = std(c.wood, { rough: 0.65 });
    [-1, 1].forEach((s) => part(g, box, wood, 0.04, h, d, s * (w / 2 - 0.02), h / 2, 0));
    part(g, box, std(c.woodDark), w - 0.02, h - 0.02, 0.02, 0, h / 2, -d / 2 + 0.012); // en retrait des montants
    const shelves = 5;
    for (let i = 0; i <= shelves; i++) {
      const y = 0.05 + (i * (h - 0.1)) / shelves;
      part(g, box, wood, w - 0.04, 0.03, d, 0, y, 0);
      if (i === shelves) break;
      // Livres de hauteurs et couleurs variées, parfois un objet
      let x = -w / 2 + 0.06;
      const end = w / 2 - 0.06 - rand() * 0.25;
      while (x < end) {
        const bw = 0.03 + rand() * 0.04;
        const bh = 0.22 + rand() * 0.14;
        const book = part(g, box, std(c.books[Math.floor(rand() * c.books.length)], { rough: 0.7 }), bw, bh, 0.22 + rand() * 0.06, x + bw / 2, y + 0.015 + bh / 2, 0.02);
        if (rand() < 0.08) book.rotation.z = 0.2;
        x += bw + 0.004;
      }
      if (rand() < 0.5) part(g, sphere, std(accent, { rough: 0.4 }), 0.07, 0.07, 0.07, end + 0.12, y + 0.085, 0.02);
    }
    return g;
  };

  const desk = () => {
    const g = new THREE.Group();
    shadow(g, 1.6, 0.75);
    const wood = std(c.wood, { rough: 0.55 });
    const metal = std(c.metal, { metal: 0.6, rough: 0.4 });
    part(g, box, wood, 1.6, 0.05, 0.75, 0, 0.75, 0);
    [-1, 1].forEach((s) => {
      part(g, box, metal, 0.05, 0.73, 0.05, s * 0.74, 0.365, 0.3);
      part(g, box, metal, 0.05, 0.73, 0.05, s * 0.74, 0.365, -0.3);
    });
    // Écran : lignes de code sur fond sombre
    const sc = document.createElement("canvas");
    sc.width = 256;
    sc.height = 160;
    const ctx = sc.getContext("2d")!;
    ctx.fillStyle = c.screen;
    ctx.fillRect(0, 0, 256, 160);
    const cols = [accent, "#7fb3d5", "#9ccc65", "#e0e0e0", "#ce93d8"];
    for (let i = 0; i < 11; i++) {
      ctx.fillStyle = cols[Math.floor(rand() * cols.length)];
      ctx.fillRect(14 + (i % 3) * 12, 12 + i * 13, 40 + rand() * 150, 5);
    }
    const tex = track(new THREE.CanvasTexture(sc));
    tex.colorSpace = THREE.SRGBColorSpace;
    part(g, box, metal, 0.06, 0.25, 0.06, 0, 0.9, -0.2);
    part(g, box, metal, 0.25, 0.02, 0.16, 0, 0.785, -0.2);
    part(g, box, metal, 0.78, 0.48, 0.03, 0, 1.2, -0.22);
    const screen = new THREE.Mesh(plane, track(new THREE.MeshBasicMaterial({ map: tex })));
    screen.scale.set(0.74, 0.44, 1);
    screen.position.set(0, 1.2, -0.204);
    g.add(screen);
    part(g, box, std("#d9d6d0", { rough: 0.5 }), 0.44, 0.02, 0.14, 0, 0.785, 0.12);
    part(g, cyl, std(accent, { rough: 0.4 }), 0.045, 0.1, 0.045, 0.55, 0.825, 0.1);
    // Lampe de bureau
    part(g, cyl, metal, 0.08, 0.02, 0.08, -0.6, 0.785, -0.15);
    part(g, cylLow, metal, 0.012, 0.45, 0.012, -0.6, 1.0, -0.15);
    const shade = part(g, cone, std(accent, { rough: 0.6 }), 0.09, 0.12, 0.09, -0.52, 1.22, -0.1);
    shade.rotation.z = -0.7;
    (shade.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    return g;
  };

  const chair = (fabric: string) => {
    const g = new THREE.Group();
    shadow(g, 0.6, 0.6);
    const metal = std(c.metal, { metal: 0.6, rough: 0.4 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const leg = part(g, box, metal, 0.04, 0.03, 0.3, Math.sin(a) * 0.15, 0.04, Math.cos(a) * 0.15);
      leg.rotation.y = a;
    }
    part(g, cylLow, metal, 0.03, 0.38, 0.03, 0, 0.25, 0);
    part(g, box, std(fabric, { rough: 0.9 }), 0.5, 0.08, 0.48, 0, 0.47, 0);
    part(g, box, std(fabric, { rough: 0.9 }), 0.48, 0.55, 0.07, 0, 0.82, -0.23).rotation.x = 0.1;
    return g;
  };

  const bench = () => {
    const g = new THREE.Group();
    shadow(g, 1.8, 0.5);
    part(g, box, std(c.wood, { rough: 0.55 }), 1.8, 0.07, 0.48, 0, 0.45, 0);
    [-1, 1].forEach((s) => part(g, box, std(c.metal, { metal: 0.6 }), 0.06, 0.42, 0.42, s * 0.75, 0.21, 0));
    return g;
  };

  const consoleTable = () => {
    const g = new THREE.Group();
    shadow(g, 1.3, 0.38);
    part(g, box, std(c.wood, { rough: 0.55 }), 1.3, 0.04, 0.36, 0, 0.82, 0);
    legs(g, 1.3, 0.36, 0.82, std(c.metal, { metal: 0.6 }), 0.018);
    tablePlant(g, -0.4, 0.84, 0, 1.25);
    part(g, sphere, std(accent, { rough: 0.35 }), 0.09, 0.09, 0.09, 0.35, 0.93, 0);
    part(g, box, std(c.books[2]), 0.28, 0.05, 0.2, 0.05, 0.865, 0);
    return g;
  };

  /** Grand bureau vu de face : panneau avant, plateau, lampe, carnet, plante et plaque nominative */
  const receptionDesk = () => {
    const g = new THREE.Group();
    const w = 2.3;
    const d = 0.85;
    shadow(g, w, d);
    const wood = std(c.wood, { rough: 0.5 });
    const dark = std(c.woodDark, { rough: 0.6 });
    part(g, box, wood, w, 0.06, d, 0, 0.76, 0);
    [-1, 1].forEach((s) => part(g, box, dark, 0.06, 0.73, d - 0.04, s * (w / 2 - 0.05), 0.365, 0));
    part(g, box, dark, w - 0.1, 0.62, 0.04, 0, 0.42, d / 2 - 0.06); // panneau avant
    part(g, box, std(accent, { rough: 0.35, metal: 0.3 }), w - 0.1, 0.03, 0.045, 0, 0.6, d / 2 - 0.05); // filet d'accent
    // Plaque nominative, carnet ouvert et stylo
    part(g, box, std("#1d1d1f", { rough: 0.3 }), 0.5, 0.09, 0.03, 0, 0.835, d / 2 - 0.12).rotation.x = -0.35;
    part(g, box, std(accent, { rough: 0.3, metal: 0.6 }), 0.42, 0.025, 0.006, 0, 0.84, d / 2 - 0.1).rotation.x = -0.35;
    part(g, box, std("#f4f1ea", { rough: 0.8 }), 0.42, 0.012, 0.3, -0.35, 0.796, 0.08).rotation.y = 0.12;
    part(g, box, std("#e7e2d8", { rough: 0.8 }), 0.2, 0.014, 0.3, -0.25, 0.798, 0.09).rotation.y = 0.12;
    part(g, cyl, std(accent, { rough: 0.3, metal: 0.5 }), 0.008, 0.16, 0.008, -0.18, 0.81, 0.05).rotation.set(Math.PI / 2, 0, 0.9);
    // Écran tourné vers le fauteuil (on en voit le dos), lampe de bureau, tasse
    const metal = std(c.metal, { metal: 0.6, rough: 0.4 });
    part(g, box, metal, 0.05, 0.16, 0.05, 0.78, 0.86, -0.12);
    part(g, box, std("#2b2b2e", { rough: 0.4, metal: 0.3 }), 0.58, 0.36, 0.035, 0.78, 1.07, -0.12).rotation.y = 0.5;
    part(g, cyl, metal, 0.08, 0.02, 0.08, -0.85, 0.8, -0.2);
    part(g, cylLow, metal, 0.012, 0.45, 0.012, -0.85, 1.02, -0.2);
    const shade = part(g, cone, std(accent, { rough: 0.6 }), 0.09, 0.12, 0.09, -0.77, 1.24, -0.12);
    shade.rotation.z = -0.7;
    (shade.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    part(g, cyl, std("#efe8dc", { rough: 0.3 }), 0.045, 0.1, 0.045, 0.42, 0.84, 0.12);
    tablePlant(g, 1.0, 0.79, 0.2, 1);
    return g;
  };

  /** Fauteuil de direction à haut dossier */
  const officeChair = (fabric: string) => {
    const g = chair(fabric);
    part(g, box, std(fabric, { rough: 0.9 }), 0.5, 0.42, 0.08, 0, 1.25, -0.27).rotation.x = 0.12;
    return g;
  };

  /** Fauteuil visiteur : assise rembourrée, accoudoirs, pieds bois */
  const guestChair = (fabric: string) => {
    const g = new THREE.Group();
    shadow(g, 0.7, 0.7);
    const f = std(fabric, { rough: 0.95 });
    legs(g, 0.66, 0.62, 0.3, std(c.woodDark), 0.022);
    part(g, box, f, 0.66, 0.16, 0.62, 0, 0.38, 0);
    part(g, box, f, 0.66, 0.5, 0.14, 0, 0.7, -0.26).rotation.x = -0.1;
    [-1, 1].forEach((s) => part(g, box, f, 0.1, 0.22, 0.56, s * 0.3, 0.55, 0.0));
    return g;
  };

  const pendant = (x: number, z: number) => {
    const g = new THREE.Group();
    part(g, cylLow, std(c.metal), 0.008, 0.9, 0.008, 0, H - 0.45, 0);
    const shade = part(g, cone, std(c.shade, { rough: 0.7, metal: 0.2 }), 0.28, 0.3, 0.28, 0, H - 1.0, 0);
    (shade.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    part(g, sphere, basic(c.bulb), 0.07, 0.07, 0.07, 0, H - 1.12, 0);
    g.position.set(x, 0, z);
    scene.add(g);
  };

  const rug = (_room: RoomGeom, w: number, d: number, x: number, z: number, style: number) => {
    const [base, line] = c.rug[style % c.rug.length];
    const cv = document.createElement("canvas");
    cv.width = 256;
    cv.height = 384;
    const ctx = cv.getContext("2d")!;
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 384);
    ctx.strokeStyle = line;
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, 228, 356);
    ctx.lineWidth = 2;
    ctx.strokeRect(26, 26, 204, 332);
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(128, 70 + i * 45);
      ctx.lineTo(176, 92 + i * 45);
      ctx.lineTo(128, 114 + i * 45);
      ctx.lineTo(80, 92 + i * 45);
      ctx.closePath();
      ctx.stroke();
    }
    const tex = track(new THREE.CanvasTexture(cv));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const m = new THREE.Mesh(plane, track(new THREE.MeshBasicMaterial({ map: tex })));
    m.rotation.x = -Math.PI / 2;
    m.scale.set(w, d, 1);
    m.position.set(x, 0.008, z);
    scene.add(m);
  };

  // ── Aménagement salle par salle ──────────────────────────────────────────
  // Un meuble contre le mur x = ±HALF_W regarde vers le centre de la pièce
  const faceFromWall = (sign: number) => (sign > 0 ? -Math.PI / 2 : Math.PI / 2);
  const W = HALF_W;

  const keys = layout.rooms.map((r) => r.key);
  const salon = salonOf(keys);
  const hoops = hoopsRoomOf(keys);
  layout.rooms.forEach((room, i) => {
    const zc = (room.z0 + room.z1) / 2;
    const len = room.z0 - room.z1;
    const fabric = c.fabrics[i % c.fabrics.length];
    // Mur libre (opposé au panneau) pour les salles à panneau latéral
    const opp = room.side === "left" ? 1 : room.side === "right" ? -1 : 1;

    // Suspensions au-dessus du mobilier, hors du passage de la caméra
    const px = room.key === "projects" ? W - 2.3 : opp * 2.7;
    if (room.key !== "hero") {
      pendant(px, zc - len / 4);
      pendant(px, zc + len / 4);
    }

    if (room.key === "hero") return; // le hall reproduit l'affiche, sans mobilier
    // Plantes dans les angles (jamais devant une porte)
    place(plant(1.1), -W + 0.5, room.z0 - 0.6, 0);
    place(plant(1.1), W - 0.5, room.z0 - 0.6, 0);
    // Le bureau final a des bibliothèques dans les angles du fond
    const office = room.doorX === null && room.key === "contact";
    const farRightFree = !office && (room.doorX === null || room.doorX + 1.1 < W - 0.8);
    const farLeftFree = !office && (room.doorX === null || room.doorX - 1.1 > -W + 0.8);
    if (farLeftFree) place(plant(1.25), -W + 0.5, room.z1 + 0.55, 0);
    if (farRightFree) place(plant(1.25), W - 0.5, room.z1 + 0.55, 0);

    if (room.key === salon) {
      // Coin canapé côté entrée ; le reste du mur est pris par la pelouse de penaltys
      const zs = gameCenterZ(room) + 4;
      rug(room, 2.8, 2.6, opp * (W - 1.6), zs, i);
      place(sofa(2.1, fabric), opp * (W - 0.55), zs, faceFromWall(opp));
      place(coffeeTable(), opp * (W - 1.75), zs, faceFromWall(opp));
      return;
    }

    if (room.key === hoops) {
      // Coin travail côté entrée ; le terrain de basket occupe le reste du mur
      const zs = gameCenterZ(room) + 4;
      place(desk(), opp * (W - 0.42), zs, faceFromWall(opp));
      place(chair(fabric), opp * (W - 1.2), zs, faceFromWall(opp) + Math.PI - 0.2);
      return;
    }

    switch (room.key) {
      case "about": {
        rug(room, 3, 4, opp * 2.2, zc + 0.8, 1);
        place(sofa(1.0, fabric), opp * (W - 0.55), zc + 1.6, faceFromWall(opp));
        place(sideTable(), opp * (W - 0.4), zc + 0.6, 0);
        place(floorLamp(), opp * (W - 0.4), zc + 2.5, 0);
        place(bookshelf(1.5, 2.2), opp * (W - 0.21), zc - 2.2, faceFromWall(opp));
        break;
      }
      case "services": {
        place(desk(), opp * (W - 0.42), zc + 0.8, faceFromWall(opp));
        place(chair(fabric), opp * (W - 1.2), zc + 0.8, faceFromWall(opp) + Math.PI + 0.3);
        place(bookshelf(1.2, 2.0), opp * (W - 0.21), zc - 1.8, faceFromWall(opp));
        place(floorLamp(), opp * (W - 0.4), zc + 2.4, 0);
        rug(room, 2.4, 3.2, opp * 2.6, zc + 0.8, 2);
        break;
      }
      case "skills": {
        place(bookshelf(1.6, 2.4), opp * (W - 0.21), zc + 1.9, faceFromWall(opp));
        place(bookshelf(1.6, 2.4), opp * (W - 0.21), zc - 0.1, faceFromWall(opp));
        place(sofa(1.0, fabric), opp * (W - 0.55), zc - 2.4, faceFromWall(opp));
        rug(room, 3, 3.6, opp * 2.4, zc, 3);
        break;
      }
      case "projects": {
        // Bancs de galerie face aux cadres, petites plantes entre les cadres
        for (let z = room.z0 - 8; z > room.z1 + 2; z -= 7) place(bench(), W - 2.3, z, Math.PI / 2);
        layout.frames.forEach((f, k) => {
          if (k < layout.frames.length - 1) place(plant(0.75), -W + 0.35, f.center.z - 1.8, 0);
        });
        break;
      }
      case "parcours":
      case "testimonials": {
        rug(room, 3.2, 4.4, opp * 2.3, zc + 0.6, i);
        place(sofa(2.1, fabric), opp * (W - 0.55), zc + 0.6, faceFromWall(opp));
        place(coffeeTable(), opp * (W - 1.7), zc + 0.6, faceFromWall(opp));
        place(floorLamp(), opp * (W - 0.4), zc + 2.2, 0);
        place(sideTable(), opp * (W - 0.4), zc - 1.0, 0);
        break;
      }
      case "formation": {
        place(desk(), opp * (W - 0.42), zc + 1.2, faceFromWall(opp));
        place(chair(fabric), opp * (W - 1.2), zc + 1.2, faceFromWall(opp) + Math.PI - 0.2);
        place(bookshelf(1.5, 2.2), opp * (W - 0.21), zc - 1.4, faceFromWall(opp));
        rug(room, 2.6, 3.4, opp * 2.4, zc + 1.0, 1);
        break;
      }
      case "contact": {
        // Bureau de réception face au visiteur, sous l'affiche « Commencer »
        const zd = room.z1 + 1.55;
        rug(room, 4.2, 3.6, 0, zd + 0.6, 0);
        place(officeChair(fabric), 0, room.z1 + OFFICE_CHAIR, 0);
        place(receptionDesk(), 0, zd, 0);
        place(guestChair(c.fabrics[(i + 2) % c.fabrics.length]), -1.25, zd + 1.35, Math.PI - 0.35);
        place(guestChair(c.fabrics[(i + 2) % c.fabrics.length]), 1.25, zd + 1.35, Math.PI + 0.35);
        place(bookshelf(1.4, 2.3), -W + 1.0, room.z1 + 0.21, 0);
        place(bookshelf(1.4, 2.3), W - 1.0, room.z1 + 0.21, 0);
        place(floorLamp(), -2.75, room.z1 + 0.5, 0);
        place(floorLamp(), 2.75, room.z1 + 0.5, 0);
        place(sofa(1.9, c.fabrics[(i + 1) % c.fabrics.length]), -W + 0.55, zc + 1.6, faceFromWall(-1));
        place(sideTable(), -W + 0.4, zc + 0.3, 0);
        place(consoleTable(), W - 0.22, zc + 1.2, faceFromWall(1));
        break;
      }
    }
  });
  return obstacles;
}

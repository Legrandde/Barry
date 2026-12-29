// Personnages réalistes de la visite (corps Microsoft Rocketbox, licence MIT), chargés en arrière-plan :
// la visite s'ouvre sans les attendre. Fichiers simples (.json + .bin + .webp), compatibles avec la CSP.
// Repère : pieds en y = 0, il regarde vers +z, sa gauche est du côté +x. Chaque os au repos descend
// le long du membre (−y), son avant vers +z : l'animation ne dépend pas de la pose du modèle.
import * as THREE from "three";

type Track = <T extends { dispose: () => void }>(o: T) => T;

export interface AvatarLook {
  /** Dossier du modèle dans public/models */
  model: "barry" | "rival";
  /** Lunettes et écouteurs */
  signature: boolean;
  gloves: string;
}

export const BARRY: AvatarLook = { model: "barry", signature: true, gloves: "#f59e0b" };

// ── Squelette, commun aux deux modèles ────────────────────────────────────────
export const HIPS_Y = 0.895;
export const ANKLE = 0.099;
export const THIGH = 0.399;
export const SHIN = 0.397;
export const UPPER_ARM = 0.286;
export const FOREARM = 0.271;
export const SHOULDER = [0.21, 1.428] as const;

type Side<T extends string> = `${T}L` | `${T}R`;
export type BoneName = "hips" | "spine" | "chest" | "neck" | "head" | Side<"eye" | "clav" | "arm" | "fore" | "twist" | "hand" | "fing" | "tip" | "index" | "itip" | "thigh" | "shin" | "foot">;

/** [os, parent, décalage] ; « * » : un os de chaque côté (valeurs de gauche) */
const RIG: Array<[string, string | null, number, number, number]> = [
  ["hips", null, 0, HIPS_Y, 0],
  ["spine", "hips", 0, 0.1203, -0.0016],
  ["chest", "spine", 0, 0.153, -0.0069],
  ["neck", "chest", 0, 0.3524, -0.0036],
  ["head", "neck", 0, 0.0662, 0.0203],
  ["eye*", "head", 0.0389, 0.1175, 0.0961],
  ["clav*", "chest", 0.0728, 0.291, -0.0151],
  ["arm*", "clav*", 0.1376, -0.0313, -0.0018],
  ["fore*", "arm*", 0, -UPPER_ARM, 0],
  ["twist*", "fore*", 0, -FOREARM / 2, 0],
  ["hand*", "fore*", 0, -FOREARM, 0],
  ["fing*", "hand*", 0.0004, -0.0922, -0.0112],
  ["tip*", "fing*", -0.0129, -0.0311, 0.0019],
  ["index*", "hand*", -0.0053, -0.0906, 0.0342],
  ["itip*", "index*", -0.0074, -0.0303, 0.0027],
  ["thigh*", "hips", 0.0884, 0, 0],
  ["shin*", "thigh*", 0, -THIGH, 0],
  ["foot*", "shin*", 0, -SHIN, 0],
];

export interface Avatar {
  group: THREE.Group;
  bones: Record<BoneName, THREE.Bone>;
  /** 0 = yeux ouverts, 1 = fermés */
  blink: (k: number) => void;
  /** 0 = bouche fermée, 1 = ouverte ; round : son « o » plutôt que « a » */
  mouth: (k: number, round?: number) => void;
  smile: (k: number) => void;
  gloves: (on: boolean) => void;
  /** Appelé quand le modèle vient de s'afficher */
  onReady?: () => void;
}

// ── Lecture des modèles ───────────────────────────────────────────────────────
type Part = "body" | "head" | "hair";
interface ModelFile {
  count: number;
  min: number[];
  step: number[];
  morphStep: number;
  /** nom → [position dans le fichier, nombre de valeurs] */
  data: Record<string, [number, number]>;
  parts: Array<[Part, number, number]>;
  bones: Array<{ name: BoneName; parent: BoneName | null; offset: number[]; at: number[]; basis: number[] }>;
}
const MORPHS = ["blink", "aa", "oh", "smile", "brow"] as const;

function readGeometry(m: ModelFile, bin: ArrayBuffer): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const u8 = (k: string) => new Uint8Array(bin, ...m.data[k]);
  const u16 = (k: string) => new Uint16Array(bin, ...m.data[k]);
  const quantized = u16("pos");
  const pos = new Float32Array(m.count * 3);
  for (let i = 0; i < pos.length; i++) pos[i] = m.min[i % 3] + quantized[i] * m.step[i % 3];
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(bin, ...m.data.nor), 3, true));
  g.setAttribute("uv", new THREE.BufferAttribute(u16("uv"), 2, true));
  g.setAttribute("skinIndex", new THREE.BufferAttribute(u8("si"), 4));
  g.setAttribute("skinWeight", new THREE.BufferAttribute(u8("sw"), 4, true));
  g.setIndex(new THREE.BufferAttribute(u16("idx"), 1));
  // Expressions : seuls les sommets du visage qui bougent sont enregistrés
  const moved = u16("mv");
  g.morphTargetsRelative = true;
  g.morphAttributes.position = MORPHS.map((name) => {
    const d = new Int16Array(bin, ...m.data[`m_${name}`]);
    const full = new Float32Array(m.count * 3);
    moved.forEach((v, i) => {
      for (let q = 0; q < 3; q++) full[v * 3 + q] = d[i * 3 + q] * m.morphStep;
    });
    return new THREE.BufferAttribute(full, 3);
  });
  m.parts.forEach(([, start, count], i) => g.addGroup(start, count, i));
  return g;
}

/** Liseré de lumière sur les contours : la silhouette se détache même dans une pièce sombre */
function rim<T extends THREE.MeshStandardMaterial>(mat: T, strength: number): T {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `outgoingLight += vec3(1.0, 0.93, 0.84) * ${strength.toFixed(3)} * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.5);\n#include <opaque_fragment>`
    );
  };
  mat.customProgramCacheKey = () => `rim${strength}`;
  return mat;
}

/** Lunettes (monture arrondie, verres teintés) et écouteurs, en centimètres dans le repère du modèle */
function accessories(track: Track): THREE.Group {
  const g = new THREE.Group();
  const frame = track(new THREE.MeshStandardMaterial({ color: "#141416", roughness: 0.32 }));
  const glass = track(new THREE.MeshPhysicalMaterial({ color: "#3f63d8", transparent: true, opacity: 0.13, roughness: 0.06, metalness: 0.1, clearcoat: 1, depthWrite: false }));
  const pod = track(new THREE.MeshStandardMaterial({ color: "#f7f7f7", roughness: 0.28 }));
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(track(geo), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    g.add(m);
  };
  const lens = (hw: number, hh: number, r: number) => {
    const p = new THREE.Shape();
    p.moveTo(-hw + r, -hh);
    p.lineTo(hw - r, -hh);
    p.quadraticCurveTo(hw, -hh, hw, -hh + r);
    p.lineTo(hw, hh - r * 0.6);
    p.quadraticCurveTo(hw, hh, hw - r * 0.6, hh);
    p.lineTo(-hw + r * 0.6, hh);
    p.quadraticCurveTo(-hw, hh, -hw, hh - r * 0.6);
    p.lineTo(-hw, -hh + r);
    p.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
    return p;
  };
  const [X, Y, Z, TURN] = [3.72, 170.15, 11.45, 0.16];
  for (const s of [1, -1]) {
    const outer = lens(2.95, 2.12, 1.5);
    outer.holes.push(lens(2.77, 1.94, 1.36));
    add(new THREE.ExtrudeGeometry(outer, { depth: 0.28, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 8 }), frame, s * X, Y, Z, 0, s * TURN);
    add(new THREE.BoxGeometry(4.3, 0.24, 0.36), frame, s * X, Y + 2.02, Z + 0.14, 0, s * TURN);
    add(new THREE.ShapeGeometry(lens(2.79, 1.96, 1.36), 8), glass, s * X, Y, Z + 0.14, 0, s * TURN);
    // Branche : de la charnière au-dessus de l'oreille
    const a = new THREE.Vector3(s * 6.72, Y + 1.35, Z - 0.35);
    const b = new THREE.Vector3(s * 8.5, Y + 0.75, -0.4);
    const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.5, a.distanceTo(b))), frame);
    arm.position.copy(a).lerp(b, 0.5);
    arm.lookAt(b);
    g.add(arm);
    // Écouteur : coque dans l'oreille, tige vers le bas
    add(new THREE.SphereGeometry(0.72, 18, 14), pod, s * 8.05, 166.9, 2.3);
    add(new THREE.CapsuleGeometry(0.3, 1.9, 5, 12), pod, s * 8.32, 165.6, 2.75, -0.22, 0, s * 0.14);
  }
  add(new THREE.CapsuleGeometry(0.17, 1.35, 4, 8), frame, 0, Y + 1.0, Z + 0.42, 0, 0, Math.PI / 2);
  g.scale.setScalar(0.01);
  return g;
}

const GLOVED = 0.55;

/** Gant de gardien, posé sur la main (origine au poignet, doigts vers −y, paume vers `-side`) */
function glove(track: Track, color: string, side: number): THREE.Group {
  const g = new THREE.Group();
  const shell = rim(track(new THREE.MeshStandardMaterial({ color, roughness: 0.6 })), 0.15);
  const pale = rim(track(new THREE.MeshStandardMaterial({ color: "#f4f4f2", roughness: 0.55 })), 0.15);
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, rz = 0, scale?: [number, number, number]) => {
    const m = new THREE.Mesh(track(geo), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, 0, rz);
    if (scale) m.scale.set(...scale);
    g.add(m);
  };
  add(new THREE.SphereGeometry(0.058, 22, 16), shell, 0, -0.066, 0.006, 0, 0, [0.5, 1.08, 0.92]);
  add(new THREE.CylinderGeometry(0.039, 0.037, 0.06, 20), pale, 0, 0.006, 0);
  add(new THREE.SphereGeometry(0.05, 18, 12), pale, side * 0.013, -0.066, 0.006, 0, 0, [0.42, 0.8, 0.7]);
  [0.088, 0.097, 0.093, 0.075].forEach((len, f) => add(new THREE.CapsuleGeometry(0.0155, len - 0.02, 6, 12), shell, -side * 0.005, -0.1 - len / 2, 0.043 - f * 0.026, 0.05 - f * 0.05, side * -0.1));
  add(new THREE.CapsuleGeometry(0.0165, 0.052, 6, 12), shell, -side * 0.012, -0.062, 0.066, -0.6, side * -0.12);
  return g;
}

export function buildAvatar(look: AvatarLook, track: Track): Avatar {
  const group = new THREE.Group();
  const bones = {} as Record<BoneName, THREE.Bone>;
  for (const [name, parent, x, y, z] of RIG) {
    for (const s of name.endsWith("*") ? ["L", "R"] : [""]) {
      const b = new THREE.Bone();
      b.position.set(s === "R" ? -x : x, y, z);
      bones[name.replace("*", s) as BoneName] = b;
      (parent ? bones[parent.replace("*", s) as BoneName] : group).add(b);
    }
  }

  const gloves = (["L", "R"] as const).map((s) => {
    const g = glove(track, look.gloves, s === "L" ? 1 : -1);
    g.visible = false;
    g.scale.setScalar(1 / GLOVED);
    bones[`hand${s}`].add(g);
    return g;
  });
  let mesh: THREE.SkinnedMesh | null = null;
  const morph = (name: (typeof MORPHS)[number], v: number) => {
    if (mesh) mesh.morphTargetInfluences![MORPHS.indexOf(name)] = v;
  };

  // ── Chargement ───────────────────────────────────────────────────────────
  const abort = new AbortController();
  track({ dispose: () => abort.abort() });
  const dir = `${import.meta.env.BASE_URL}models/${look.model}/`;
  const file = async (name: string) => {
    const r = await fetch(dir + name, { signal: abort.signal });
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    return r;
  };
  const loader = new THREE.TextureLoader();
  const texture = (name: string, color = false) =>
    loader.loadAsync(`${dir}${name}.webp`).then((t) => {
      if (color) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    });
  const avatar: Avatar = {
    group,
    bones,
    blink: (k) => morph("blink", k),
    mouth: (k, round = 0) => {
      morph("aa", k * (1 - round) * 0.75);
      morph("oh", k * round);
    },
    smile: (k) => morph("smile", k),
    gloves: (on) => {
      gloves.forEach((g) => (g.visible = on));
      // La main rentre dans le gant
      bones.handL.scale.setScalar(on ? GLOVED : 1);
      bones.handR.scale.setScalar(on ? GLOVED : 1);
    },
  };
  const load = async () => {
    const barry = look.model === "barry";
    const [model, bin, body, bodyNormal, head, extra] = await Promise.all([
      file("model.json").then((r) => r.json() as Promise<ModelFile>),
      file("model.bin").then((r) => r.arrayBuffer()),
      texture("body", true),
      texture("body-normal"),
      texture("head", true),
      texture(barry ? "head-normal" : "hair", !barry),
    ]);
    const textures = [body, bodyNormal, head, extra];
    // Visite quittée pendant le chargement : `track` ne sera plus vidé
    if (abort.signal.aborted) return textures.forEach((t) => t.dispose());
    textures.forEach(track);

    const make = (o: THREE.MeshStandardMaterialParameters, r: number) => rim(track(new THREE.MeshStandardMaterial(o)), r);
    const materials: Record<Part, () => THREE.Material> = {
      body: () => make({ map: body, normalMap: bodyNormal, roughness: 0.8 }, 0.1),
      head: () => make({ map: head, roughness: 0.62, ...(barry ? { normalMap: extra, normalScale: new THREE.Vector2(0.55, 0.55) } : {}) }, 0.07),
      hair: () => make({ map: extra, roughness: 0.85, alphaTest: 0.35, side: THREE.DoubleSide }, 0.05),
    };
    // Le modèle est enregistré bras écartés : chaque os y a sa position et son orientation
    const inverses = model.bones.map(({ name, offset, at, basis: b }) => {
      bones[name].position.fromArray(offset);
      const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5]), new THREE.Vector3(b[6], b[7], b[8]));
      return m.setPosition(at[0], at[1], at[2]).invert();
    });
    const skin = new THREE.SkinnedMesh(track(readGeometry(model, bin)), model.parts.map(([part]) => materials[part]()));
    skin.frustumCulled = false;
    skin.bind(track(new THREE.Skeleton(model.bones.map((b) => bones[b.name]), inverses)), new THREE.Matrix4());
    skin.bindMode = THREE.AttachedBindMode;
    group.add(skin);
    if (look.signature) {
      const extras = accessories(track);
      extras.position.fromArray(model.bones.find((b) => b.name === "head")!.at).negate();
      bones.head.add(extras);
    }
    group.traverse((o) => (o.layers.mask = group.layers.mask));
    mesh = skin;
    morph("smile", 0.25);
    avatar.onReady?.();
  };
  load().catch((e: unknown) => {
    // La visite reste complète sans lui (textes et boutons du guide compris)
    if (!abort.signal.aborted) console.warn("Personnage non chargé", e);
  });

  return avatar;
}

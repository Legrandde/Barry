// Plantes en pot réalistes (modèles Poly Haven, CC0), chargées en arrière-plan : la visite s'ouvre
// sans les attendre. Fichiers .gltf + textures séparées : ni WebAssembly ni blob:, donc compatibles
// avec la politique de sécurité (CSP) du site.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

type Track = <T extends { dispose: () => void }>(o: T) => T;

export type PlantKind = "tall" | "calathea" | "anthurium" | "small";

/** Hauteur visée (m) pour une taille de 1 ; `pot` : le modèle n'a pas de pot, on lui en tourne un. */
const SPECS: Record<PlantKind, { dir: string; height: number; pot?: { color: string; r: number; h: number } }> = {
  tall: { dir: "plant-tall", height: 1.4 },
  calathea: { dir: "calathea", height: 0.85, pot: { color: "#d9d2c5", r: 0.24, h: 0.42 } },
  anthurium: { dir: "anthurium", height: 0.8, pot: { color: "#b0633f", r: 0.23, h: 0.4 } },
  small: { dir: "plant-small", height: 0.3 },
};

/** Pot en céramique tourné : pied, galbe, lèvre arrondie et intérieur creux. */
function potProfile(r: number, h: number): THREE.Vector2[] {
  const pts: Array<[number, number]> = [
    [0, 0],
    [0.66, 0],
    [0.7, 0.03],
    [0.82, 0.3],
    [0.93, 0.62],
    [0.98, 0.86],
    [1.0, 0.95],
    [0.99, 0.99],
    [0.95, 1.0],
    [0.91, 0.98],
    [0.89, 0.9],
    [0.88, 0.84],
  ];
  return pts.map(([x, y]) => new THREE.Vector2(x * r, y * h));
}

export function createPlants(track: Track, onLoaded: () => void, fallback: (size: number) => THREE.Object3D) {
  let disposed = false;
  track({ dispose: () => (disposed = true) });
  const loader = new GLTFLoader();
  const waiting = new Map<PlantKind, Array<(model: THREE.Object3D | null) => void>>();
  const loaded = new Map<PlantKind, THREE.Object3D | null>();
  const soilMat = track(new THREE.MeshStandardMaterial({ color: "#33251b", roughness: 1 }));

  const prepare = (kind: PlantKind, scene: THREE.Object3D): THREE.Object3D => {
    const spec = SPECS[kind];
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      track(o.geometry as THREE.BufferGeometry);
      const mat = o.material as THREE.MeshStandardMaterial;
      track(mat);
      [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.aoMap].forEach((t) => {
        if (!t) return;
        t.anisotropy = 4;
        track(t);
      });
    });
    // Mise à l'échelle sur la hauteur, base posée à y = 0
    const box = new THREE.Box3().setFromObject(scene);
    const k = spec.height / (box.max.y - box.min.y);
    scene.scale.multiplyScalar(k);
    scene.position.multiplyScalar(k);
    scene.position.y -= box.min.y * k;
    const g = new THREE.Group();
    g.add(scene);
    if (spec.pot) {
      const { r, h, color } = spec.pot;
      scene.position.y += h * 0.82;
      const mat = track(new THREE.MeshStandardMaterial({ color, roughness: 0.38, side: THREE.DoubleSide }));
      g.add(new THREE.Mesh(track(new THREE.LatheGeometry(potProfile(r, h), 40)), mat));
      const soil = new THREE.Mesh(track(new THREE.CircleGeometry(r * 0.89, 28)), soilMat);
      soil.rotation.x = -Math.PI / 2;
      soil.position.y = h * 0.86;
      g.add(soil);
    }
    return g;
  };

  const request = (kind: PlantKind, ready: (model: THREE.Object3D | null) => void) => {
    if (loaded.has(kind)) return ready(loaded.get(kind)!);
    const queue = waiting.get(kind);
    if (queue) return void queue.push(ready);
    waiting.set(kind, [ready]);
    const done = (model: THREE.Object3D | null) => {
      loaded.set(kind, model);
      waiting.get(kind)?.forEach((fn) => fn(model));
      waiting.delete(kind);
      onLoaded();
    };
    loader.load(
      `${import.meta.env.BASE_URL}models/${SPECS[kind].dir}/model.gltf`,
      (gltf) => {
        const model = prepare(kind, gltf.scene);
        // Visite quittée pendant le chargement : `track` ne sera plus vidé, on libère tout de suite
        if (disposed) {
          model.traverse((o) => {
            if (!(o instanceof THREE.Mesh)) return;
            o.geometry.dispose();
            const m = o.material as THREE.MeshStandardMaterial;
            [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap].forEach((t) => t?.dispose());
            m.dispose();
          });
          return;
        }
        done(model);
      },
      undefined,
      () => {
        if (!disposed) done(null);
      }
    );
  };

  /** Emplacement de plante : le modèle y apparaît dès qu'il est chargé (plante simplifiée en cas d'échec). */
  return (kind: PlantKind, size = 1, turn = 0): THREE.Group => {
    const g = new THREE.Group();
    request(kind, (model) => {
      const m = model ? model.clone() : kind === "small" ? null : fallback(size);
      if (!m) return;
      if (model) m.scale.setScalar(size);
      m.rotation.y = turn;
      g.add(m);
    });
    return g;
  };
}

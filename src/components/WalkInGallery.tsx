// Galerie « walk-in » : un couloir 3D en arc de cercle (three.js) dont les murs exposent les projets.
// Adapté de la référence Ghost Gallery du skill walk-in : ici le défilement normal de la page fait
// avancer la caméra (scène « sticky »), un clic rapproche la caméra d'un projet, un second clic l'ouvre.
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight, ChevronDown } from "lucide-react";
import * as THREE from "three";
import type { ProjectItem } from "../types/content";

interface WalkInGalleryProps {
  projects: ProjectItem[];
  kicker: string;
  firstName: string;
  lastName: string;
  role: string;
  ctaLabel: string;
  ctaHref: string;
  onOpenProject: (project: ProjectItem) => void;
  /** WebGL indisponible : le parent affiche une autre bannière */
  onUnsupported: () => void;
}

// ── Géométrie (mètres, centre de l'anneau à l'origine) ──────────────────────────
const R = 18; // mur extérieur (droite)
const RIN = 12.2; // pilier intérieur (gauche)
const H = 6.2;
// Captures d'écran en paysage : cadres plus larges que les estampes portrait de la référence
const PW = 2.3;
const PH = 1.45;
const PY = 1.95;
const OUTER_SLOTS = 36;
const INNER_SLOTS = 24;
const STEP = (2 * Math.PI) / OUTER_SLOTS;
const GLIDE_MS = 950;
const FOLLOW_TAU = 0.36; // constante de temps du suivi (glissé d'environ 0,8 s)
const SCROLL_PER_PROJECT_VH = 55;

interface Pose {
  th: number;
  r: number;
  yaw: number;
  y: number;
  pitch: number;
}

const SMALL_QUERY = "(max-width: 819px), (orientation: portrait) and (max-width: 1100px), (orientation: landscape) and (max-height: 500px)";

function walkPose(th: number, small: boolean): Pose {
  return small ? { th, r: 15.4, yaw: -0.42, y: 1.9, pitch: -0.1 } : { th, r: 15.6, yaw: -0.3, y: 1.92, pitch: -0.12 };
}

function focusPose(th: number, outer: boolean, small: boolean): Pose {
  const dist = small ? 4.4 : 3.3;
  return {
    th,
    r: outer ? R - dist : RIN + dist,
    yaw: outer ? Math.PI / 2 : -Math.PI / 2,
    y: small ? PY - 0.6 : PY - 0.35,
    pitch: 0,
  };
}

function applyPose(camera: THREE.PerspectiveCamera, p: Pose) {
  const tangent = new THREE.Vector3(Math.sin(p.th), 0, -Math.cos(p.th));
  const normal = new THREE.Vector3(Math.cos(p.th), 0, Math.sin(p.th));
  camera.position.set(p.r * Math.cos(p.th), p.y, p.r * Math.sin(p.th));
  const dir = tangent.multiplyScalar(Math.cos(p.yaw)).add(normal.multiplyScalar(Math.sin(p.yaw)));
  camera.lookAt(camera.position.clone().add(dir).add(new THREE.Vector3(0, p.pitch, 0)));
}

const easeOutQuart = (t: number) => 1 - (1 - t) ** 4;
const easeOutQuad = (t: number) => 1 - (1 - t) ** 2;
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));

function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const c = easeOutCubic(t);
  return {
    th: a.th + (b.th - a.th) * easeOutQuart(t),
    yaw: a.yaw + (b.yaw - a.yaw) * easeOutQuad(t),
    r: a.r + (b.r - a.r) * c,
    y: a.y + (b.y - a.y) * c,
    pitch: a.pitch + (b.pitch - a.pitch) * c,
  };
}

function gradientTexture(stops: Array<[number, string]>): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 256, 0, 0);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Halo chaud venant du haut, comme une applique au-dessus du cadre. */
function glowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  ctx.save();
  ctx.translate(128, 186);
  ctx.scale(1, 1.3);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 128);
  g.addColorStop(0, "rgba(255,196,120,0.95)");
  g.addColorStop(0.32, "rgba(255,196,120,0.59)");
  g.addColorStop(0.66, "rgba(255,196,120,0.19)");
  g.addColorStop(1, "rgba(255,196,120,0)");
  ctx.fillStyle = g;
  ctx.fillRect(-128, -186, 256, 512);
  ctx.restore();
  // Masque vertical : la lumière tombe d'au-dessus et n'entoure jamais le bas du cadre
  ctx.globalCompositeOperation = "destination-in";
  const mask = ctx.createLinearGradient(0, 0, 0, 512);
  mask.addColorStop(0, "rgba(0,0,0,1)");
  mask.addColorStop(0.4, "rgba(0,0,0,1)");
  mask.addColorStop(0.7, "rgba(0,0,0,0.16)");
  mask.addColorStop(0.9, "rgba(0,0,0,0)");
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, 256, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function shadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, "rgba(0,0,0,0.5)");
  g.addColorStop(0.25, "rgba(0,0,0,0.5)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}

function labelTexture(category: string, title: string, meta: string, font: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 260;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#F2ECE2";
  const fit = (text: string, max = 590) => {
    let t = text;
    while (ctx.measureText(t).width > max && t.length > 3) t = `${t.slice(0, -2)}…`;
    return t;
  };
  ctx.font = `600 52px ${font}`;
  ctx.fillText(fit(title), 30, 82);
  ctx.font = `italic 400 44px ${font}`;
  ctx.globalAlpha = 0.85;
  ctx.fillText(fit(category), 30, 150);
  ctx.font = `500 30px ui-monospace, monospace`;
  ctx.globalAlpha = 0.7;
  ctx.fillText(fit(meta.toUpperCase()), 30, 215);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Halo plié sur la courbure du mur, pour rester collé au mur concave comme au pilier convexe. */
function bentPlane(width: number, height: number, rr: number, sign: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 32, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    pos.setZ(i, sign * (rr - Math.sqrt(rr * rr - x * x)));
  }
  pos.needsUpdate = true;
  return geo;
}

function resolveImageUrl(path: string): string {
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  return new URL(path.replace(/^\/+/, ""), `${window.location.origin}/`).href;
}

export default function WalkInGallery(props: WalkInGalleryProps) {
  const { projects, kicker, firstName, lastName, role, ctaLabel, ctaHref } = props;
  const { t, i18n } = useTranslation();
  const sectionRef = useRef<HTMLElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [focused, setFocused] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  // Les callbacks changent à chaque rendu : la scène lit toujours la dernière version
  const callbacks = useRef(props);
  callbacks.current = props;

  const count = projects.length;

  useEffect(() => {
    const mount = mountRef.current;
    const section = sectionRef.current;
    if (!mount || !section || count === 0) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      callbacks.current.onUnsupported();
      return;
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const smallMq = window.matchMedia(SMALL_QUERY);
    let small = smallMq.matches;
    const D = small ? 0.14 + 0.9 * STEP : 0.14;
    const walkSpan = Math.max(1, count) * STEP; // on passe devant chaque projet

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#26232C");
    scene.fog = new THREE.Fog("#26232C", 10, 46);
    const camera = new THREE.PerspectiveCamera(56, 1, 0.05, 100);
    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(o: T) => (disposables.push(o), o);

    // Murs, sol et plafond (matériaux non éclairés : l'ombrage vient des dégradés)
    const outerWall = new THREE.Mesh(
      track(new THREE.CylinderGeometry(R, R, H, 160, 1, true)),
      track(new THREE.MeshBasicMaterial({ map: track(gradientTexture([[0, "#1C1A21"], [0.2, "#2A2730"], [0.6, "#2A2730"], [0.86, "#25222B"], [1, "#18161C"]])), side: THREE.BackSide }))
    );
    outerWall.position.y = H / 2;
    const innerWall = new THREE.Mesh(
      track(new THREE.CylinderGeometry(RIN, RIN, H, 120, 1, true)),
      track(new THREE.MeshBasicMaterial({ map: track(gradientTexture([[0, "#1E1C23"], [0.3, "#2E2B35"], [0.8, "#2A2730"], [1, "#1A181F"]])), side: THREE.FrontSide }))
    );
    innerWall.position.y = H / 2;
    const floorCanvas = document.createElement("canvas");
    floorCanvas.width = floorCanvas.height = 1024;
    const fctx = floorCanvas.getContext("2d")!;
    const fg = fctx.createRadialGradient(512, 512, (512 * RIN) / R, 512, 512, 512);
    fg.addColorStop(0, "#16141A");
    fg.addColorStop(0.55, "#1F1D24");
    fg.addColorStop(1, "#18161C");
    fctx.fillStyle = fg;
    fctx.fillRect(0, 0, 1024, 1024);
    const floorTex = track(new THREE.CanvasTexture(floorCanvas));
    floorTex.colorSpace = THREE.SRGBColorSpace;
    const floor = new THREE.Mesh(track(new THREE.CircleGeometry(R, 160)), track(new THREE.MeshBasicMaterial({ map: floorTex })));
    floor.rotation.x = -Math.PI / 2;
    const ceiling = new THREE.Mesh(track(new THREE.CircleGeometry(R, 160)), track(new THREE.MeshBasicMaterial({ color: "#211E26", side: THREE.BackSide })));
    ceiling.rotation.x = -Math.PI / 2;
    ceiling.position.y = H;
    scene.add(outerWall, innerWall, floor, ceiling);

    // Cadres : couleur d'accent du site
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--color-amber-500").trim() || "#B8893E";
    const glowTex = track(glowTexture());
    const shadowTex = track(shadowTexture());
    const frameGeo = track(new THREE.BoxGeometry(PW + 0.08, PH + 0.08, 0.06));
    const frameMat = track(new THREE.MeshBasicMaterial({ color: accent }));
    const printGeo = track(new THREE.PlaneGeometry(PW, PH));
    const shadowGeo = track(new THREE.PlaneGeometry(PW * 1.25, PH * 1.18));
    const labelGeo = track(new THREE.PlaneGeometry(1.1, (1.1 * 260) / 640));
    const glowMat = track(new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false }));
    const shadowMat = track(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    const glowOuter = track(bentPlane(1.75 * PW, 1.6 * PH, 17.98, 1));
    const glowInner = track(bentPlane(1.75 * PW, 1.6 * PH, 12.22, -1));

    // Une texture par projet, recadrée « cover » au format du cadre une fois l'image chargée
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");
    const printMats = projects.map(() => track(new THREE.MeshBasicMaterial({ color: "#3a3542" })));
    let pending = projects.length;
    const onTextureSettled = () => {
      pending -= 1;
      if (pending <= 0) start();
    };
    projects.forEach((project, i) => {
      loader.load(
        resolveImageUrl(project.mainImage),
        (tex) => {
          track(tex);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
          const img = tex.image as { width: number; height: number };
          const imgAspect = img.width / img.height;
          const frameAspect = PW / PH;
          if (imgAspect > frameAspect) {
            tex.repeat.set(frameAspect / imgAspect, 1);
            tex.offset.set((1 - tex.repeat.x) / 2, 0);
          } else {
            tex.repeat.set(1, imgAspect / frameAspect);
            tex.offset.set(0, (1 - tex.repeat.y) / 2);
          }
          printMats[i].map = tex;
          printMats[i].color.set("#ffffff");
          printMats[i].needsUpdate = true;
          onTextureSettled();
        },
        undefined,
        onTextureSettled // image introuvable : cadre sombre, la visite continue
      );
    });

    const bodyFont = getComputedStyle(document.body).fontFamily || "Georgia, serif";
    const labelMats = new Map<number, THREE.MeshBasicMaterial>();
    const labelMat = (i: number) => {
      let mat = labelMats.get(i);
      if (!mat) {
        const p = projects[i];
        mat = track(new THREE.MeshBasicMaterial({ map: track(labelTexture(p.category, p.title, t(`projects.type.${p.type}`), bodyFont)), transparent: true }));
        labelMats.set(i, mat);
      }
      return mat;
    };

    // Projet accroché à chaque emplacement : dans l'ordre quand on avance (angle décroissant)
    const pickables: THREE.Mesh[] = [];
    const addFrame = (angle: number, radius: number, outer: boolean, index: number) => {
      const group = new THREE.Group();
      group.position.set(radius * Math.cos(angle), 0, radius * Math.sin(angle));
      group.lookAt(outer ? 0 : 2 * group.position.x, 0, outer ? 0 : 2 * group.position.z);
      const glow = new THREE.Mesh(outer ? glowOuter : glowInner, glowMat);
      glow.position.set(0, PY + 0.276 * PH, 0.005);
      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.position.set(0.05, PY - 0.06, 0.01);
      const frame = new THREE.Mesh(frameGeo, frameMat);
      frame.position.set(0, PY, 0.045);
      const print = new THREE.Mesh(printGeo, printMats[index]);
      print.position.set(0, PY, 0.077);
      print.userData = { index, angle, outer };
      pickables.push(print);
      const label = new THREE.Mesh(labelGeo, labelMat(index));
      label.position.set(-PW / 2 + 0.55, PY - PH / 2 - 0.36, 0.02);
      group.add(glow, shadow, frame, print, label);
      scene.add(group);
    };
    const mod = (n: number, m: number) => ((n % m) + m) % m;
    for (let s = 0; s < OUTER_SLOTS; s++) addFrame(s * STEP, 17.98, true, mod(-s, OUTER_SLOTS) % count);
    for (let k = 0; k < INNER_SLOTS; k++) addFrame((k + 0.5) * ((2 * Math.PI) / INNER_SLOTS), 12.22, false, mod(k + 4, count));

    // ── État de la caméra ──────────────────────────────────────────────────────
    const scrollTarget = () => {
      const rect = section.getBoundingClientRect();
      const range = rect.height - window.innerHeight;
      const p = range > 0 ? Math.min(1, Math.max(0, -rect.top / range)) : 0;
      return D - p * walkSpan;
    };
    let th = scrollTarget();
    let mode: "walk" | "glide" | "focus" = "walk";
    let glide: { from: Pose; to: Pose; start: number; then: "walk" | "focus" } | null = null;
    let focusInfo: { index: number; mesh: THREE.Mesh } | null = null;
    let focusScrollY = 0;
    let intro: { start: number } | null = null;
    let current = walkPose(th, small);
    let started = false;
    let lastIndex = -1;

    function start() {
      if (started) return;
      started = true;
      setReady(true);
      if (!reducedMotion) intro = { start: performance.now() };
    }
    const failsafe = window.setTimeout(start, 4000);

    const resize = () => {
      small = smallMq.matches;
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = w >= h ? 56 : 70;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    const startGlide = (to: Pose, then: "walk" | "focus") => {
      if (reducedMotion) {
        current = to;
        mode = then;
        glide = null;
        return;
      }
      glide = { from: { ...current }, to, start: performance.now(), then };
      mode = "glide";
    };

    const stepBack = () => {
      if (mode === "walk" || (glide && glide.then === "walk")) return;
      focusInfo = null;
      setFocused(false);
      if (pillRef.current) pillRef.current.style.opacity = "0";
      th = current.th;
      startGlide(walkPose(scrollTarget(), small), "walk");
    };

    const focusOn = (mesh: THREE.Mesh) => {
      const { index, angle, outer } = mesh.userData as { index: number; angle: number; outer: boolean };
      // Copie de l'angle la plus proche : la caméra prend le chemin le plus court
      let a = angle;
      while (a - current.th > Math.PI) a -= 2 * Math.PI;
      while (a - current.th < -Math.PI) a += 2 * Math.PI;
      focusInfo = { index, mesh };
      focusScrollY = window.scrollY;
      setFocused(true);
      startGlide(focusPose(a, outer, small), "focus");
    };

    // ── Interactions ───────────────────────────────────────────────────────────
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const hit = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      return raycaster.intersectObjects(pickables, false)[0]?.object as THREE.Mesh | undefined;
    };
    let down: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY });
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return (down = null);
      down = null;
      const mesh = hit(e);
      if (!mesh) return stepBack();
      if (mode === "focus" && focusInfo?.mesh === mesh) {
        callbacks.current.onOpenProject(projects[focusInfo.index]);
        return;
      }
      focusOn(mesh);
    };
    const onMove = (e: PointerEvent) => {
      const mesh = hit(e);
      const overFocused = mode === "focus" && mesh && focusInfo?.mesh === mesh;
      renderer.domElement.style.cursor = mesh ? "pointer" : "default";
      const pill = pillRef.current;
      if (pill && !small) {
        pill.style.opacity = overFocused ? "1" : "0";
        const rect = mount.getBoundingClientRect();
        pill.style.transform = `translate(${e.clientX - rect.left}px, ${e.clientY - rect.top}px) translate(-50%, -50%)`;
      }
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && stepBack();
    // Défilement pendant une mise au point : on recule d'abord
    // En haut de page, la scène commence sous l'en-tête : la légende remonte d'autant pour rester visible
    const syncOffset = () => {
      const hidden = Math.max(0, Math.min(window.innerHeight * 0.5, section.getBoundingClientRect().top));
      section.style.setProperty("--walkin-offset", `${hidden}px`);
    };
    syncOffset();
    const onScroll = () => {
      syncOffset();
      if (mode !== "walk" && Math.abs(window.scrollY - focusScrollY) > 40) stepBack();
    };
    const canvas = renderer.domElement;
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointermove", onMove);
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", syncOffset);

    // ── Boucle de rendu (en pause hors écran) ────────────────────────────────
    let visible = true;
    const io = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting));
    io.observe(section);
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!visible) return;

      if (mode === "walk") {
        const target = scrollTarget();
        th = reducedMotion ? target : th + (target - th) * (1 - Math.exp(-dt / FOLLOW_TAU));
        current = walkPose(th, small);
        if (intro) {
          // Entrée : un pas en avant dans le couloir
          const k = easeOutExpo(Math.min(1, (now - intro.start) / 1400));
          const from = walkPose(th + 0.16, small);
          current = lerpPose({ ...from, r: from.r - 0.35 }, current, k);
          if (k >= 1) intro = null;
        }
      } else if (mode === "glide" && glide) {
        const k = Math.min(1, (now - glide.start) / GLIDE_MS);
        current = lerpPose(glide.from, glide.to, k);
        if (k >= 1) {
          mode = glide.then;
          if (mode === "walk") th = current.th;
          glide = null;
        }
      }
      applyPose(camera, current);

      // Projet le plus proche devant la caméra, pour la légende
      const index = mod(Math.round((D - current.th) / STEP), OUTER_SLOTS) % count;
      if (index !== lastIndex) {
        lastIndex = index;
        setCurrentIndex(index);
      }

      // Pastille centrée automatiquement sur mobile
      if (small && pillRef.current) pillRef.current.style.opacity = mode === "focus" ? "1" : "0";
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(failsafe);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointermove", onMove);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", syncOffset);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      canvas.remove();
    };
    // La scène est reconstruite si les projets ou la langue (étiquettes) changent
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects, count, i18n.language]);

  /** Flèches : fait défiler la page jusqu'au projet précédent ou suivant. */
  const goTo = (direction: 1 | -1) => {
    const section = sectionRef.current;
    if (!section || count === 0) return;
    const range = section.offsetHeight - window.innerHeight;
    const next = Math.min(count - 1, Math.max(0, currentIndex + direction));
    const top = section.offsetTop + (range * next) / count;
    window.scrollTo({ top, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  const current = projects[currentIndex];

  return (
    <section
      ref={sectionRef}
      id="accueil"
      aria-label={`${firstName} ${lastName}`}
      className="relative"
      style={{ height: `calc(100vh + ${Math.max(1, count) * SCROLL_PER_PROJECT_VH}vh)`, padding: 0 }}
    >
      <div className="sticky top-0 h-screen w-full overflow-hidden bg-[#26232C] text-[#F2ECE2]">
        <div ref={mountRef} className="absolute inset-0 [&>canvas]:w-full [&>canvas]:h-full [&>canvas]:block" />
        {/* Voile de chargement */}
        <div
          className={`pointer-events-none absolute inset-0 bg-[#26232C] transition-opacity duration-[900ms] ease-out motion-reduce:transition-none ${ready ? "opacity-0" : "opacity-100"}`}
          aria-hidden="true"
        />

        {/* Pastille « ouvrir » qui suit le curseur sur le projet mis au point */}
        <div
          ref={pillRef}
          className="pointer-events-none absolute left-0 top-0 max-[819px]:left-1/2 max-[819px]:top-[55%] max-[819px]:!transform-none max-[819px]:-translate-x-1/2 px-3.5 py-2 rounded-full bg-[#F2ECE2] text-[#1F1D24] font-mono text-[11px] tracking-[0.14em] uppercase opacity-0 transition-opacity duration-150 z-20"
        >
          {t("walkin.open")}
        </div>

        {/* Interface par-dessus la scène : dégradés pour la lisibilité */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1b1920]/90 via-[#1b1920]/10 to-[#1b1920]/40" aria-hidden="true" />

        <div className={`pointer-events-none absolute inset-0 z-10 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}>
          {/* Indications */}
          <p className="absolute right-6 top-24 max-md:left-4 max-md:right-4 max-md:top-20 text-right max-md:text-left font-mono text-[11px] leading-relaxed tracking-[0.12em] uppercase text-[#F2ECE2]/80">
            {focused ? t("walkin.hintFocus1") : t("walkin.hint1")}
            <br />
            {focused ? t("walkin.hintFocus2") : t("walkin.hint2")}
          </p>

          {/* Légende : nom, rôle, projet devant lequel on passe */}
          <div
            className={`absolute left-6 right-6 max-md:left-4 max-md:right-4 max-w-[min(1100px,100%)] transition-opacity duration-500 ${focused ? "opacity-0 max-md:opacity-100 pointer-events-none" : "opacity-100"}`}
            style={{ bottom: "calc(2.5rem + var(--walkin-offset, 0px))" }}
          >
            <p className="font-mono text-[11px] md:text-xs tracking-[0.14em] uppercase text-[#F2ECE2]/80 mb-3">{kicker}</p>
            <h1 className="font-black uppercase leading-[0.85] tracking-tight text-[clamp(2.75rem,7.5vw,7rem)]">
              {firstName} <span className="text-amber-500">{lastName}</span>
            </h1>
            <p className="mt-3 text-base md:text-xl text-[#F2ECE2]/85">{role}</p>
            <div className="pointer-events-auto mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
              <div className="flex gap-2.5">
                {[
                  { dir: -1 as const, icon: <ArrowLeft className="w-5 h-5" />, label: t("walkin.previous") },
                  { dir: 1 as const, icon: <ArrowRight className="w-5 h-5" />, label: t("walkin.next") },
                ].map(({ dir, icon, label }) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => goTo(dir)}
                    aria-label={label}
                    className="w-11 h-11 rounded-full border-[1.5px] border-[#F2ECE2] flex items-center justify-center hover:bg-[#F2ECE2] hover:text-[#26232C] transition-colors duration-200 cursor-pointer"
                  >
                    {icon}
                  </button>
                ))}
              </div>
              {current && (
                <span className="font-mono text-[11px] md:text-xs tracking-[0.12em] uppercase text-[#F2ECE2]/70" aria-live="polite">
                  {t("walkin.passing")} — <span className="text-[#F2ECE2]">{current.title}</span>
                </span>
              )}
              <a href="#projets" className="font-mono text-[11px] md:text-xs tracking-[0.12em] uppercase border-b border-[#F2ECE2] pb-0.5 hover:text-amber-400 hover:border-amber-400 transition-colors">
                {t("walkin.allProjects")} →
              </a>
              <a
                href={ctaHref || "#contact"}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold transition-colors"
              >
                {ctaLabel}
              </a>
            </div>
          </div>

          <ChevronDown className="absolute bottom-3 left-1/2 -translate-x-1/2 w-5 h-5 text-[#F2ECE2]/60 animate-bounce motion-reduce:animate-none" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}

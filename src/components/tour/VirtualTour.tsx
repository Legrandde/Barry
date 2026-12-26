// Visite virtuelle 3D du portfolio : on avance de salle en salle (molette, glisser, flèches, puces).
// D'après le skill walk-in : une seule valeur de position (p, en « arrêts ») pilote la caméra,
// les panneaux et l'interface ; on glisse toujours jusqu'à un arrêt, et tout se rejoue à l'envers.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight, LayoutList, Moon, Sun } from "lucide-react";
import * as THREE from "three";
import { CSS3DObject, CSS3DRenderer } from "three/examples/jsm/renderers/CSS3DRenderer.js";
import { useContent } from "../../contexts/content";
import { useTheme } from "../../contexts/ThemeContext";
import type { ProjectItem } from "../../types/content";
import LanguageSwitcher from "../LanguageSwitcher";
import { cx } from "../ui/styles";
import { furnish } from "./decor";
import { buildHall } from "./hall";
import { ProjectCaption, RoomPanel } from "./TourPanels";
import {
  FRAME_H,
  FRAME_W,
  FRAME_Y,
  HALF_W,
  M_PER_PX,
  PALETTES,
  buildFinalDoor,
  buildLayout,
  buildSegments,
  buildWorld,
  poseAt,
  stopPoses,
  type RoomKey,
  type TourStop,
  type Viewport,
} from "./world";

interface VirtualTourProps {
  onOpenProject: (project: ProjectItem) => void;
  onOpenContact: () => void;
  onClassic: () => void;
  /** WebGL indisponible : le parent affiche la page classique */
  onUnsupported: () => void;
}

const SMALL_QUERY = "(max-width: 819px), (orientation: portrait) and (max-width: 1100px)";

// Ancres du site classique → salle de la visite
const ROOM_HASH: Record<RoomKey, string> = {
  hero: "accueil",
  about: "about",
  services: "services",
  skills: "skills",
  projects: "projets",
  parcours: "parcours",
  formation: "formation",
  testimonials: "testimonials",
  contact: "contact",
};
const HASH_ROOM: Record<string, RoomKey> = {
  ...Object.fromEntries(Object.entries(ROOM_HASH).map(([room, hash]) => [hash, room as RoomKey])),
  stats: "about",
  process: "services",
  cta: "contact",
};

function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches
  );
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const easeInOutQuad = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const smoothstep = (t: number) => t * t * (3 - 2 * t);
// Démarrage et arrêt en douceur (mélange repris de la référence Climbing Gym)
const glideEase = (t: number) => easeInOutQuad(t) * 0.45 + smoothstep(t) * 0.55;
const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));

/** Élément défilant sous le pointeur qui peut encore défiler dans ce sens. */
function canScroll(target: EventTarget | null, deltaY: number): boolean {
  let el = target instanceof Element ? target : null;
  while (el && el !== document.body) {
    if (el instanceof HTMLElement && el.scrollHeight > el.clientHeight + 1) {
      const oy = getComputedStyle(el).overflowY;
      if (oy === "auto" || oy === "scroll") {
        if (deltaY > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
        if (deltaY < 0 && el.scrollTop > 0) return true;
      }
    }
    el = el.parentElement;
  }
  return false;
}

const dialogOpen = () => document.querySelector('[role="dialog"]') !== null;

export default function VirtualTour(props: VirtualTourProps) {
  const { t, i18n } = useTranslation();
  const { theme, toggleTheme } = useTheme();
  const content = useContent();
  const { visibility, projects, hero } = content;
  const compact = useMediaQuery(SMALL_QUERY);
  const callbacks = useRef(props);
  useEffect(() => {
    callbacks.current = props;
  });

  // ── Salles et arrêts, d'après le contenu visible ────────────────────────────
  const rooms = useMemo(() => {
    const on = (key: string) => visibility[key] !== false;
    const list: RoomKey[] = ["hero"];
    if (on("about")) list.push("about");
    if (on("services") && content.services.items.length) list.push("services");
    if (on("skills") && content.skills.categories.length) list.push("skills");
    if (on("projects") && projects.items.length) list.push("projects");
    if (on("parcours") && content.parcours.items.length) list.push("parcours");
    if (on("formation") && content.formation.items.length) list.push("formation");
    if (on("testimonials") && content.testimonials.items.length) list.push("testimonials");
    if (on("contact")) list.push("contact");
    return list;
  }, [visibility, content.services.items.length, content.skills.categories.length, projects.items.length, content.parcours.items.length, content.formation.items.length, content.testimonials.items.length]);

  const stops = useMemo<TourStop[]>(
    () =>
      rooms.flatMap((room): TourStop[] => (room === "projects" ? [{ room }, ...projects.items.map((_, k) => ({ room, project: k }))] : [{ room }])),
    [rooms, projects.items]
  );
  const layout = useMemo(() => buildLayout(rooms, projects.items.length, compact), [rooms, projects.items.length, compact]);

  // Conteneurs DOM des panneaux : React y rend le contenu, CSS3DRenderer les place dans l'espace
  const hosts = useMemo(
    () => ({
      rooms: rooms.map((room) => ({ room, el: document.createElement("div") })),
      captions: projects.items.map(() => document.createElement("div")),
    }),
    [rooms, projects.items]
  );

  const initialStop = () => {
    const room = HASH_ROOM[window.location.hash.replace("#", "")];
    const idx = room ? stops.findIndex((s) => s.room === room) : 0;
    return Math.max(0, idx);
  };
  const pRef = useRef<number | null>(null);
  const api = useRef<{ goTo: (i: number) => void; step: (d: number) => void } | null>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const veilRef = useRef<HTMLDivElement>(null);
  const mapDotRef = useRef<SVGGElement>(null);
  const [current, setCurrent] = useState(0);
  const [ready, setReady] = useState(false);
  const [moves, setMoves] = useState(0);

  // La page ne défile plus : la visite occupe l'écran
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount || stops.length === 0) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      callbacks.current.onUnsupported();
      return;
    }
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, compact ? 2 : 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = "absolute inset-0 block w-full h-full touch-none";
    mount.appendChild(renderer.domElement);
    const css = new CSS3DRenderer();
    css.domElement.className = "absolute inset-0 pointer-events-none";
    mount.appendChild(css.domElement);

    const scene = new THREE.Scene();
    const cssScene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 120);
    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(o: T) => (disposables.push(o), o);

    // ── Monde ────────────────────────────────────────────────────────────────
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--color-amber-500").trim() || "#f59e0b";
    let pendingTextures = layout.frames.length;
    let readyTimer = 0;
    const markReady = () => {
      window.clearTimeout(readyTimer);
      setReady(true);
      intro = !reducedMotion && pRef.current === 0 && !introDone ? { start: performance.now() } : null;
      needsRender = true;
    };
    const pickables = buildWorld(
      scene,
      layout,
      {
        palette: PALETTES[theme],
        accent,
        font: getComputedStyle(document.body).fontFamily || "sans-serif",
        roomLabel: (key) => t(`tour.rooms.${key}`),
        projectImages: projects.items.map((p) => p.mainImage),
        maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
        onTexture: () => {
          pendingTextures -= 1;
          needsRender = true;
          if (pendingTextures <= 0) markReady();
        },
      },
      track
    );
    furnish(scene, layout, theme, accent, track);
    const finalDoor = buildFinalDoor(scene, layout, accent, track);
    // Hall d'entrée façon affiche : mots géants du titre sur les murs, portrait, logos flottants
    const roleWords = (hero.role || `${hero.firstName} ${hero.lastName}`).trim().split(/\s+/);
    const cut = Math.max(1, Math.ceil(roleWords.length / 2));
    const hall = buildHall(
      scene,
      layout.rooms[0],
      {
        accent,
        leftWord: roleWords.length > 1 ? roleWords.slice(0, cut).join(" ") : hero.firstName,
        rightWord: roleWords.length > 1 ? roleWords.slice(cut).join(" ") : hero.lastName,
        quotes: [t("tour.quote1"), t("tour.quote2")],
        portrait: hero.image || content.about.image || "barry.png",
        logos: hero.techLogos ?? [],
        compact,
        onTexture: () => (needsRender = true),
      },
      track
    );
    if (pendingTextures <= 0) readyTimer = window.setTimeout(markReady, 120);
    else readyTimer = window.setTimeout(markReady, 2500); // ne jamais bloquer sur une image lente

    // ── Panneaux HTML dans l'espace ──────────────────────────────────────────
    const panelWidth = (room: RoomKey) => (room === "hero" ? (compact ? 340 : 470) : compact ? 360 : room === "projects" ? 760 : room === "contact" ? 720 : 1000);
    const captionW = 520;
    const captionH = compact ? 210 : 150;
    const panelObjects = hosts.rooms.map(({ room, el }) => {
      const geom = layout.rooms.find((r) => r.key === room)!;
      el.style.width = `${panelWidth(room)}px`;
      const obj = new CSS3DObject(el);
      // La carte du hall est plus petite : c'est l'affiche qui parle
      obj.scale.setScalar(room === "hero" ? (compact ? 0.004 : 0.003) : M_PER_PX);
      obj.position.copy(geom.panelCenter);
      obj.rotation.y = Math.atan2(geom.panelNormal.x, geom.panelNormal.z);
      cssScene.add(obj);
      return { obj, el, stop: stops.findIndex((s) => s.room === room && s.project === undefined) };
    });
    const captionObjects = hosts.captions.map((el, k) => {
      const frame = layout.frames[k];
      el.style.width = `${captionW}px`;
      el.style.height = `${captionH}px`;
      const obj = new CSS3DObject(el);
      const scale = FRAME_W / captionW;
      obj.scale.setScalar(scale);
      obj.position.set(frame.center.x + frame.normal.x * 0.01, FRAME_Y - FRAME_H / 2 - 0.14 - (captionH * scale) / 2, frame.center.z);
      obj.rotation.y = Math.atan2(frame.normal.x, frame.normal.z);
      cssScene.add(obj);
      return { obj, el, stop: stops.findIndex((s) => s.project === k) };
    });

    // ── Cadrage : poses des arrêts selon la taille de l'écran ─────────────────
    let width = 1;
    let height = 1;
    let poses = stopPoses(layout, stops, { width: 16, height: 9, fov: 55, top: 0, bottom: 0, fill: 0.8 }, () => ({ w: 5, h: 3 }));
    let segments = buildSegments(layout, stops, poses);
    const resize = () => {
      width = mount.clientWidth || window.innerWidth;
      height = mount.clientHeight || window.innerHeight;
      renderer.setSize(width, height, false);
      css.setSize(width, height);
      camera.aspect = width / height;
      camera.fov = width < height ? 68 : 55;
      camera.updateProjectionMatrix();
      const vp: Viewport = { width, height, fov: camera.fov, top: compact ? 64 : 76, bottom: compact ? 150 : 120, fill: compact ? 0.88 : 0.64 };
      const usable = height - vp.top - vp.bottom;
      const maxPx = new Map<RoomKey, number>();
      panelObjects.forEach(({ el }, i) => {
        const room = hosts.rooms[i].room;
        const w = panelWidth(room);
        const pxPerPanelPx = (vp.fill * width) / w;
        // Le hall et le bureau final ont une caméra fixe : la hauteur du panneau suit son contenu
        const fixedCamera = room === "hero" || (room === "contact" && layout.rooms[layout.rooms.length - 1].doorX === null && layout.rooms[layout.rooms.length - 1].key === "contact");
        const maxH = fixedCamera ? 900 : Math.min(820, Math.floor((usable * 0.84) / pxPerPanelPx));
        el.style.maxHeight = `${maxH}px`;
        maxPx.set(room, maxH);
      });
      poses = stopPoses(layout, stops, vp, (room) => ({ w: panelWidth(room) * M_PER_PX, h: (maxPx.get(room) ?? 600) * M_PER_PX }));
      segments = buildSegments(layout, stops, poses);
      needsRender = true;
    };

    // ── Mouvement : une seule position p ──────────────────────────────────────
    const last = stops.length - 1;
    let p = clamp(pRef.current ?? initialStop(), 0, last);
    pRef.current = p;
    let v = 0;
    let lastDir = 1;
    let lastInput = 0;
    let glide: { from: number; to: number; start: number; dur: number } | null = null;
    let intro: { start: number } | null = null;
    let introDone = p !== 0;
    let look = 0;
    let lookTarget = 0;
    let parallax = 0;
    let parallaxTarget = 0;
    let needsRender = true;
    let lastStepAt = 0;

    const flashVeil = () => {
      const veil = veilRef.current;
      if (!veil) return;
      veil.style.transition = "none";
      veil.style.opacity = "1";
      requestAnimationFrame(() => {
        veil.style.transition = "opacity 380ms ease-out";
        veil.style.opacity = "0";
      });
    };
    const goTo = (target: number) => {
      const to = clamp(Math.round(target), 0, last);
      v = 0;
      lookTarget = 0;
      setMoves((m) => m + 1);
      if (reducedMotion) {
        glide = null;
        if (to !== Math.round(p)) flashVeil();
        p = to;
        needsRender = true;
        return;
      }
      const dist = Math.abs(to - p);
      if (dist < 0.001) return;
      glide = { from: p, to, start: performance.now(), dur: Math.min(4200, 1100 + 800 * dist) };
      needsRender = true;
    };
    const step = (d: number) => goTo((glide ? glide.to : Math.round(p)) + d);
    api.current = { goTo, step };

    // Molette / pavé tactile : élan, puis on glisse jusqu'à l'arrêt suivant
    const onWheel = (e: WheelEvent) => {
      if (dialogOpen() || canScroll(e.target, e.deltaY)) return;
      if (e.target instanceof Element && e.target.closest("[data-tour-ui]")) return;
      const now = performance.now();
      if (reducedMotion) {
        if (Math.abs(e.deltaY) > 4 && now - lastStepAt > 650) {
          lastStepAt = now;
          step(Math.sign(e.deltaY));
        }
        return;
      }
      glide = null;
      const dy = clamp(e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY, -150, 150);
      v = clamp(v + dy * 0.0042, -3, 3);
      lastInput = now;
      lookTarget = 0;
      if (Math.abs(dy) > 2) setMoves((m) => m + 1);
    };

    // Toucher : glisser verticalement pour marcher, horizontalement pour regarder
    let touch: { x: number; y: number; p0: number; look0: number; mode: "?" | "walk" | "look" | "native"; samples: Array<[number, number]> } | null = null;
    const onTouchStart = (e: TouchEvent) => {
      if (dialogOpen() || e.touches.length !== 1) return;
      if (e.target instanceof Element && e.target.closest("[data-tour-ui]")) return;
      const tch = e.touches[0];
      touch = { x: tch.clientX, y: tch.clientY, p0: p, look0: look, mode: "?", samples: [] };
    };
    const onTouchMove = (e: TouchEvent) => {
      if (!touch) return;
      const tch = e.touches[0];
      const dx = tch.clientX - touch.x;
      const dy = tch.clientY - touch.y;
      if (touch.mode === "?") {
        if (Math.abs(dx) + Math.abs(dy) < 8) return;
        if (Math.abs(dy) >= Math.abs(dx)) touch.mode = canScroll(e.target, -dy) ? "native" : "walk";
        else touch.mode = "look";
        if (touch.mode === "walk") {
          glide = null;
          v = 0;
          touch.y = tch.clientY;
          touch.p0 = p;
        }
      }
      const now = performance.now();
      if (touch.mode === "walk") {
        p = clamp(touch.p0 + (touch.y - tch.clientY) / (height * 0.55), 0, last);
        touch.samples.push([now, p]);
        if (touch.samples.length > 6) touch.samples.shift();
        lastInput = now;
        needsRender = true;
      } else if (touch.mode === "look") {
        lookTarget = clamp(touch.look0 - (dx / width) * 1.3, -0.6, 0.6);
        needsRender = true;
      }
    };
    const onTouchEnd = () => {
      if (touch?.mode === "walk") {
        const s = touch.samples;
        if (s.length >= 2) {
          const [t0, p0] = s[0];
          const [t1, p1] = s[s.length - 1];
          v = t1 > t0 ? clamp(((p1 - p0) / (t1 - t0)) * 1000 * 0.6, -3, 3) : 0;
        }
        lastInput = performance.now() - 150;
        setMoves((m) => m + 1);
      }
      touch = null;
    };

    // Souris : glisser pour regarder, clic sur un cadre pour l'approcher puis l'ouvrir
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const hit = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      return raycaster.intersectObjects(pickables, false)[0]?.object as THREE.Mesh | undefined;
    };
    let down: { x: number; y: number; look0: number } | null = null;
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") {
        down = { x: e.clientX, y: e.clientY, look0: look };
        return;
      }
      // Pas de glisser depuis un bouton, un lien ou un champ
      if (e.target instanceof Element && e.target.closest("a,button,input,textarea,select")) return;
      down = { x: e.clientX, y: e.clientY, look0: look };
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse") {
        parallaxTarget = (e.clientX / width - 0.5) * 0.035;
        needsRender = true;
        if (down && e.buttons) {
          lookTarget = clamp(down.look0 - ((e.clientX - down.x) / width) * 1.3, -0.6, 0.6);
        } else {
          renderer.domElement.style.cursor = hit(e) ? "pointer" : "grab";
        }
      }
    };
    const onUp = (e: PointerEvent) => {
      const start = down;
      down = null;
      if (!start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6 || e.target !== renderer.domElement) return;
      const mesh = hit(e);
      if (!mesh) return;
      const k = mesh.userData.project as number;
      const stopIdx = stops.findIndex((s) => s.project === k);
      if (Math.abs(p - stopIdx) < 0.02 && !glide) callbacks.current.onOpenProject(projects.items[k]);
      else goTo(stopIdx);
    };

    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (dialogOpen() || (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)))) return;
      if (["ArrowDown", "PageDown", "ArrowRight", "s", "d", " "].includes(e.key)) {
        if (e.key === " " && el?.tagName === "BUTTON") return;
        e.preventDefault();
        step(1);
      } else if (["ArrowUp", "PageUp", "ArrowLeft", "w", "a"].includes(e.key)) {
        e.preventDefault();
        step(-1);
      } else if (e.key === "Home") goTo(0);
      else if (e.key === "End") goTo(last);
      else if (e.key === "Escape") lookTarget = 0;
    };

    // Liens internes (#projets, #contact…) : on marche jusqu'à la salle
    const onClick = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest('a[href^="#"]') : null;
      if (!a || !mount.parentElement?.contains(a)) return;
      const room = HASH_ROOM[(a.getAttribute("href") ?? "").slice(1)];
      const idx = room ? stops.findIndex((s) => s.room === room && s.project === undefined) : -1;
      if (idx >= 0) {
        e.preventDefault();
        goTo(idx);
      }
    };

    // Adresse modifiée (lien partagé, précédent / suivant du navigateur)
    const onHash = () => {
      const room = HASH_ROOM[window.location.hash.slice(1)];
      const idx = room ? stops.findIndex((s) => s.room === room && s.project === undefined) : -1;
      if (idx >= 0 && stops[Math.round(p)]?.room !== room) goTo(idx);
    };

    const canvas = renderer.domElement;
    window.addEventListener("hashchange", onHash);
    // Sur tout le décor, panneaux compris : on peut regarder autour en partant d'un panneau
    mount.addEventListener("pointerdown", onDown);
    mount.addEventListener("pointermove", onMove);
    mount.addEventListener("pointerup", onUp);
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd);
    window.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick, true);
    const ro = new ResizeObserver(resize);
    ro.observe(mount);
    resize();

    // ── Boucle de rendu (ne dessine que si quelque chose bouge) ───────────────
    const Y = new THREE.Vector3(0, 1, 0);
    const tmp = new THREE.Vector3();
    let shown = -1;
    let hashShown = "";
    let prevTime = performance.now();
    let raf = 0;
    const updatePanels = (camPos: THREE.Vector3, camDir: THREE.Vector3) => {
      const apply = (el: HTMLElement, obj: CSS3DObject, opacity: number) => {
        tmp.copy(obj.position).sub(camPos);
        const visible = opacity > 0.01 && tmp.dot(camDir) > 0.3;
        el.style.opacity = visible ? opacity.toFixed(3) : "0";
        el.style.visibility = visible ? "visible" : "hidden";
        el.style.pointerEvents = visible && opacity > 0.6 ? "auto" : "none";
        obj.visible = visible;
      };
      panelObjects.forEach(({ el, obj, stop }) => apply(el, obj, clamp(1 - (Math.abs(p - stop) - 0.04) * 2.6, 0, 1)));
      captionObjects.forEach(({ el, obj, stop }) => apply(el, obj, clamp(1.6 - Math.abs(p - stop) * 1.15, 0, 1)));
    };
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;
      let moved = false;

      if (glide) {
        const u = clamp((now - glide.start) / glide.dur, 0, 1);
        p = glide.from + (glide.to - glide.from) * glideEase(u);
        if (u >= 1) glide = null;
        moved = true;
      } else if (!touch || touch.mode !== "walk") {
        if (Math.abs(v) > 0.0005) {
          if (Math.abs(v) > 0.01) lastDir = Math.sign(v);
          p += v * dt;
          v *= Math.exp(-3 * dt);
          if (p <= 0 || p >= last) v = 0;
          p = clamp(p, 0, last);
          moved = true;
        }
        const frac = p - Math.floor(p);
        const atStop = Math.abs(p - Math.round(p)) < 0.0005;
        if (!atStop && Math.abs(v) < 0.3 && now - lastInput > 140) {
          const target = lastDir > 0 ? (frac > 0.12 ? Math.ceil(p) : Math.floor(p)) : frac < 0.88 ? Math.floor(p) : Math.ceil(p);
          glide = { from: p, to: target, start: now, dur: 450 + 900 * Math.abs(target - p) };
        }
      }
      if (moved) lookTarget = 0;
      look += (lookTarget - look) * (1 - Math.exp(-7 * dt));
      parallax += ((moved ? 0 : parallaxTarget) - parallax) * (1 - Math.exp(-4 * dt));
      if (Math.abs(lookTarget - look) > 0.0005 || Math.abs(parallaxTarget - parallax) > 0.0005) moved = true;
      if (intro) moved = true;
      // Tuiles du hall : animation continue tant qu'on est dans l'entrée
      if (p < 1.3) {
        hall.animate(now);
        moved = true;
      }
      if (!moved && !needsRender) return;
      needsRender = false;
      pRef.current = p;

      const pose = poseAt(p, poses, segments);
      const pos = pose.pos.clone();
      const dir = pose.dir.clone().applyAxisAngle(Y, look + parallax);
      if (intro) {
        // Ouverture « plan de film » : la caméra recule dans l'entrée puis avance vers le hall
        const u = clamp((now - intro.start) / 1900, 0, 1);
        const k = 1 - easeOutExpo(u);
        pos.z += 5.5 * k;
        pos.y += 0.9 * k;
        dir.applyAxisAngle(Y, -0.25 * k);
        if (u >= 1) {
          intro = null;
          introDone = true;
        }
      }
      finalDoor?.(pos.z);
      camera.position.copy(pos);
      camera.lookAt(tmp.copy(pos).add(dir));
      updatePanels(pos, dir);
      renderer.render(scene, camera);
      css.render(cssScene, camera);

      // Mini-plan
      const dot = mapDotRef.current;
      if (dot) {
        const mx = (-pos.z / layout.length) * 200;
        const my = ((pos.x + HALF_W) / (2 * HALF_W)) * 28 + 4;
        const ang = (Math.atan2(dir.x, -dir.z) * 180) / Math.PI;
        dot.setAttribute("transform", `translate(${mx.toFixed(2)} ${my.toFixed(2)}) rotate(${ang.toFixed(1)})`);
      }
      const idx = Math.round(p);
      if (idx !== shown) {
        shown = idx;
        setCurrent(idx);
      }
      if (!glide && Math.abs(p - idx) < 0.0005) {
        const hash = ROOM_HASH[stops[idx].room];
        if (hash !== hashShown) {
          hashShown = hash;
          window.history.replaceState(null, "", `#${hash}`);
        }
      }
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(readyTimer);
      ro.disconnect();
      window.removeEventListener("hashchange", onHash);
      mount.removeEventListener("pointerdown", onDown);
      mount.removeEventListener("pointermove", onMove);
      mount.removeEventListener("pointerup", onUp);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick, true);
      [...panelObjects, ...captionObjects].forEach(({ obj }) => cssScene.remove(obj));
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      css.domElement.remove();
      api.current = null;
    };
    // initialStop ne sert qu'au premier montage ; t suit i18n.language
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stops, layout, hosts, theme, compact, i18n.language, projects.items, hero]);

  const currentStop = stops[Math.min(current, stops.length - 1)];
  const currentRoom = currentStop?.room ?? "hero";
  const chipsRef = useRef<HTMLElement>(null);
  // La puce de la salle courante reste visible dans la barre (qui défile sur téléphone)
  useEffect(() => {
    const nav = chipsRef.current;
    const chip = nav?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!nav || !chip) return;
    nav.scrollTo({ left: chip.offsetLeft - (nav.clientWidth - chip.offsetWidth) / 2, behavior: "smooth" });
  }, [currentRoom]);
  const roomIndex = rooms.indexOf(currentRoom);
  const firstStopOf = (room: RoomKey) => stops.findIndex((s) => s.room === room && s.project === undefined);
  const fullName = `${hero.firstName} ${hero.lastName}`.trim();
  const showHint = ready && moves < 2;

  return (
    <div className="fixed inset-0 overflow-hidden bg-surface text-ink select-none">
      <div ref={mountRef} className="absolute inset-0" />

      {/* Voile de chargement, puis fondu lors des sauts en mouvement réduit */}
      <div
        ref={veilRef}
        className={cx("pointer-events-none absolute inset-0 z-30 bg-surface flex items-center justify-center transition-opacity duration-700", ready ? "opacity-0" : "opacity-100")}
        aria-hidden={ready}
      >
        {!ready && (
          <div className="text-center">
            <p className="font-black uppercase tracking-tight text-[clamp(2.5rem,7vw,5.5rem)] leading-none">
              {hero.firstName} <span className="text-amber-500">{hero.lastName}</span>
            </p>
            <p className="mt-4 font-mono text-xs tracking-[0.18em] uppercase text-ink-muted">{t("tour.loading")}</p>
          </div>
        )}
      </div>

      {/* Barre du haut */}
      <div
        data-tour-ui
        className={cx("absolute top-0 inset-x-0 z-20 flex items-center justify-between gap-3 px-4 md:px-8 h-16 md:h-[76px] transition-colors duration-500", currentRoom === "hero" && "text-white")}
      >
        <button type="button" onClick={() => api.current?.goTo(0)} className="text-lg md:text-xl font-bold tracking-tight cursor-pointer" aria-label={fullName}>
          <span className="text-amber-500">{hero.firstName}</span> {hero.lastName}
        </button>
        <div className="flex items-center gap-1.5 md:gap-2">
          <LanguageSwitcher />
          <button type="button" onClick={toggleTheme} aria-label={t("tour.theme")} className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-surface-muted transition-colors cursor-pointer">
            {theme === "dark" ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={() => callbacks.current.onClassic()}
            className="inline-flex items-center gap-2 h-10 px-3 md:px-4 rounded-full border border-line bg-card/80 text-sm font-medium hover:border-amber-500 hover:text-amber-500 transition-colors cursor-pointer"
          >
            <LayoutList className="w-4 h-4" />
            <span className="max-sm:hidden">{t("tour.classic")}</span>
          </button>
        </div>
      </div>

      {/* Salle en cours + mini-plan */}
      <div data-tour-ui className="absolute z-20 left-4 md:left-8 top-16 md:top-[78px] pointer-events-none">
        <p className={cx("font-mono text-[11px] tracking-[0.16em] uppercase", currentRoom === "hero" ? "text-white/70" : "text-ink-muted")} aria-live="polite">
          {String(roomIndex + 1).padStart(2, "0")} / {String(rooms.length).padStart(2, "0")} — <span className={currentRoom === "hero" ? "text-white" : "text-ink"}>{t(`tour.rooms.${currentRoom}`)}</span>
        </p>
      </div>
      {!compact && (
        <svg data-tour-ui viewBox="-4 0 208 36" className="absolute z-20 right-8 top-[82px] w-[260px] h-[45px] cursor-pointer" role="img" aria-label={t("tour.map")}>
          {layout.rooms.map((room) => {
            const x0 = (-room.z0 / layout.length) * 200;
            const x1 = (-room.z1 / layout.length) * 200;
            const active = room.key === currentRoom;
            return (
              <rect
                key={room.key}
                x={x0 + 0.6}
                y={4}
                width={Math.max(1, x1 - x0 - 1.2)}
                height={28}
                rx={2.5}
                className={cx("transition-colors", active ? "fill-amber-500/25 stroke-amber-500" : "fill-card/70 stroke-line hover:fill-amber-500/10")}
                strokeWidth={0.8}
                onClick={() => api.current?.goTo(firstStopOf(room.key))}
              >
                <title>{t(`tour.rooms.${room.key}`)}</title>
              </rect>
            );
          })}
          <g ref={mapDotRef} className="pointer-events-none">
            <path d="M0 0 L9 -6 A11 11 0 0 1 9 6 Z" className="fill-amber-500/45" />
            <circle r={2.6} className="fill-amber-500 stroke-card" strokeWidth={1} />
          </g>
        </svg>
      )}

      {/* Navigation du bas : salles */}
      <div data-tour-ui className="absolute z-20 bottom-0 inset-x-0 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col items-center gap-3 pointer-events-none">
        {showHint && (
          <p className="px-4 py-2 rounded-full bg-ink/80 text-surface text-[13px] font-medium">{compact ? t("tour.hintTouch") : t("tour.hintDesktop")}</p>
        )}
        <div className="pointer-events-auto flex items-center gap-2 max-w-full px-3">
          <button
            type="button"
            onClick={() => api.current?.step(-1)}
            disabled={current === 0}
            aria-label={t("tour.previous")}
            className="shrink-0 w-11 h-11 rounded-full bg-card border border-line flex items-center justify-center hover:border-amber-500 disabled:opacity-40 transition-colors cursor-pointer disabled:cursor-default"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <nav ref={chipsRef} aria-label={t("tour.map")} className="relative min-w-0 overflow-x-auto [scrollbar-width:none] rounded-full bg-card/90 border border-line p-1">
            <ul className="flex gap-1 w-max">
              {rooms.map((room) => (
                <li key={room}>
                  <button
                    type="button"
                    onClick={() => api.current?.goTo(firstStopOf(room))}
                    aria-current={room === currentRoom ? "step" : undefined}
                    className={cx(
                      "h-9 px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap transition-colors cursor-pointer",
                      room === currentRoom ? "bg-amber-500 text-white" : "text-ink-body hover:bg-surface-muted"
                    )}
                  >
                    {t(`tour.rooms.${room}`)}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <button
            type="button"
            onClick={() => api.current?.step(1)}
            disabled={current >= stops.length - 1}
            aria-label={t("tour.next")}
            className="shrink-0 w-11 h-11 rounded-full bg-card border border-line flex items-center justify-center hover:border-amber-500 disabled:opacity-40 transition-colors cursor-pointer disabled:cursor-default"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      {hosts.rooms.map(({ room, el }) => createPortal(<RoomPanel room={room} compact={compact} onOpenContact={() => callbacks.current.onOpenContact()} />, el, room))}
      {hosts.captions.map((el, k) =>
        createPortal(
          <ProjectCaption project={projects.items[k]} index={k} total={projects.items.length} compact={compact} onOpen={() => callbacks.current.onOpenProject(projects.items[k])} />,
          el,
          `caption-${projects.items[k].id}`
        )
      )}
    </div>
  );
}

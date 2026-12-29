// Ce que partagent les mini-jeux de la visite (penaltys, basket)
import * as THREE from "three";
import type { Actor } from "./actor";

export type GameMode = "idle" | "shoot" | "keep" | "hoops";
export type GameOutcome = "goal" | "save" | "miss";
export interface GameState {
  mode: GameMode;
  /** ready : au joueur (ou au tireur) de jouer ; flight : ballon parti ; result : verdict ; over : série finie */
  phase: "ready" | "flight" | "result" | "over";
  outcomes: GameOutcome[];
}
export const SHOTS = 5;
export const GAME_IDLE: GameState = { mode: "idle", phase: "ready", outcomes: [] };

export interface GameOptions {
  accent: string;
  compact: boolean;
  /** Le personnage de la visite : c'est lui qui joue */
  hero: Actor;
  /** Mouvement réduit demandé : poses fixes */
  still: boolean;
  onChange: (s: GameState) => void;
}

export interface MiniGame {
  /** Avance la partie ; `near` : le terrain est visible. Renvoie true tant qu'il faut redessiner */
  update: (dt: number, near: boolean) => boolean;
  start: (mode: Exclude<GameMode, "idle">) => void;
  stop: () => void;
  playing: () => boolean;
  /** Où le guide présente le terrain (coordonnées du monde) */
  spot: THREE.Vector3;
  aim: (ray: THREE.Ray) => void;
  nudge: (dx: number, dy: number) => void;
  press: () => void;
  release: () => void;
}

/** Passage du repère d'un terrain (mur en z = 0, jeu vers +z) à celui du monde */
export function fieldFrame(root: THREE.Object3D) {
  const v = new THREE.Vector3();
  return {
    at: (x: number, z: number) => root.localToWorld(v.set(x, 0, z)),
    yaw: (local: number) => local + root.rotation.y,
  };
}

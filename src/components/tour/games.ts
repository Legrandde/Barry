// Ce que partagent les mini-jeux de la visite (penaltys, basket)
import * as THREE from "three";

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

export interface MiniGame {
  /** Avance la partie ; renvoie true tant qu'il faut redessiner */
  update: (dt: number) => boolean;
  start: (mode: Exclude<GameMode, "idle">) => void;
  stop: () => void;
  playing: () => boolean;
  /** Caméra derrière le but (rôle de gardien) */
  keeping: () => boolean;
  aim: (ray: THREE.Ray) => void;
  nudge: (dx: number, dy: number) => void;
  press: () => void;
  release: () => void;
}

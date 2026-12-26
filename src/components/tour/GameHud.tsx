// Interface des mini-jeux : choix du rôle, score et verdict
import { useTranslation } from "react-i18next";
import { ArrowRight, Goal, Hand, X } from "lucide-react";
import { cx } from "../ui/styles";
import { SHOTS, type GameMode, type GameState } from "./games";
import type { GameKind } from "./world";

interface GameHudProps {
  kind: GameKind;
  state: GameState;
  compact: boolean;
  /** Téléphone en paysage : carte resserrée */
  short: boolean;
  /** Balade libre : la carte laisse la place au joystick */
  free: boolean;
  onPlay: (mode: Exclude<GameMode, "idle">) => void;
  onQuit: () => void;
  onSkip: () => void;
}

const primary = "inline-flex items-center justify-center gap-2 h-11 px-5 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-semibold transition-colors cursor-pointer";
const secondary = "inline-flex items-center justify-center gap-2 h-11 px-5 rounded-full border border-line text-ink font-semibold hover:border-amber-500 hover:text-amber-500 transition-colors cursor-pointer";

export default function GameHud({ kind, state, compact, short, free, onPlay, onQuit, onSkip }: GameHudProps) {
  const { t } = useTranslation();
  const { mode, phase, outcomes } = state;
  const won = mode === "keep" ? "save" : "goal";
  const score = outcomes.filter((x) => x === won).length;
  const last = outcomes[outcomes.length - 1];

  if (mode === "idle" || phase === "over") {
    const over = phase === "over";
    const other = mode === "keep" ? "shoot" : "keep";
    return (
      <div
        data-tour-ui
        className={cx(
          "absolute z-20 rounded-[24px] bg-card border backdrop-blur-xl border-line shadow-xl",
          short ? "p-3" : "p-5",
          compact ? cx("inset-x-4 text-center", free ? "top-24" : "bottom-24") : "left-8 top-1/2 -translate-y-1/2", !compact && (short ? "w-[230px]" : "w-[300px]")
        )}
      >
        <h2 className={cx("font-extrabold tracking-tight", short ? "text-base" : "text-xl")} aria-live="polite">
          {over ? t(mode === "keep" ? "tour.game.saved" : "tour.game.scored", { count: score, total: SHOTS }) : t(kind === "hoops" ? "tour.game.hoopsTitle" : "tour.game.title")}
        </h2>
        {!over && !(compact && free) && !short && <p className="mt-2 text-[14px] leading-relaxed text-ink-muted">{t(kind === "hoops" ? "tour.game.hoopsIntro" : "tour.game.intro")}</p>}
        <div className={cx("flex", short ? "mt-2 gap-1" : "mt-4 gap-2", compact ? "flex-wrap justify-center" : "flex-col")}>
          {over ? (
            <>
              <button type="button" className={primary} onClick={() => mode !== "idle" && onPlay(mode)}>
                {t("tour.game.again")}
              </button>
              {kind === "penalty" && (
                <button type="button" className={secondary} onClick={() => onPlay(other)}>
                  {t(`tour.game.${other}`)}
                </button>
              )}
            </>
          ) : kind === "hoops" ? (
            <button type="button" className={primary} onClick={() => onPlay("hoops")}>
              {t("tour.game.hoopsPlay")}
            </button>
          ) : (
            <>
              <button type="button" className={primary} onClick={() => onPlay("shoot")}>
                <Goal size={18} /> {t("tour.game.shoot")}
              </button>
              <button type="button" className={secondary} onClick={() => onPlay("keep")}>
                <Hand size={18} /> {t("tour.game.keep")}
              </button>
            </>
          )}
          {!free && (
            <button type="button" className="inline-flex items-center justify-center gap-2 h-11 px-2 whitespace-nowrap text-ink-muted font-medium hover:text-ink transition-colors cursor-pointer" onClick={onSkip}>
              {t("tour.game.skip")} <ArrowRight size={16} />
            </button>
          )}
        </div>
      </div>
    );
  }

  const verdict = phase === "result" && last ? t(mode === "keep" && last === "goal" ? "tour.game.conceded" : mode === "hoops" ? (last === "goal" ? "tour.game.basket" : "tour.game.hoopsMiss") : `tour.game.${last}`) : "";
  const help = mode === "hoops" ? (compact ? "tour.game.hoopsHelpTouch" : "tour.game.hoopsHelp") : mode === "keep" ? (compact ? "tour.game.glovesTouch" : "tour.game.gloves") : compact ? "tour.game.aimTouch" : "tour.game.aim";
  return (
    <div data-tour-ui className="absolute z-20 inset-x-0 flex flex-col items-center gap-3 px-4 pointer-events-none" style={{ top: short ? 8 : 96 }}>
      <div className="pointer-events-auto flex items-center gap-3 rounded-full bg-card/95 border border-line pl-4 pr-1.5 py-1.5">
        <span className="flex gap-1.5" role="img" aria-label={t(mode === "keep" ? "tour.game.saved" : "tour.game.scored", { count: score, total: SHOTS })}>
          {Array.from({ length: SHOTS }, (_, i) => (
            <span key={i} className={cx("w-3 h-3 rounded-full border", outcomes[i] === undefined ? "border-ink-muted" : outcomes[i] === won ? "bg-green-500 border-green-500" : "bg-red-500 border-red-500")} />
          ))}
        </span>
        <button type="button" onClick={onQuit} aria-label={t("tour.game.quit")} className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-surface-muted transition-colors cursor-pointer">
          <X size={18} />
        </button>
      </div>
      {phase === "ready" && outcomes.length === 0 && <p className="px-4 py-2 rounded-full bg-ink/80 text-surface text-[13px] font-medium">{t(help)}</p>}
      <p aria-live="polite" className={cx("font-black uppercase tracking-tight leading-none", compact ? "text-4xl" : "text-6xl", last === won ? "text-green-500" : "text-red-500")}>
        {verdict}
      </p>
    </div>
  );
}

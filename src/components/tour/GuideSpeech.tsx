// Ce que dit le guide à l'arrêt en cours, avec le bouton pour le suivre à l'étape d'après
import { useTranslation } from "react-i18next";
import { ArrowRight } from "lucide-react";
import { cx } from "../ui/styles";

interface GuideSpeechProps {
  name: string;
  text: string;
  compact: boolean;
  /** Absent au dernier arrêt */
  onNext?: () => void;
}

export default function GuideSpeech({ name, text, compact, onNext }: GuideSpeechProps) {
  const { t } = useTranslation();
  return (
    <div className={cx("pointer-events-auto flex items-center rounded-3xl bg-ink/90 text-surface animate-[speech-in_260ms_ease-out] motion-reduce:animate-none", compact ? "mx-3 gap-3 pl-4 pr-2 py-2" : "max-w-[760px] gap-5 pl-6 pr-2 py-2")}>
      <p aria-live="polite" className={cx("leading-snug", compact ? "text-[13px]" : "text-[15px]")}>
        <strong className="block text-[11px] tracking-[0.12em] uppercase text-amber-500">{name}</strong>
        <span className="sr-only">{text}</span>
        <span aria-hidden>
          {text.split(" ").map((word, i) => (
            <span key={i} className="animate-[word-in_180ms_ease-out_backwards] motion-reduce:animate-none" style={{ animationDelay: `${180 + i * 65}ms` }}>
              {word}{" "}
            </span>
          ))}
        </span>
      </p>
      {onNext && (
        <button type="button" onClick={onNext} aria-label={compact ? t("tour.guide.next") : undefined} className={cx("shrink-0 inline-flex items-center justify-center gap-2 h-10 rounded-full bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold transition-colors cursor-pointer", compact ? "w-10" : "px-4")}>
          {!compact && t("tour.guide.next")} <ArrowRight size={16} />
        </button>
      )}
    </div>
  );
}

import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { cx } from "./styles";

interface SectionProps {
  id: string;
  /** "muted" : fond légèrement teinté, pour alterner les sections */
  tone?: "default" | "muted";
  width?: "default" | "narrow" | "wide";
  className?: string;
  children: ReactNode;
}

const WIDTHS = { default: "max-w-6xl", narrow: "max-w-4xl", wide: "max-w-7xl" };

/** Conteneur standard d'une section du site (fond, marges, largeur maximale). */
export function Section({ id, tone = "default", width = "default", className, children }: SectionProps) {
  return (
    <section id={id} className={cx("px-4 md:px-8", tone === "muted" ? "bg-surface-muted" : "bg-surface", className)}>
      <div className={cx(WIDTHS[width], "mx-auto")}>{children}</div>
    </section>
  );
}

interface SectionHeaderProps {
  eyebrow?: string;
  title: ReactNode;
  description?: string;
  align?: "center" | "left";
  /** "tight" : moins d'espace sous l'en-tête (texte qui suit directement) */
  spacing?: "default" | "tight";
}

/** Sur-titre, titre et description d'une section, avec la même animation partout. */
export function SectionHeader({ eyebrow, title, description, align = "center", spacing = "default" }: SectionHeaderProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.6 }}
      className={cx(spacing === "tight" ? "mb-2" : "mb-14", align === "center" && "text-center")}
    >
      {eyebrow && <span className="text-sm font-semibold text-amber-500 uppercase tracking-wider">{eyebrow}</span>}
      <h2 className="text-4xl md:text-5xl font-bold mt-2 mb-4 text-ink tracking-tight">{title}</h2>
      {description && (
        <p className={cx("text-lg text-ink-muted max-w-2xl", align === "center" && "mx-auto")}>{description}</p>
      )}
    </motion.div>
  );
}

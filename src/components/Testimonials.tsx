import { Quote, Star, ChevronLeft, ChevronRight } from "lucide-react";
import { motion } from "framer-motion";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useContent } from "../contexts/content";
import { Section, SectionHeader } from "./ui/Section";
import { cx } from "./ui/styles";

const itemVariants = {
  hidden: { opacity: 0, x: 50 },
  visible: { opacity: 1, x: 0, transition: { duration: 0.5 } },
};

const navButton =
  "absolute top-1/2 -translate-y-1/2 p-3 rounded-full bg-surface text-ink border border-line shadow-lg hover:bg-surface-muted transition-colors cursor-pointer";

export default function Testimonials() {
  const { t } = useTranslation();
  const { testimonials } = useContent();
  const [currentIndex, setCurrentIndex] = useState(0);

  const items = testimonials.items;
  if (items.length === 0) return null;

  const safeIndex = currentIndex % items.length;
  const current = items[safeIndex];

  const next = () => setCurrentIndex((prev) => (prev + 1) % items.length);
  const previous = () => setCurrentIndex((prev) => (prev - 1 + items.length) % items.length);

  return (
    <Section id="testimonials" tone="muted" width="narrow">
      <SectionHeader eyebrow={testimonials.eyebrow} title={testimonials.title} description={testimonials.description} />

      <div className="relative">
        <motion.figure
          key={safeIndex}
          variants={itemVariants}
          initial="hidden"
          animate="visible"
          className="p-8 md:p-12 rounded-3xl bg-card border border-line"
        >
          <Quote className="mx-auto mb-6 text-amber-500" size={40} />

          <div className="flex justify-center gap-1 mb-6" aria-label={`${current.rating}/5`}>
            {Array.from({ length: current.rating }, (_, i) => (
              <Star fill="currentColor" key={i} className="text-amber-400" size={20} />
            ))}
          </div>

          <blockquote className="text-lg md:text-xl text-center mb-8 italic text-ink-body">“{current.text}”</blockquote>

          <figcaption className="flex flex-col items-center">
            {current.image && (
              <img src={current.image} alt={current.name} className="w-20 h-20 rounded-full object-cover mb-4 ring-4 ring-amber-500" />
            )}
            <span className="text-xl font-bold text-ink">{current.name}</span>
            <span className="text-sm text-ink-muted">
              {current.role}
              {current.company ? ` — ${current.company}` : ""}
            </span>
          </figcaption>
        </motion.figure>

        {items.length > 1 && (
          <>
            <button onClick={previous} className={cx(navButton, "left-2 md:-left-5")} aria-label={t("testimonials.previous")}>
              <ChevronLeft size={20} />
            </button>
            <button onClick={next} className={cx(navButton, "right-2 md:-right-5")} aria-label={t("testimonials.next")}>
              <ChevronRight size={20} />
            </button>
          </>
        )}
      </div>

      {items.length > 1 && (
        <div className="flex justify-center gap-2 mt-6">
          {items.map((_, index) => (
            <button
              key={index}
              onClick={() => setCurrentIndex(index)}
              className={cx("h-2.5 rounded-full transition-all cursor-pointer", index === safeIndex ? "bg-amber-500 w-8" : "bg-field-line w-2.5")}
              aria-label={t("testimonials.goTo", { index: index + 1 })}
              aria-current={index === safeIndex}
            />
          ))}
        </div>
      )}
    </Section>
  );
}

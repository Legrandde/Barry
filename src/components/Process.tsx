import { Search, Lightbulb, Code, Rocket, CircleCheck } from "lucide-react";
import { motion, type Variants } from "framer-motion";
import type { ReactNode } from "react";
import { useContent } from "../contexts/content";
import { Section, SectionHeader } from "./ui/Section";
import { card, cx, iconBox } from "./ui/styles";

const PROCESS_ICONS: Record<string, ReactNode> = {
  search: <Search size={22} />,
  lightbulb: <Lightbulb size={22} />,
  code: <Code size={22} />,
  rocket: <Rocket size={22} />,
  check: <CircleCheck size={22} />,
  default: <Code size={22} />,
};

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.15 } },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, x: -30 },
  visible: { opacity: 1, x: 0, transition: { duration: 0.6, ease: "easeOut" } },
};

export default function Process() {
  const { process } = useContent();

  return (
    <Section id="process">
      <SectionHeader eyebrow={process.eyebrow} title={process.title} description={process.description} />

      <motion.ol variants={containerVariants} initial="hidden" whileInView="visible" viewport={{ once: true }} className="relative space-y-6">
        {/* Ligne de la frise, alignée sur le centre des numéros */}
        <div className="hidden md:block absolute left-6 top-6 bottom-6 w-px -translate-x-1/2 bg-line" aria-hidden="true" />

        {process.steps.map((step, idx) => (
          <motion.li key={idx} variants={itemVariants} className="relative flex flex-col md:flex-row items-start gap-4 md:gap-6">
            <div className="flex items-center gap-4 md:flex-col md:gap-3">
              <div className="relative z-10 shrink-0 w-12 h-12 rounded-xl flex items-center justify-center font-bold text-lg bg-surface border-2 border-amber-500 text-amber-600 dark:text-amber-400">
                {step.number}
              </div>
              <div className={cx(iconBox, "p-3 md:hidden")}>{PROCESS_ICONS[step.icon] ?? PROCESS_ICONS.default}</div>
            </div>

            <div className={cx(card, "flex-1 p-6 flex gap-4")}>
              <div className={cx(iconBox, "hidden md:inline-flex p-3 h-fit")}>{PROCESS_ICONS[step.icon] ?? PROCESS_ICONS.default}</div>
              <div>
                <h3 className="text-xl font-bold mb-2 text-ink">{step.title}</h3>
                <p className="text-ink-muted">{step.description}</p>
              </div>
            </div>
          </motion.li>
        ))}
      </motion.ol>
    </Section>
  );
}

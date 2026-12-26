import { Briefcase, Calendar } from "lucide-react";
import { motion, type Variants } from "framer-motion";
import { useContent } from "../contexts/content";
import { Section, SectionHeader } from "./ui/Section";
import { card, chip, cx, iconBox } from "./ui/styles";

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.2 } },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, x: -50 },
  visible: { opacity: 1, x: 0, transition: { duration: 0.5, ease: "easeOut" } },
};

export default function Parcours() {
  const { parcours } = useContent();

  return (
    <Section id="parcours" tone="muted">
      <SectionHeader eyebrow={parcours.eyebrow} title={parcours.title} description={parcours.description} />

      <motion.ol variants={containerVariants} initial="hidden" whileInView="visible" viewport={{ once: true }} className="relative space-y-12">
        <div className="absolute left-6 md:left-1/2 top-0 bottom-0 w-px -translate-x-1/2 bg-line" aria-hidden="true" />

        {parcours.items.map((exp, index) => (
          <motion.li
            key={exp.id}
            variants={itemVariants}
            className={cx("relative flex flex-col items-start md:items-center gap-6", index % 2 === 0 ? "md:flex-row" : "md:flex-row-reverse")}
          >
            <div className="absolute left-6 md:left-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-amber-500 ring-4 ring-surface-muted z-10" />

            <div className={cx(card, "ml-14 md:ml-0 md:w-[45%] p-6")}>
              <div className="flex items-start gap-4 mb-4">
                <div className={cx(iconBox, "p-3")}>
                  <Briefcase size={22} />
                </div>
                <div className="flex-1">
                  <h3 className="text-xl font-bold mb-1 text-ink">{exp.title}</h3>
                  <p className="text-lg font-semibold mb-2 text-amber-500">{exp.company}</p>
                  <p className="flex items-center gap-2 text-sm text-ink-muted">
                    <Calendar className="w-4 h-4" />
                    {exp.period}
                  </p>
                </div>
              </div>

              <p className="mb-4 text-ink-body">{exp.description}</p>

              {exp.technologies?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {exp.technologies.map((tech, techIndex) => (
                    <span key={techIndex} className={chip}>
                      {tech}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </motion.li>
        ))}
      </motion.ol>
    </Section>
  );
}

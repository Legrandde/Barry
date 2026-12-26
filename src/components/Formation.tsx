import { GraduationCap, Calendar, Award } from "lucide-react";
import { motion, type Variants } from "framer-motion";
import { useTranslation } from "react-i18next";
import { useContent } from "../contexts/content";
import { Section, SectionHeader } from "./ui/Section";
import { card, cx, iconBox } from "./ui/styles";

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.2 } },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 50 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: "easeOut" } },
};

export default function Formation() {
  const { t } = useTranslation();
  const { formation } = useContent();

  return (
    <Section id="formation">
      <SectionHeader eyebrow={formation.eyebrow} title={formation.title} description={formation.description} />

      <motion.div
        variants={containerVariants}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true }}
        className="flex flex-wrap justify-center gap-6"
      >
        {formation.items.map((edu) => (
          <motion.div
            key={edu.id}
            variants={itemVariants}
            className={cx(card, "relative overflow-hidden w-full md:w-[calc(50%-12px)] lg:w-[400px]")}
          >
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600" />

            <div className="p-6">
              <motion.div
                initial={{ scale: 0 }}
                whileInView={{ scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
                className={cx(iconBox, "p-4 mb-4")}
              >
                <GraduationCap size={30} />
              </motion.div>

              <h3 className="text-xl font-bold mb-2 text-ink">{edu.degree}</h3>
              <p className="text-lg font-semibold mb-3 text-amber-500">{edu.institution}</p>

              <p className="flex items-center gap-2 mb-4 text-sm text-ink-muted">
                <Calendar className="w-4 h-4" />
                {edu.period}
              </p>

              <p className="mb-4 text-sm text-ink-body">{edu.description}</p>

              {edu.achievements?.length > 0 && (
                <div className="pt-4 border-t border-line">
                  <div className="flex items-center gap-2 mb-2">
                    <Award className="text-amber-500" size={16} />
                    <span className="text-sm font-semibold text-ink-body">{t("formation.achievements")}</span>
                  </div>
                  <ul className="space-y-1">
                    {edu.achievements.map((achievement, index) => (
                      <li key={index} className="text-xs flex items-center gap-2 text-ink-muted">
                        <span className="w-1.5 h-1.5 shrink-0 rounded-full bg-amber-500" />
                        {achievement}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </motion.div>
        ))}
      </motion.div>
    </Section>
  );
}

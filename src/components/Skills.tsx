import { Code, Database, Smartphone, Cloud, Wrench } from "lucide-react";
import { motion, type Variants } from "framer-motion";
import type { ReactNode } from "react";
import { useContent } from "../contexts/content";
import { Section, SectionHeader } from "./ui/Section";
import { card, cx, iconBox } from "./ui/styles";

const SKILL_ICONS: Record<string, ReactNode> = {
  code: <Code size={22} />,
  database: <Database size={22} />,
  mobile: <Smartphone size={22} />,
  cloud: <Cloud size={22} />,
  tools: <Wrench size={22} />,
  default: <Code size={22} />,
};

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.1 } },
};

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 30 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: "easeOut" } },
};

export default function Skills() {
  const { skills } = useContent();

  return (
    <Section id="skills">
      <SectionHeader eyebrow={skills.eyebrow} title={skills.title} description={skills.description} />

      <motion.div
        variants={containerVariants}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true }}
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
      >
        {skills.categories.map((category) => (
          <motion.div key={category.id} variants={cardVariants} whileHover={{ y: -2 }} className={cx(card, "p-6")}>
            <div className="flex items-center gap-3 mb-6">
              <div className={cx(iconBox, "p-3")}>{SKILL_ICONS[category.icon] ?? SKILL_ICONS.default}</div>
              <h3 className="text-xl font-bold text-ink">{category.name}</h3>
            </div>

            <ul className="space-y-4">
              {category.skills.map((skill, index) => (
                <li key={index}>
                  <div className="flex justify-between mb-2">
                    <span className="text-sm font-medium text-ink-body">{skill.name}</span>
                    <span className="text-sm font-semibold text-amber-500">{skill.level}%</span>
                  </div>
                  <div
                    className="h-2 rounded-full overflow-hidden bg-field"
                    role="progressbar"
                    aria-label={skill.name}
                    aria-valuenow={skill.level}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <motion.div
                      initial={{ width: 0 }}
                      whileInView={{ width: `${skill.level}%` }}
                      viewport={{ once: true }}
                      transition={{ duration: 1, delay: index * 0.1 }}
                      className="h-full bg-gradient-to-r from-amber-400 to-amber-600 rounded-full"
                    />
                  </div>
                </li>
              ))}
            </ul>
          </motion.div>
        ))}
      </motion.div>
    </Section>
  );
}

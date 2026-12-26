import { Workflow, Users, Award, Code, Clock, Star } from "lucide-react";
import { motion, useInView, type Variants } from "framer-motion";
import { useRef, useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useContent } from "../contexts/content";
import { intlLocale, type LanguageCode } from "../i18n";
import { Section, SectionHeader } from "./ui/Section";
import { card, cx } from "./ui/styles";

const STAT_ICONS: Record<string, ReactNode> = {
  projects: <Workflow size={32} />,
  users: <Users size={32} />,
  award: <Award size={32} />,
  code: <Code size={32} />,
  clock: <Clock size={32} />,
  star: <Star fill="currentColor" size={32} />,
  default: <Workflow size={32} />,
};

function AnimatedCounter({ value, suffix, duration = 2 }: { value: number; suffix?: string; duration?: number }) {
  const { i18n } = useTranslation();
  const [count, setCount] = useState(0);
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true });

  useEffect(() => {
    if (!isInView) return;
    const increment = value / (duration * 60);
    const timer = setInterval(() => {
      setCount((prev) => {
        const next = prev + increment;
        if (next >= value) {
          clearInterval(timer);
          return value;
        }
        return next;
      });
    }, 1000 / 60);
    return () => clearInterval(timer);
  }, [isInView, value, duration]);

  // Séparateur de milliers selon la langue (1 000 / 1,000)
  const formatted = new Intl.NumberFormat(intlLocale(i18n.resolvedLanguage as LanguageCode)).format(Math.floor(count));

  return (
    <span ref={ref}>
      {formatted}
      {suffix}
    </span>
  );
}

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.15 } },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 30, scale: 0.9 },
  visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.6, ease: "easeOut" } },
};

export default function Stats() {
  const { stats } = useContent();

  return (
    <Section id="stats">
      <SectionHeader eyebrow={stats.eyebrow} title={stats.title} />
      <motion.div
        variants={containerVariants}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true }}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6"
      >
        {stats.items.map((stat, idx) => (
          <motion.div key={idx} variants={itemVariants} whileHover={{ y: -2 }} className={cx(card, "p-6")}>
            <div className={cx("inline-flex p-3.5 rounded-xl mb-4 bg-gradient-to-br text-white", stat.color)}>
              {STAT_ICONS[stat.icon] ?? STAT_ICONS.default}
            </div>
            <div className={cx("text-4xl md:text-5xl font-bold mb-2 bg-gradient-to-r bg-clip-text text-transparent", stat.color)}>
              <AnimatedCounter value={stat.value} suffix={stat.suffix} />
            </div>
            <p className="text-sm font-medium text-ink-muted">{stat.label}</p>
          </motion.div>
        ))}
      </motion.div>
    </Section>
  );
}

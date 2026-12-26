import { ArrowRight } from "lucide-react";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import type { ProjectItem } from "../types/content";
import { button, card, cx } from "./ui/styles";

interface ProjectCardProps {
  project: ProjectItem;
  onClick: () => void;
}

const TYPE_BADGES: Record<ProjectItem["type"], string> = {
  web: "bg-blue-500/85",
  mobile: "bg-green-500/85",
  desktop: "bg-purple-500/85",
  other: "bg-gray-500/85",
};

export default function ProjectCard({ project, onClick }: ProjectCardProps) {
  const { t } = useTranslation();

  return (
    <motion.article
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      whileHover={{ y: -5 }}
      className="w-full md:w-96"
    >
      <button
        type="button"
        onClick={onClick}
        className={cx(card, "group flex flex-col w-full h-full overflow-hidden text-left cursor-pointer")}
      >
        <div className="relative w-full h-48 overflow-hidden">
          <img
            src={project.mainImage}
            alt={project.title}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <span className={cx("absolute top-3 right-3 px-2.5 py-1 rounded-full text-xs font-semibold text-white", TYPE_BADGES[project.type])}>
            {t(`projects.type.${project.type}`)}
          </span>
        </div>
        <div className="flex flex-col flex-1 p-5">
          <h3 className="text-xl font-bold mb-2 text-ink">{project.title}</h3>
          <p className="text-sm mb-5 line-clamp-2 text-ink-muted">{project.description}</p>
          <span className={cx(button("primary", "sm"), "mt-auto self-end")}>
            {t("projects.learnMore")}
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </div>
      </button>
    </motion.article>
  );
}

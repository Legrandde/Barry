import { motion, AnimatePresence } from "framer-motion";
import { X, ExternalLink, Play } from "lucide-react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import type { ProjectItem } from "../types/content";
import { button, cx } from "./ui/styles";

interface ProjectModalProps {
  project: ProjectItem | null;
  isOpen: boolean;
  onClose: () => void;
}

export default function ProjectModal({ project, isOpen, onClose }: ProjectModalProps) {
  const { t } = useTranslation();

  // Fermeture au clavier (Échap)
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!project) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="modal-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-8 bg-black/75 backdrop-blur-sm"
        >
          <motion.div
            key="modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-modal-title"
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-5xl rounded-3xl overflow-hidden shadow-2xl flex flex-col md:flex-row bg-surface text-ink h-[min(88vh,580px)]"
          >
            <div className="relative w-full md:w-1/2 h-56 md:h-full shrink-0">
              <img src={project.mainImage} alt={project.title} className="w-full h-full object-cover" />
              <span className="absolute top-4 left-4 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-widest bg-black/40 text-amber-400 border border-amber-500/40 backdrop-blur-sm">
                {t(`projects.type.${project.type}`)}
              </span>
              {/* Transition douce vers le contenu (mobile) */}
              <div className="absolute bottom-0 left-0 right-0 h-16 md:hidden bg-gradient-to-b from-transparent to-surface" />
            </div>

            <div className="flex flex-col flex-1 p-6 md:p-8 overflow-hidden">
              <button
                onClick={onClose}
                aria-label={t("projectModal.close")}
                className="absolute top-4 right-4 p-1.5 rounded-full text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>

              <p className="text-xs uppercase tracking-widest text-amber-500 font-semibold mb-2">{project.category}</p>
              <h2 id="project-modal-title" className="text-2xl md:text-3xl font-bold leading-tight mb-3">
                {project.title}
              </h2>
              <p className="text-sm leading-relaxed mb-5 text-ink-muted">{project.description}</p>

              <div className="w-10 h-px mb-5 bg-line" />

              <p className="text-xs uppercase tracking-widest font-semibold mb-2 text-ink-muted">{t("projectModal.stack")}</p>
              <div className="flex flex-wrap gap-2 mb-auto">
                {project.technologies.map((tech) => (
                  <span key={tech} className="px-3 py-1 rounded-full text-xs font-medium bg-surface-muted text-ink-body border border-line">
                    {tech}
                  </span>
                ))}
              </div>

              {project.images.length > 0 && (
                <div className="hidden md:flex gap-2 mt-5">
                  {project.images.slice(0, 3).map((img, i) => (
                    <div key={i} className="flex-1 rounded-lg overflow-hidden aspect-video">
                      <img
                        src={img}
                        alt={t("projectModal.screenshot", { title: project.title, index: i + 1 })}
                        className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                  ))}
                </div>
              )}

              {(project.liveUrl || project.demoUrl) && (
                <div className="flex gap-3 mt-5 pt-5 border-t border-dashed border-line">
                  {project.liveUrl && (
                    <a href={project.liveUrl} target="_blank" rel="noopener noreferrer" className={button("primary", "sm")}>
                      <ExternalLink size={14} />
                      {t("projectModal.visitSite")}
                    </a>
                  )}
                  {project.demoUrl && (
                    <a href={project.demoUrl} target="_blank" rel="noopener noreferrer" className={cx(button("ghost", "sm"), "border border-line")}>
                      <Play size={14} />
                      {t("projectModal.demo")}
                    </a>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

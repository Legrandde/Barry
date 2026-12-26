import { lazy, Suspense, useEffect, useState } from "react";
import { motion } from "framer-motion";
import type { Variants, Transition } from "framer-motion";
import Header from "../components/Header";
import Banner from "../components/Banner";
import About from "../components/About";
import Contact from "../components/Contact";
import Footer from "../components/Footer";
import Services from "../components/Services";
import Skills from "../components/Skills";
import Parcours from "../components/Parcours";
import Formation from "../components/Formation";
import Stats from "../components/Stats";
import Process from "../components/Process";
import CTA from "../components/CTA";
import ProjectsSection from "../components/ProjectsSection";
import ProjectModal from "../components/ProjectModal";
import Testimonials from "../components/Testimonials";
import { useTranslation } from "react-i18next";
import { useContent } from "../contexts/content";
import { track, trackPageview } from "../services/analytics";
import type { ProjectItem } from "../types/content";
import { BsWhatsapp } from "react-icons/bs";
import { Box } from "lucide-react";
import ContactDialog from "../components/tour/ContactDialog";

// three.js et la visite ne sont téléchargés que si la visite 3D est affichée
const VirtualTour = lazy(() => import("../components/tour/VirtualTour"));
const EXPERIENCE_KEY = "barry-experience";
type Experience = "tour" | "classic";

/** Choix du visiteur : ?classic / ?tour dans l'adresse, sinon le dernier choix mémorisé. */
function initialPreference(): Experience | null {
  const params = new URLSearchParams(window.location.search);
  if (params.has("classic")) return "classic";
  if (params.has("tour")) return "tour";
  const saved = localStorage.getItem(EXPERIENCE_KEY);
  return saved === "classic" || saved === "tour" ? saved : null;
}

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

const fadeUpVariants: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0 },
};

const fadeUpTransition: Transition = {
  duration: 0.55,
  ease: [0.16, 1, 0.3, 1],
};

export default function Portfolio() {
  const { t } = useTranslation();
  const { site, projects, testimonials, visibility } = useContent();
  const [selectedProject, setSelectedProject] = useState<ProjectItem | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [preference, setPreference] = useState<Experience | null>(initialPreference);
  const [tourUnsupported, setTourUnsupported] = useState(() => !hasWebGL());
  const [tourBusy, setTourBusy] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const tourAvailable = site.experience !== "classic" && !tourUnsupported;
  const showTour = tourAvailable && preference !== "classic";

  const chooseExperience = (mode: Experience) => {
    localStorage.setItem(EXPERIENCE_KEY, mode);
    setPreference(mode);
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    trackPageview();
  }, []);

  const isVisible = (key: string) => visibility[key] !== false;

  const handleProjectClick = (project: ProjectItem) => {
    track("project_open", project.slug);
    setSelectedProject(project);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setTimeout(() => setSelectedProject(null), 300);
  };

  const whatsappButton = site.whatsappNumber && (
    <button
      onClick={() => {
        track("whatsapp_click");
        window.open(`https://wa.me/${site.whatsappNumber}`, "_blank");
      }}
      className={`fixed right-5 p-3 rounded-2xl cursor-pointer bg-green-500 hover:bg-green-600 shadow-lg shadow-green-500/30 transition-colors z-40 ${
        showTour ? `bottom-28 md:bottom-5 ${tourBusy ? "hidden" : ""}` : "bottom-5"
      }`}
      aria-label={t("common.whatsapp")}
    >
      <BsWhatsapp color="white" size={28} />
    </button>
  );

  if (showTour) {
    return (
      <>
        <Suspense fallback={<div className="fixed inset-0 bg-surface" />}>
          <VirtualTour
            onOpenProject={handleProjectClick}
            onOpenContact={() => setContactOpen(true)}
            onClassic={() => chooseExperience("classic")}
            onBusy={setTourBusy}
            onUnsupported={() => setTourUnsupported(true)}
          />
        </Suspense>
        {whatsappButton}
        <ContactDialog open={contactOpen} onClose={() => setContactOpen(false)} />
        <ProjectModal project={selectedProject} isOpen={isModalOpen} onClose={handleCloseModal} />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-surface text-ink transition-colors duration-300">
      {whatsappButton}
      {tourAvailable && (
        <button
          type="button"
          onClick={() => chooseExperience("tour")}
          className="fixed bottom-5 left-5 z-40 inline-flex items-center gap-2 h-12 px-4 rounded-2xl bg-ink text-surface font-semibold shadow-lg hover:bg-amber-500 hover:text-white transition-colors cursor-pointer"
        >
          <Box className="w-5 h-5" /> {t("tour.tourMode")}
        </button>
      )}

      <motion.div initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
        <Header />
      </motion.div>

      {isVisible("hero") && (
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}>
          <Banner onProjectClick={handleProjectClick} />
        </motion.div>
      )}

      {isVisible("about") && (
        <motion.div variants={fadeUpVariants} initial="hidden" whileInView="visible" viewport={{ once: true }} transition={fadeUpTransition}>
          <About />
        </motion.div>
      )}

      {isVisible("services") && (
        <motion.div variants={fadeUpVariants} initial="hidden" whileInView="visible" viewport={{ once: true }} transition={fadeUpTransition}>
          <Services />
        </motion.div>
      )}

      {isVisible("skills") && (
        <motion.div variants={fadeUpVariants} initial="hidden" whileInView="visible" viewport={{ once: true }} transition={fadeUpTransition}>
          <Skills />
        </motion.div>
      )}

      {isVisible("stats") && (
        <motion.div variants={fadeUpVariants} initial="hidden" whileInView="visible" viewport={{ once: true }} transition={fadeUpTransition}>
          <Stats />
        </motion.div>
      )}

      {isVisible("parcours") && (
        <motion.div variants={fadeUpVariants} initial="hidden" whileInView="visible" viewport={{ once: true }} transition={fadeUpTransition}>
          <Parcours />
        </motion.div>
      )}

      {isVisible("formation") && (
        <motion.div variants={fadeUpVariants} initial="hidden" whileInView="visible" viewport={{ once: true }} transition={fadeUpTransition}>
          <Formation />
        </motion.div>
      )}

      {isVisible("process") && (
        <motion.div variants={fadeUpVariants} initial="hidden" whileInView="visible" viewport={{ once: true }} transition={fadeUpTransition}>
          <Process />
        </motion.div>
      )}

      {isVisible("projects") && (
        <motion.div variants={fadeUpVariants} initial="hidden" whileInView="visible" viewport={{ once: true }} transition={fadeUpTransition}>
          <ProjectsSection projects={projects.items} onProjectClick={handleProjectClick} />
        </motion.div>
      )}

      {isVisible("testimonials") && testimonials.items.length > 0 && (
        <motion.div variants={fadeUpVariants} initial="hidden" whileInView="visible" viewport={{ once: true }} transition={fadeUpTransition}>
          <Testimonials />
        </motion.div>
      )}

      {isVisible("contact") && (
        <motion.div variants={fadeUpVariants} initial="hidden" whileInView="visible" viewport={{ once: true }} transition={fadeUpTransition}>
          <Contact />
        </motion.div>
      )}

      {isVisible("cta") && (
        <motion.div initial={{ opacity: 0, scale: 0.97 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
          <CTA />
        </motion.div>
      )}

      <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ duration: 0.5 }}>
        <Footer />
      </motion.div>

      <ProjectModal project={selectedProject} isOpen={isModalOpen} onClose={handleCloseModal} />
    </div>
  );
}

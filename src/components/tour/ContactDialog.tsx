// Formulaire de contact ouvert par-dessus la visite 3D (même composant que la page classique).
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import Contact from "../Contact";

export default function ContactDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("nav.contact")}
      className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-black/70 backdrop-blur-sm p-3 md:p-8 flex items-start md:items-center justify-center"
      onClick={onClose}
    >
      <div className="relative w-full max-w-5xl rounded-3xl overflow-hidden bg-surface shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("tour.close")}
          className="absolute top-4 right-4 z-10 w-10 h-10 rounded-full bg-card border border-line flex items-center justify-center hover:border-amber-500 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
        <Contact />
      </div>
    </div>
  );
}

import { Check, Languages } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { currentLanguage, LANGUAGES } from "../i18n";
import { cx } from "./ui/styles";

/** Menu de choix de la langue (mémorisé dans le navigateur). */
export default function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const active = LANGUAGES.find((l) => l.code === currentLanguage()) ?? LANGUAGES[0];

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t("header.language")}
        className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-sm font-semibold text-ink-body hover:bg-surface-muted transition-colors cursor-pointer"
      >
        <Languages className="w-4 h-4" />
        {active.short}
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label={t("header.language")}
          className="absolute right-0 mt-2 w-40 p-1 rounded-xl border border-line bg-surface shadow-xl z-50"
        >
          {LANGUAGES.map((lang) => (
            <li key={lang.code}>
              <button
                type="button"
                role="option"
                aria-selected={lang.code === active.code}
                lang={lang.code}
                onClick={() => {
                  void i18n.changeLanguage(lang.code);
                  setOpen(false);
                }}
                className={cx(
                  "w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors cursor-pointer",
                  lang.code === active.code ? "text-amber-600 dark:text-amber-400 font-semibold" : "text-ink-body hover:bg-surface-muted"
                )}
              >
                {lang.label}
                {lang.code === active.code && <Check className="w-4 h-4" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

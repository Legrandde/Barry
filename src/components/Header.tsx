import { Menu, Phone, MapPin, Moon, Sun, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useTheme } from "../contexts/ThemeContext";
import { useContent } from "../contexts/content";
import LanguageSwitcher from "./LanguageSwitcher";
import { button, cx } from "./ui/styles";

const NAV_LINKS = [
  { href: "#accueil", label: "nav.home", key: "hero" },
  { href: "#about", label: "nav.about", key: "about" },
  { href: "#services", label: "nav.services", key: "services" },
  { href: "#skills", label: "nav.skills", key: "skills" },
  { href: "#parcours", label: "nav.parcours", key: "parcours" },
  { href: "#formation", label: "nav.formation", key: "formation" },
  { href: "#projets", label: "nav.projects", key: "projects" },
  { href: "#contact", label: "nav.contact", key: "contact" },
] as const;

export default function Header() {
  const { t } = useTranslation();
  const { theme, toggleTheme } = useTheme();
  const { site, visibility } = useContent();
  const [menuOpen, setMenuOpen] = useState(false);

  const navLinks = NAV_LINKS.filter((item) => visibility[item.key] !== false);

  return (
    <header className="sticky top-0 z-50 w-full backdrop-blur-md bg-surface/80 border-b border-line">
      <div className="flex px-4 py-3 w-full items-center justify-between gap-4 max-w-7xl mx-auto">
        <a href="#accueil" className="text-xl text-ink whitespace-nowrap">
          <span className="font-bold text-amber-500">{site.lastName}</span> {site.firstName}
        </a>

        <div className="flex items-center gap-2 md:gap-6">
          <div className="lg:flex hidden items-center gap-1.5 text-sm text-ink-body">
            <MapPin className="w-4 h-4 text-amber-500" />
            {site.location}
          </div>
          <a href={`tel:${site.phone.replace(/\s+/g, "")}`} className="sm:flex hidden items-center gap-1.5 text-sm text-ink-body hover:text-amber-500 transition-colors">
            <Phone className="w-4 h-4 text-amber-500" />
            {site.phone}
          </a>
          <a href="#contact" className={cx(button("outline", "sm"), "hidden sm:inline-flex")}>
            {t("header.contact")}
          </a>

          <LanguageSwitcher />

          <button
            onClick={toggleTheme}
            className="p-2 rounded-xl text-ink-body hover:bg-surface-muted transition-colors cursor-pointer"
            aria-label={t("header.toggleTheme")}
          >
            {theme === "dark" ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5" />}
          </button>

          <button
            className="md:hidden p-2 rounded-xl text-ink hover:bg-surface-muted transition-colors cursor-pointer"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={t("header.openMenu")}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      <nav className={cx(menuOpen ? "flex" : "hidden", "md:flex border-t border-line")}>
        <ul className="flex flex-col md:flex-row md:flex-wrap items-center justify-center gap-4 md:gap-8 w-full max-w-5xl mx-auto px-4 py-3">
          {navLinks.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="whitespace-nowrap text-sm font-medium text-ink-body hover:text-amber-500 transition-colors"
              >
                {t(link.label)}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}

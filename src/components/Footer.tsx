import type { ReactNode } from "react";
import { FaGithub, FaLinkedin, FaTwitter, FaFacebook, FaInstagram, FaYoutube, FaTiktok, FaWhatsapp } from "react-icons/fa";
import { PhoneCall, Mail, Globe, MapPin } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useContent } from "../contexts/content";
import { track } from "../services/analytics";

// Logos de marques : react-icons ; icônes génériques : lucide
const SOCIAL_ICONS: Record<string, ReactNode> = {
  github: <FaGithub size={18} />,
  linkedin: <FaLinkedin size={18} />,
  twitter: <FaTwitter size={18} />,
  x: <FaTwitter size={18} />,
  facebook: <FaFacebook size={18} />,
  instagram: <FaInstagram size={18} />,
  youtube: <FaYoutube size={18} />,
  tiktok: <FaTiktok size={18} />,
  whatsapp: <FaWhatsapp size={18} />,
  email: <Mail size={18} />,
  website: <Globe size={18} />,
};

const QUICK_LINKS = [
  { href: "#accueil", label: "nav.home", key: "hero" },
  { href: "#about", label: "nav.about", key: "about" },
  { href: "#services", label: "nav.services", key: "services" },
  { href: "#skills", label: "nav.skills", key: "skills" },
  { href: "#parcours", label: "nav.parcours", key: "parcours" },
  { href: "#formation", label: "nav.formation", key: "formation" },
  { href: "#projets", label: "nav.projects", key: "projects" },
  { href: "#testimonials", label: "nav.testimonials", key: "testimonials" },
  { href: "#contact", label: "nav.contact", key: "contact" },
] as const;

export default function Footer() {
  const { t } = useTranslation();
  const { site, contact, visibility, testimonials } = useContent();

  // Pas de lien vers une section masquée (ou des témoignages vides)
  const links = QUICK_LINKS.filter(
    (link) => visibility[link.key] !== false && (link.key !== "testimonials" || testimonials.items.length > 0)
  );

  return (
    <footer className="w-full border-t border-line bg-surface">
      <div className="max-w-7xl mx-auto px-4 py-16">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10 mb-10">
          <div>
            <p className="text-2xl font-bold mb-4 text-ink">
              <span className="text-amber-500">{site.lastName}</span> {site.firstName}
            </p>
            <p className="mb-5 text-ink-muted">{site.footerDescription}</p>
            <div className="flex gap-3">
              {contact.socials.map((social) => (
                <a
                  key={social.id}
                  href={social.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => track("social_click", social.icon)}
                  className="p-2.5 rounded-xl border border-line text-ink-body hover:text-amber-500 hover:border-amber-500/50 transition-colors"
                  aria-label={social.label}
                >
                  {SOCIAL_ICONS[social.icon] ?? SOCIAL_ICONS.website}
                </a>
              ))}
            </div>
          </div>

          <nav aria-label={t("footer.quickLinks")}>
            <h2 className="text-lg font-semibold mb-4 text-ink">{t("footer.quickLinks")}</h2>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-2">
              {links.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className="text-ink-muted hover:text-amber-500 transition-colors">
                    {t(link.label)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div>
            <h2 className="text-lg font-semibold mb-4 text-ink">{t("footer.contact")}</h2>
            <ul className="space-y-3 text-ink-muted">
              <li className="flex items-center gap-3">
                <PhoneCall className="w-5 h-5 text-amber-500 shrink-0" />
                <a href={`tel:${site.phone.replace(/\s+/g, "")}`} className="hover:text-amber-500 transition-colors">
                  {site.phone}
                </a>
              </li>
              <li className="flex items-center gap-3">
                <Mail className="w-5 h-5 text-amber-500 shrink-0" />
                <a href={`mailto:${site.email}`} className="hover:text-amber-500 transition-colors">
                  {site.email}
                </a>
              </li>
              <li className="flex items-center gap-3">
                <MapPin className="w-5 h-5 text-amber-500 shrink-0" />
                <span>{site.location}</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-line pt-8 flex flex-col md:flex-row justify-between items-center gap-4 text-sm text-ink-muted">
          <p>{t("footer.rights", { year: new Date().getFullYear(), name: `${site.lastName} ${site.firstName}` })}</p>
          <p>{site.footerTagline}</p>
        </div>
      </div>
    </footer>
  );
}

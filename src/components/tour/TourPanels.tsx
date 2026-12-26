// Contenu HTML accroché aux murs de la visite (rendu dans l'espace 3D par CSS3DRenderer).
// Tout vient du CMS, traduit comme le reste du site.
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  Award,
  ChevronDown,
  Clock,
  Cloud,
  Code,
  Cpu,
  Database,
  GraduationCap,
  Lightbulb,
  Quote,
  Rocket,
  Server,
  Smartphone,
  Star,
  Users,
  Workflow,
  Wrench,
} from "lucide-react";
import { useContent } from "../../contexts/content";
import { intlLocale, type LanguageCode } from "../../i18n";
import type { ProjectItem } from "../../types/content";
import { cx } from "../ui/styles";
import type { RoomKey } from "./world";

const SERVICE_ICONS: Record<string, ReactNode> = {
  web: <Cpu size={22} />,
  cpu: <Cpu size={22} />,
  mobile: <Smartphone size={22} />,
  server: <Server size={22} />,
  api: <Server size={22} />,
  consulting: <Lightbulb size={22} />,
  lightbulb: <Lightbulb size={22} />,
  code: <Code size={22} />,
  database: <Database size={22} />,
  cloud: <Cloud size={22} />,
  rocket: <Rocket size={22} />,
  tools: <Wrench size={22} />,
};

const STAT_ICONS: Record<string, ReactNode> = {
  workflow: <Workflow size={18} />,
  users: <Users size={18} />,
  award: <Award size={18} />,
  code: <Code size={18} />,
  clock: <Clock size={18} />,
  star: <Star size={18} />,
};

// max-height hérité du conteneur posé dans l'espace (le moteur 3D réécrit son display)
const panel = "flex flex-col min-h-0 max-h-[inherit] rounded-[28px] bg-card text-ink border border-line shadow-[0_30px_80px_-30px_rgba(0,0,0,0.55)]";
const scroll = "min-h-0 overflow-y-auto overscroll-contain";
const eyebrowCls = "font-mono text-[12px] tracking-[0.18em] uppercase text-amber-500";

function Header({ eyebrow, title, description, compact }: { eyebrow?: string; title: string; description?: string; compact: boolean }) {
  return (
    <div className="mb-6">
      {eyebrow && <p className={eyebrowCls}>{eyebrow}</p>}
      <h2 className={cx("font-extrabold tracking-tight text-ink mt-2 leading-[1.05]", compact ? "text-[28px]" : "text-[44px]")}>{title}</h2>
      {description && <p className={cx("mt-3 text-ink-muted leading-relaxed", compact ? "text-[15px]" : "text-[17px] max-w-[720px]")}>{description}</p>}
    </div>
  );
}

interface PanelProps {
  compact: boolean;
  onOpenContact: () => void;
}

function HeroPanel({ compact }: PanelProps) {
  const { t } = useTranslation();
  const { hero } = useContent();
  return (
    <div className="flex flex-col min-h-0 max-h-[inherit] overflow-hidden rounded-[28px] bg-black/55 border border-amber-500/40 backdrop-blur-[2px] text-white shadow-[0_30px_80px_-30px_rgba(0,0,0,0.7)]">
      <div className={scroll}>
        <div className={compact ? "p-5" : "p-7"}>
          <p className="font-mono text-[12px] tracking-[0.18em] uppercase text-amber-400">{hero.greeting}</p>
          <h1 className={cx("font-black uppercase leading-[0.9] tracking-tight mt-3", compact ? "text-[34px]" : "text-[48px]")}>
            {hero.firstName}
            <br />
            <span className="text-amber-500">{hero.lastName}</span>
          </h1>
          <p className={cx("font-semibold text-white/90 mt-4", compact ? "text-lg" : "text-2xl")}>{hero.role}</p>
          {hero.description && !compact && <p className="text-white/70 leading-relaxed mt-3 line-clamp-2 text-[15px]">{hero.description}</p>}
          <div className="flex flex-wrap gap-3 mt-6">
            <a href={hero.ctaHref || "#projets"} className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold transition-colors">
              {hero.ctaLabel} <ArrowRight size={18} />
            </a>
            {!compact && (
              <a href="#contact" className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-white/40 text-white font-semibold hover:border-white hover:bg-white/10 transition-colors">
                {t("hero.contactMe")}
              </a>
            )}
          </div>
          {compact && (
            <p className="mt-6 font-mono text-[12px] tracking-[0.16em] uppercase text-white/60 flex items-center gap-2">
              <ChevronDown size={16} className="animate-bounce motion-reduce:animate-none" /> {t("tour.enter")}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function AboutPanel({ compact }: PanelProps) {
  const { i18n } = useTranslation();
  const { about, stats, visibility } = useContent();
  const fmt = new Intl.NumberFormat(intlLocale(i18n.resolvedLanguage as LanguageCode));
  const showStats = visibility.stats !== false && stats.items.length > 0;
  return (
    <div className={panel}>
      <div className={cx(scroll, compact ? "p-6" : "p-12")}>
        <div className={cx("flex gap-8", compact && "flex-col gap-5")}>
          {about.image && (
            <img src={about.image} alt={about.imageAlt} className={cx("rounded-2xl object-cover object-top shrink-0", compact ? "w-full h-48" : "w-[260px] h-[320px]")} />
          )}
          <div className="min-w-0">
            <Header eyebrow={about.eyebrow} title={about.title} compact={compact} />
            <div className={cx("space-y-3 text-ink-body leading-relaxed", compact ? "text-[15px]" : "text-[17px]")}>
              {about.paragraphs.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          </div>
        </div>
        {showStats && (
          <div className={cx("grid gap-3 mt-8", compact ? "grid-cols-2" : "grid-cols-4")}>
            {stats.items.map((s, i) => (
              <div key={i} className="rounded-2xl bg-surface-muted border border-line p-4">
                <div className="text-amber-500 mb-2">{STAT_ICONS[s.icon] ?? <Star size={18} />}</div>
                <div className={cx("font-extrabold text-ink", compact ? "text-2xl" : "text-3xl")}>
                  {fmt.format(s.value)}
                  {s.suffix}
                </div>
                <div className="text-[13px] text-ink-muted mt-1">{s.label}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ServicesPanel({ compact }: PanelProps) {
  const { services, process, visibility } = useContent();
  const items = services.items;
  const showProcess = visibility.process !== false && process.steps.length > 0;
  return (
    <div className={panel}>
      <div className={cx(scroll, compact ? "p-6" : "p-12")}>
        <Header eyebrow={services.eyebrow} title={services.title} description={services.description} compact={compact} />
        <div className={cx("grid gap-4", compact ? "grid-cols-1" : "grid-cols-2")}>
          {items.map((s) => (
            <div key={s.id} className="rounded-2xl bg-surface-muted border border-line p-5 flex gap-4">
              <div className="w-11 h-11 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                {SERVICE_ICONS[s.icon?.toLowerCase()] ?? SERVICE_ICONS.code}
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-ink text-[17px]">{s.title}</h3>
                <p className="text-[14px] text-ink-muted leading-relaxed mt-1">{s.description}</p>
              </div>
            </div>
          ))}
        </div>
        {showProcess && (
          <div className="mt-8">
            <p className={eyebrowCls}>{process.eyebrow || process.title}</p>
            <ol className={cx("grid gap-3 mt-3", compact ? "grid-cols-1" : "grid-cols-[repeat(auto-fit,minmax(150px,1fr))]")}>
              {process.steps.map((step, i) => (
                <li key={i} className="rounded-2xl border border-line p-4">
                  <span className="font-mono text-amber-500 text-sm">{step.number || String(i + 1).padStart(2, "0")}</span>
                  <h4 className="font-semibold text-ink mt-1">{step.title}</h4>
                  <p className="text-[13px] text-ink-muted mt-1 leading-relaxed">{step.description}</p>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}

function SkillsPanel({ compact }: PanelProps) {
  const { skills } = useContent();
  return (
    <div className={panel}>
      <div className={cx(scroll, compact ? "p-6" : "p-12")}>
        <Header eyebrow={skills.eyebrow} title={skills.title} description={skills.description} compact={compact} />
        <div className={cx("grid gap-4", compact ? "grid-cols-1" : "grid-cols-2")}>
          {skills.categories.map((cat) => (
            <div key={cat.id} className="rounded-2xl bg-surface-muted border border-line p-5">
              <h3 className="font-bold text-ink mb-3">{cat.name}</h3>
              <ul className="space-y-2.5">
                {cat.skills.map((s) => (
                  <li key={s.name}>
                    <div className="flex justify-between text-[14px] text-ink-body">
                      <span>{s.name}</span>
                      <span className="font-mono text-ink-muted">{s.level}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-line mt-1 overflow-hidden" role="progressbar" aria-valuenow={s.level} aria-valuemin={0} aria-valuemax={100} aria-label={s.name}>
                      <div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.min(100, Math.max(0, s.level))}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ProjectsPanel({ compact }: PanelProps) {
  const { t } = useTranslation();
  const { projects } = useContent();
  return (
    <div className={panel}>
      <div className={cx(scroll, compact ? "p-6" : "p-12")}>
        <Header eyebrow={projects.eyebrow} title={projects.title} description={projects.description} compact={compact} />
        <p className={cx("font-mono uppercase text-ink-muted flex items-center gap-2", compact ? "text-[11px] tracking-[0.06em]" : "text-[12px] tracking-[0.16em]")}>
          <span className="whitespace-nowrap">{projects.items.length} ×</span> <ArrowRight size={14} className="shrink-0" /> {t(compact ? "tour.hintTouch" : "tour.hintDesktop")}
        </p>
      </div>
    </div>
  );
}

function ParcoursPanel({ compact }: PanelProps) {
  const { parcours } = useContent();
  return (
    <div className={panel}>
      <div className={cx(scroll, compact ? "p-6" : "p-12")}>
        <Header eyebrow={parcours.eyebrow} title={parcours.title} description={parcours.description} compact={compact} />
        <ol className="relative border-l-2 border-amber-500/40 ml-2 space-y-6">
          {parcours.items.map((item) => (
            <li key={item.id} className="pl-6 relative">
              <span className="absolute -left-[9px] top-1.5 w-4 h-4 rounded-full bg-amber-500 ring-4 ring-card" aria-hidden="true" />
              <p className="font-mono text-[12px] tracking-[0.12em] uppercase text-amber-500">{item.period}</p>
              <h3 className="font-bold text-ink text-[18px] mt-1">
                {item.title} <span className="text-ink-muted font-medium">— {item.company}</span>
              </h3>
              <p className="text-[14px] text-ink-muted leading-relaxed mt-1">{item.description}</p>
              {item.technologies.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {item.technologies.map((tech) => (
                    <span key={tech} className="px-2.5 py-0.5 rounded-full text-[12px] bg-surface-muted border border-line text-ink-body">
                      {tech}
                    </span>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function FormationPanel({ compact }: PanelProps) {
  const { formation } = useContent();
  return (
    <div className={panel}>
      <div className={cx(scroll, compact ? "p-6" : "p-12")}>
        <Header eyebrow={formation.eyebrow} title={formation.title} description={formation.description} compact={compact} />
        <div className={cx("grid gap-4", compact ? "grid-cols-1" : "grid-cols-2")}>
          {formation.items.map((item) => (
            <div key={item.id} className="rounded-2xl bg-surface-muted border border-line p-5">
              <div className="flex items-center gap-2 text-amber-500">
                <GraduationCap size={18} />
                <span className="font-mono text-[12px] tracking-[0.12em] uppercase">{item.period}</span>
              </div>
              <h3 className="font-bold text-ink text-[17px] mt-2">{item.degree}</h3>
              <p className="text-[14px] text-ink-body">{item.institution}</p>
              {item.description && <p className="text-[13px] text-ink-muted leading-relaxed mt-2">{item.description}</p>}
              {item.achievements.length > 0 && (
                <ul className="mt-2 space-y-1 text-[13px] text-ink-muted list-disc pl-4">
                  {item.achievements.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function TestimonialsPanel({ compact }: PanelProps) {
  const { testimonials } = useContent();
  return (
    <div className={panel}>
      <div className={cx(scroll, compact ? "p-6" : "p-12")}>
        <Header eyebrow={testimonials.eyebrow} title={testimonials.title} description={testimonials.description} compact={compact} />
        <div className={cx("grid gap-4", compact ? "grid-cols-1" : "grid-cols-2")}>
          {testimonials.items.map((item) => (
            <figure key={item.id} className="rounded-2xl bg-surface-muted border border-line p-5">
              <Quote size={22} className="text-amber-500" aria-hidden="true" />
              <blockquote className="text-[15px] text-ink-body leading-relaxed mt-2">{item.text}</blockquote>
              <figcaption className="flex items-center gap-3 mt-4">
                {item.image && <img src={item.image} alt="" className="w-10 h-10 rounded-full object-cover" />}
                <div>
                  <div className="font-semibold text-ink text-[14px]">{item.name}</div>
                  <div className="text-[12px] text-ink-muted">{[item.role, item.company].filter(Boolean).join(" · ")}</div>
                </div>
                <div className="ml-auto flex text-amber-500" aria-label={`${item.rating}/5`}>
                  {Array.from({ length: Math.max(0, Math.min(5, item.rating)) }).map((_, i) => (
                    <Star key={i} size={14} fill="currentColor" />
                  ))}
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </div>
  );
}

function ContactPanel({ compact, onOpenContact }: PanelProps) {
  const { t } = useTranslation();
  const { contact, cta, visibility } = useContent();
  const showCta = visibility.cta !== false && cta.title;
  const title = showCta ? cta.title : contact.title;
  const highlight = showCta && cta.highlightWord && title.includes(cta.highlightWord) ? cta.highlightWord : "";
  const [before, ...rest] = highlight ? title.split(highlight) : [title];
  const description = (showCta && cta.description) || contact.description;
  const quick = [contact.email, contact.phone].filter((v) => v?.trim());
  return (
    // Affiche du bureau final : un seul geste, « Commencer », qui ouvre le formulaire
    <div className="relative flex flex-col min-h-0 max-h-[inherit] overflow-hidden rounded-[32px] text-white bg-[#0d0b0a]/80 backdrop-blur-[3px] border border-amber-500/40 shadow-[0_40px_120px_-40px_rgba(245,158,11,0.55)]">
      <div aria-hidden className="pointer-events-none absolute -top-1/3 -right-1/4 w-[70%] aspect-square rounded-full bg-amber-500/25 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-1/3 -left-1/4 w-[60%] aspect-square rounded-full bg-amber-600/15 blur-3xl" />
      <div className={cx(scroll, "relative text-center", compact ? "p-7" : "px-14 py-12")}>
        <p className="font-mono text-[12px] tracking-[0.24em] uppercase text-amber-400">{t("tour.officeKicker")}</p>
        <h2 className={cx("font-black tracking-tight leading-[0.95] mt-4 text-balance", compact ? "text-[34px]" : "text-[56px]")}>
          {before}
          {highlight && (
            <>
              <span className="bg-gradient-to-r from-amber-300 via-amber-500 to-orange-500 bg-clip-text text-transparent italic pr-1">{highlight}</span>
              {rest.join(highlight)}
            </>
          )}
        </h2>
        {description && <p className={cx("mx-auto mt-4 max-w-[34ch] text-white/70 leading-relaxed", compact ? "text-[15px]" : "text-[18px]")}>{description}</p>}
        <div className="mt-9 flex justify-center">
          <button
            type="button"
            onClick={onOpenContact}
            className={cx(
              "group relative inline-flex items-center gap-3 rounded-full bg-amber-500 text-[#1a1208] font-extrabold uppercase tracking-[0.14em] cursor-pointer",
              "shadow-[0_0_0_10px_rgba(245,158,11,0.15),0_0_60px_rgba(245,158,11,0.55)] hover:bg-amber-400 hover:scale-[1.04] transition-transform",
              compact ? "px-8 py-4 text-[15px]" : "px-12 py-5 text-[18px]"
            )}
          >
            <span aria-hidden className="absolute inset-0 rounded-full border-2 border-amber-400 animate-ping opacity-40 motion-reduce:animate-none" />
            {t("tour.start")}
            <ArrowRight size={compact ? 18 : 22} className="transition-transform group-hover:translate-x-1" />
          </button>
        </div>
        {(quick.length > 0 || contact.socials.length > 0) && (
          <div className="mt-9 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[14px] text-white/60">
            {quick.map((q) => (
              <span key={q} className="break-all">{q}</span>
            ))}
            {contact.socials.map((s) => (
              <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer" className="font-medium text-white/80 hover:text-amber-400 underline-offset-4 hover:underline">
                {s.label}
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const PANELS: Record<RoomKey, (props: PanelProps) => ReactNode> = {
  hero: HeroPanel,
  about: AboutPanel,
  services: ServicesPanel,
  skills: SkillsPanel,
  projects: ProjectsPanel,
  parcours: ParcoursPanel,
  formation: FormationPanel,
  testimonials: TestimonialsPanel,
  contact: ContactPanel,
};

export function RoomPanel({ room, ...props }: PanelProps & { room: RoomKey }) {
  const Panel = PANELS[room];
  return <Panel {...props} />;
}

export function ProjectCaption({ project, index, total, compact, onOpen }: { project: ProjectItem; index: number; total: number; compact: boolean; onOpen: () => void }) {
  const { t } = useTranslation();
  return (
    <div className={cx("text-ink", compact ? "px-1" : "")}>
      <p className={cx("font-mono tracking-[0.16em] uppercase text-amber-500", compact ? "text-[20px]" : "text-[13px]")}>
        {t("tour.project", { current: index + 1, total })} · {t(`projects.type.${project.type}`)}
      </p>
      <h3 className={cx("font-extrabold leading-tight mt-1 line-clamp-2", compact ? "text-[36px]" : "text-[26px]")}>{project.title}</h3>
      <div className="flex items-center gap-3 mt-2">
        <span className={cx("text-ink-muted truncate", compact ? "text-[24px]" : "text-[15px]")}>{project.category}</span>
        <button
          type="button"
          onClick={onOpen}
          className={cx(
            "ml-auto shrink-0 inline-flex items-center gap-2 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-semibold transition-colors cursor-pointer",
            compact ? "px-6 py-3 text-[22px]" : "px-4 py-2 text-[14px]"
          )}
        >
          {t("tour.viewProject")} <ArrowRight size={compact ? 24 : 16} />
        </button>
      </div>
    </div>
  );
}

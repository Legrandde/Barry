import { Cpu, Smartphone, Server, Lightbulb, Code, Database, Cloud, Rocket, Wrench } from "lucide-react";
import type { ReactNode } from "react";
import { card, cx, iconBox } from "./ui/styles";

interface CarteProps {
  title: string;
  description: string;
  icon?: string;
}

// Icône choisie dans le CMS (champ « icon » du service) ; l'ancien choix par titre reste en repli
const ICONS: Record<string, ReactNode> = {
  web: <Cpu size={28} />,
  cpu: <Cpu size={28} />,
  mobile: <Smartphone size={28} />,
  server: <Server size={28} />,
  api: <Server size={28} />,
  consulting: <Lightbulb size={28} />,
  lightbulb: <Lightbulb size={28} />,
  code: <Code size={28} />,
  database: <Database size={28} />,
  cloud: <Cloud size={28} />,
  rocket: <Rocket size={28} />,
  tools: <Wrench size={28} />,
};

const LEGACY_TITLE_ICONS: Record<string, string> = {
  "Développement Web": "web",
  "Développement Mobile": "mobile",
  "Architecture & API": "server",
  "Consulting Tech": "consulting",
};

export default function Carte({ title, description, icon }: CarteProps) {
  const key = (icon && ICONS[icon.toLowerCase()] ? icon.toLowerCase() : LEGACY_TITLE_ICONS[title]) ?? "web";

  return (
    <div className={cx(card, "flex flex-col p-6 hover:-translate-y-1")}>
      <div className={cx(iconBox, "p-3 w-fit mb-4")}>{ICONS[key] ?? ICONS.web}</div>
      <h3 className="text-xl font-bold mb-2 text-ink">{title}</h3>
      <p className="text-sm leading-relaxed text-ink-muted">{description}</p>
    </div>
  );
}

import { Phone } from "lucide-react";
import { useContent } from "../contexts/content";
import { Section, SectionHeader } from "./ui/Section";
import { button } from "./ui/styles";

export default function About() {
  const { about } = useContent();

  return (
    <Section id="about">
      <div className="flex flex-col md:flex-row gap-12 items-center">
        <img
          src={about.image}
          alt={about.imageAlt || about.title}
          className="w-72 h-72 md:w-80 md:h-80 shrink-0 rounded-3xl object-cover shadow-xl shadow-amber-500/10 ring-1 ring-line"
        />
        <div className="flex flex-col gap-5 flex-1">
          <SectionHeader eyebrow={about.eyebrow} title={about.title} align="left" spacing="tight" />
          {about.paragraphs.map((paragraph, index) => (
            <p key={index} className="text-lg leading-relaxed text-ink-muted">
              {paragraph}
            </p>
          ))}
          <a href={about.ctaHref || "#contact"} className={`${button()} w-fit`}>
            <Phone className="w-4 h-4" /> {about.ctaLabel}
          </a>
        </div>
      </div>
    </Section>
  );
}

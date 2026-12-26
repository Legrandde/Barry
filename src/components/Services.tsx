import Carte from "./Carte";
import { useContent } from "../contexts/content";
import { Section, SectionHeader } from "./ui/Section";

export default function Services() {
  const { services } = useContent();

  return (
    <Section id="services" tone="muted">
      <SectionHeader eyebrow={services.eyebrow} title={services.title} description={services.description} />
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {services.items.map((service) => (
          <Carte key={service.id} title={service.title} description={service.description} icon={service.icon} />
        ))}
      </div>
    </Section>
  );
}

import ProjectCard from "./ProjetCard";
import { useContent } from "../contexts/content";
import type { ProjectItem } from "../types/content";
import { Section, SectionHeader } from "./ui/Section";

interface ProjectsSectionProps {
  projects: ProjectItem[];
  onProjectClick: (project: ProjectItem) => void;
}

export default function ProjectsSection({ projects, onProjectClick }: ProjectsSectionProps) {
  const { projects: section } = useContent();

  return (
    <Section id="projets" width="wide">
      <SectionHeader eyebrow={section.eyebrow} title={section.title} description={section.description} />
      <div className="flex flex-col md:flex-row w-full gap-6 justify-center flex-wrap">
        {projects.map((project) => (
          <ProjectCard key={project.id} project={project} onClick={() => onProjectClick(project)} />
        ))}
      </div>
    </Section>
  );
}

import { motion } from "framer-motion";
import { PhoneCall, ArrowRight, Mail } from "lucide-react";
import { useContent } from "../contexts/content";
import { track } from "../services/analytics";
import { Section } from "./ui/Section";
import { button, cx } from "./ui/styles";

export default function CTA() {
  const { cta } = useContent();

  const renderTitle = () => {
    if (!cta.highlightWord || !cta.title.includes(cta.highlightWord)) return cta.title;
    const [before, ...rest] = cta.title.split(cta.highlightWord);
    return (
      <>
        {before}
        <span className="text-amber-500">{cta.highlightWord}</span>
        {rest.join(cta.highlightWord)}
      </>
    );
  };

  return (
    <Section id="cta" width="narrow" className="relative overflow-hidden">
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
        className="relative text-center p-8 md:p-12 rounded-3xl bg-surface-muted border border-line overflow-hidden"
      >
        {/* Halo d'accent discret */}
        <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-96 h-96 rounded-full bg-amber-500/10 blur-3xl" aria-hidden="true" />

        <h2 className="relative text-3xl md:text-5xl font-bold mb-4 text-ink tracking-tight">{renderTitle()}</h2>
        <p className="relative text-lg md:text-xl mb-8 text-ink-muted">{cta.description}</p>

        <div className="relative flex flex-col sm:flex-row gap-4 justify-center items-center">
          <motion.a href={cta.primaryCtaHref || "#contact"} whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }} className={button("primary", "lg")}>
            <Mail className="w-5 h-5" />
            {cta.primaryCtaLabel}
            <ArrowRight className="w-5 h-5" />
          </motion.a>

          {cta.secondaryCtaLabel && (
            <motion.a
              href={cta.secondaryCtaHref || "#contact"}
              onClick={() => track("phone_click")}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              className={cx(button("outline", "lg"), "bg-surface")}
            >
              <PhoneCall className="w-5 h-5" />
              {cta.secondaryCtaLabel}
            </motion.a>
          )}
        </div>

        {cta.footnote && (
          <div className="relative mt-8 pt-8 border-t border-line">
            <p className="text-sm text-ink-muted">{cta.footnote}</p>
          </div>
        )}
      </motion.div>
    </Section>
  );
}

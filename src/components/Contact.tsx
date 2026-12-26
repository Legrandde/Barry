import { Mail, LayoutGrid, User, Phone, MapPin } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import emailjs from "@emailjs/browser";
import Input from "./Input";
import { useContent } from "../contexts/content";
import { useToast } from "../contexts/toast";
import { sendContactMessage } from "../services/api";
import { track } from "../services/analytics";
import { Section, SectionHeader } from "./ui/Section";
import { button, cx, field, iconBox } from "./ui/styles";

const EMAILJS_SERVICE_ID = import.meta.env.VITE_EMAILJS_SERVICE_ID ?? "";
const EMAILJS_TEMPLATE_ID = import.meta.env.VITE_EMAILJS_TEMPLATE_ID ?? "";
const EMAILJS_PUBLIC_KEY = import.meta.env.VITE_EMAILJS_PUBLIC_KEY ?? "";
const EMAILJS_ENABLED = Boolean(EMAILJS_SERVICE_ID && EMAILJS_TEMPLATE_ID && EMAILJS_PUBLIC_KEY);

type Status = "idle" | "loading" | "success" | "error" | "empty";

interface ContactFormData {
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  website: string; // piège anti-spam (champ caché)
}

const EMPTY_FORM: ContactFormData = { name: "", email: "", phone: "", subject: "", message: "", website: "" };

/** Envoie l'e-mail via EmailJS ; renvoie false s'il n'est pas configuré ou a échoué. */
async function sendWithEmailJS(data: ContactFormData): Promise<boolean> {
  // Robot détecté (champ piège rempli) : pas d'e-mail, l'API se charge de l'ignorer
  if (!EMAILJS_ENABLED || data.website) return false;
  try {
    await emailjs.send(
      EMAILJS_SERVICE_ID,
      EMAILJS_TEMPLATE_ID,
      { name: data.name, email: data.email, phone: data.phone, object: data.subject, subject: data.subject, message: data.message },
      EMAILJS_PUBLIC_KEY
    );
    return true;
  } catch (emailErr) {
    console.warn("EmailJS indisponible, envoi via l'API :", emailErr);
    return false;
  }
}

export default function Contact() {
  const { t } = useTranslation();
  const { contact } = useContent();
  const toast = useToast();
  const [formData, setFormData] = useState<ContactFormData>(EMPTY_FORM);
  const [status, setStatus] = useState<Status>("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const handleChange = (name: keyof ContactFormData, value: string) => setFormData((prev) => ({ ...prev, [name]: value }));

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!formData.name.trim() || !formData.email.trim() || !formData.subject.trim() || !formData.message.trim()) {
      setStatus("empty");
      toast.error(t("contact.required"));
      return;
    }

    setStatus("loading");
    setErrorMsg("");

    const payload = {
      name: formData.name,
      email: formData.email,
      phone: formData.phone || undefined,
      subject: formData.subject,
      message: formData.message,
      website: formData.website,
    };

    try {
      if (await sendWithEmailJS(formData)) {
        // E-mail parti : copie dans le back-office en arrière-plan, sans bloquer le visiteur
        // (l'API peut être indisponible ou en train de démarrer).
        sendContactMessage(payload, { keepalive: true }).catch((apiErr) =>
          console.warn("Copie du message dans le back-office impossible :", apiErr)
        );
      } else {
        // EmailJS absent ou en échec : l'API devient le canal principal
        await sendContactMessage(payload);
      }

      track("contact_form_sent");
      setStatus("success");
      toast.success(t("contact.success"));
      setFormData(EMPTY_FORM);
    } catch (error) {
      const msg = error instanceof Error ? error.message : t("contact.genericError");
      setErrorMsg(msg);
      setStatus("error");
      toast.error(msg);
    }
  };

  const contactLinks = [
    { icon: <Phone size={20} />, label: contact.phone, href: `tel:${contact.phone.replace(/\s+/g, "")}`, event: "phone_click" as const },
    { icon: <Mail size={20} />, label: contact.email, href: `mailto:${contact.email}`, event: "email_click" as const },
    { icon: <MapPin size={20} />, label: contact.location },
  ].filter((link) => link.label?.trim());

  return (
    <Section id="contact" tone="muted">
      <SectionHeader eyebrow={contact.eyebrow} title={contact.title} description={contact.description} />

      <div className="grid md:grid-cols-[1fr_1.4fr] gap-8 p-6 md:p-8 rounded-3xl bg-surface border border-line">
        <ul className="flex flex-col gap-5 md:py-4">
          {contactLinks.map(({ icon, label, href, event }, index) => {
            const content = (
              <>
                <span className={cx(iconBox, "p-3")}>{icon}</span>
                <span className="break-all">{label}</span>
              </>
            );
            return (
              <li key={`${index}-${label}`}>
                {href ? (
                  <a href={href} onClick={() => event && track(event)} className="flex items-center gap-4 text-ink-body hover:text-amber-500 transition-colors">
                    {content}
                  </a>
                ) : (
                  <div className="flex items-center gap-4 text-ink-body">{content}</div>
                )}
              </li>
            );
          })}
        </ul>

        <form onSubmit={handleSubmit} className="flex gap-4 flex-col" noValidate>
          {/* Champ piège anti-spam : invisible pour un humain */}
          <input
            type="text"
            name="website"
            value={formData.website}
            onChange={(e) => handleChange("website", e.target.value)}
            tabIndex={-1}
            autoComplete="off"
            className="hidden"
            aria-hidden="true"
          />

          <div className="grid sm:grid-cols-2 gap-4">
            <Input icons={<User size={16} />} type="text" name="name" value={formData.name} placeholder={t("contact.name")} onChangeValue={(v) => handleChange("name", v)} />
            <Input icons={<Mail size={16} />} type="email" name="email" value={formData.email} placeholder={t("contact.email")} onChangeValue={(v) => handleChange("email", v)} />
            <Input icons={<Phone size={16} />} type="tel" name="phone" value={formData.phone} placeholder={t("contact.phone")} onChangeValue={(v) => handleChange("phone", v)} />
            <Input icons={<LayoutGrid size={16} />} type="text" name="subject" value={formData.subject} placeholder={t("contact.subject")} onChangeValue={(v) => handleChange("subject", v)} />
          </div>
          <textarea
            name="message"
            value={formData.message}
            onChange={(e) => handleChange("message", e.target.value)}
            className={cx(field, "h-40 px-3 py-2.5 resize-none")}
            placeholder={t("contact.message")}
            aria-label={t("contact.message")}
          />

          <div aria-live="polite" className="text-sm empty:hidden">
            {status === "empty" && <p className="text-red-500">{t("contact.required")}</p>}
            {status === "success" && <p className="text-green-600 dark:text-green-400">{t("contact.success")}</p>}
            {status === "error" && <p className="text-red-500">{errorMsg || t("contact.genericError")}</p>}
          </div>

          <button type="submit" disabled={status === "loading"} className={button("primary", "md")}>
            {status === "loading" ? t("contact.sending") : contact.ctaLabel}
          </button>
        </form>
      </div>
    </Section>
  );
}

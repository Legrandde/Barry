import i18n, { DEFAULT_LANGUAGE, type LanguageCode } from "../i18n";
import type { SiteContent } from "../types/content";

export const API_URL = (import.meta.env.VITE_API_URL ?? "http://localhost:8000").replace(/\/$/, "");

/** Contenu publié du portfolio, traduit côté API (repli sur le français pour les champs non traduits). */
export async function fetchSiteContent(lang: LanguageCode, signal?: AbortSignal): Promise<SiteContent> {
  const query = lang === DEFAULT_LANGUAGE ? "" : `?lang=${lang}`;
  const response = await fetch(`${API_URL}/api/public/content${query}`, { signal });
  if (!response.ok) {
    throw new Error(`Erreur API (${response.status})`);
  }
  return response.json();
}

export interface ContactMessagePayload {
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  /** Piège à robots : champ caché, vide pour un humain */
  website: string;
}

/**
 * Envoie le message du formulaire de contact, lu ensuite dans l'espace admin.
 * `keepalive` : la requête aboutit même si le visiteur quitte la page (envoi en arrière-plan).
 */
export async function sendContactMessage(payload: ContactMessagePayload, { keepalive = false } = {}): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}/api/public/contact`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive,
    });
  } catch {
    throw new Error(i18n.t("contact.networkError"));
  }
  if (response.status === 422) {
    throw new Error(i18n.t("contact.validationError"));
  }
  if (!response.ok) {
    throw new Error(i18n.t("contact.sendFailed"));
  }
}

import { LANGUAGES, type LanguageCode } from "../i18n";

const CONTENT_CACHE_KEY = "barry-portfolio-content-v1";

/** Clé du cache local du contenu : une copie par langue. */
export const contentCacheKey = (lang: LanguageCode) => (lang === "fr" ? CONTENT_CACHE_KEY : `${CONTENT_CACHE_KEY}-${lang}`);

/** Vide le cache de toutes les langues (après une modification dans le back-office). */
export function clearContentCache(): void {
  try {
    for (const { code } of LANGUAGES) localStorage.removeItem(contentCacheKey(code));
  } catch {
    // stockage indisponible : rien à vider
  }
}

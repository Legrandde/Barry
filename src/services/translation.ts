// Traductions du contenu du CMS : le français est la base, chaque langue ne stocke que ce qui diffère.
// Mêmes règles que l'API (services/i18n.py) : objets fusionnés champ par champ, listes position par position,
// valeur vide = texte français conservé.

export const TRANSLATION_LANGUAGES = [
  { code: "en", label: "Anglais", short: "EN" },
  { code: "wo", label: "Wolof", short: "WO" },
  { code: "ff", label: "Pulaar", short: "FF" },
] as const;

export type TranslationLanguage = (typeof TRANSLATION_LANGUAGES)[number]["code"];
export type EditLanguage = "fr" | TranslationLanguage;
export type Translations = Partial<Record<TranslationLanguage, Record<string, unknown>>>;

const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isBlank = (v: unknown) => v == null || (typeof v === "string" && v.trim() === "");

/** Contenu affiché dans une langue : la traduction appliquée sur le français. */
export function mergeTranslation<T>(base: T, override: unknown): T {
  if (isBlank(override)) return base;
  if (isPlainObject(base) && isPlainObject(override)) {
    const out: Record<string, unknown> = { ...base };
    for (const key of Object.keys(base)) {
      if (key in override) out[key] = mergeTranslation(base[key], override[key]);
    }
    return out as T;
  }
  if (Array.isArray(base) && Array.isArray(override)) {
    return base.map((item, i) => (i < override.length ? mergeTranslation(item, override[i]) : item)) as T;
  }
  if (isPlainObject(base) || Array.isArray(base) || isPlainObject(override) || Array.isArray(override)) return base;
  return override as T;
}

/**
 * Ce qui diffère du français dans le formulaire édité, à enregistrer comme traduction.
 * Renvoie undefined si rien n'a changé. Dans une liste, une position inchangée vaut {} ou null
 * pour garder l'alignement avec la liste française.
 */
export function translationDiff(edited: unknown, base: unknown): unknown {
  if (isPlainObject(edited) && isPlainObject(base)) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(base)) {
      const d = translationDiff(edited[key], base[key]);
      if (d !== undefined) out[key] = d;
    }
    return Object.keys(out).length ? out : undefined;
  }
  if (Array.isArray(edited) && Array.isArray(base)) {
    const out = base.map((item, i) => translationDiff(edited[i], item));
    if (out.every((d) => d === undefined)) return undefined;
    return out.map((d, i) => (d === undefined ? (isPlainObject(base[i]) ? {} : null) : d));
  }
  if (isBlank(edited)) return undefined;
  return JSON.stringify(edited) === JSON.stringify(base) ? undefined : edited;
}

import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";
import en from "./locales/en.json";
import ff from "./locales/ff.json";
import fr from "./locales/fr.json";
import wo from "./locales/wo.json";

/** Langues du site. Le français est la langue de référence (contenu du CMS et repli). */
export const LANGUAGES = [
  { code: "fr", label: "Français", short: "FR", locale: "fr-FR" },
  { code: "en", label: "English", short: "EN", locale: "en-GB" },
  { code: "wo", label: "Wolof", short: "WO", locale: "wo-SN" },
  { code: "ff", label: "Pulaar", short: "FF", locale: "ff-SN" },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];
export const DEFAULT_LANGUAGE: LanguageCode = "fr";
const STORAGE_KEY = "barry-lang";

export function currentLanguage(): LanguageCode {
  const lang = i18n.resolvedLanguage;
  return LANGUAGES.some((l) => l.code === lang) ? (lang as LanguageCode) : DEFAULT_LANGUAGE;
}

/** Locale Intl (dates, nombres) de la langue active, avec repli si le navigateur ne la connaît pas. */
export function intlLocale(lang: LanguageCode = currentLanguage()): string {
  const locale = LANGUAGES.find((l) => l.code === lang)?.locale ?? "fr-FR";
  return Intl.NumberFormat.supportedLocalesOf([locale]).length ? locale : "fr-FR";
}

// Chaque langue doit fournir toutes les clés du français (erreur de compilation sinon)
const resources = {
  fr: { translation: fr },
  en: { translation: en satisfies typeof fr },
  wo: { translation: wo satisfies typeof fr },
  ff: { translation: ff satisfies typeof fr },
};

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    supportedLngs: LANGUAGES.map((l) => l.code),
    fallbackLng: DEFAULT_LANGUAGE,
    load: "languageOnly",
    nonExplicitSupportedLngs: true,
    interpolation: { escapeValue: false }, // React échappe déjà
    detection: {
      order: ["querystring", "localStorage", "navigator"],
      lookupQuerystring: "lang",
      lookupLocalStorage: STORAGE_KEY,
      caches: ["localStorage"],
    },
  });

const syncDocumentLanguage = (lang: string) => {
  document.documentElement.lang = lang;
};
syncDocumentLanguage(currentLanguage());
i18n.on("languageChanged", () => syncDocumentLanguage(currentLanguage()));

export default i18n;

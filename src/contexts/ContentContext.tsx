import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { currentLanguage, type LanguageCode } from "../i18n";
import { fetchSiteContent } from "../services/api";
import { contentCacheKey } from "../services/contentCache";
import { applyTheme } from "../services/theme";
import { applySeo } from "../services/seo";
import { defaultContent } from "../data/defaultContent";
import type { SiteContent } from "../types/content";
import { ContentContext } from "./content";

// Une copie en cache par langue : affichage immédiat, même si l'API est lente ou indisponible
const cacheKey = contentCacheKey;
const FALLBACK_DELAY_MS = 2500;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function withDefaults(data: SiteContent): SiteContent {
  const merged: Record<string, unknown> = { ...defaultContent };
  for (const [key, value] of Object.entries(data)) {
    const fallback = merged[key];
    merged[key] = isPlainObject(fallback) && isPlainObject(value) ? { ...fallback, ...value } : value;
  }
  return merged as unknown as SiteContent;
}

function readCache(lang: LanguageCode): SiteContent {
  try {
    // Sans traduction en cache, le contenu français sert de repli en attendant l'API
    const cached = localStorage.getItem(cacheKey(lang)) ?? localStorage.getItem(cacheKey("fr"));
    return cached ? withDefaults(JSON.parse(cached) as SiteContent) : defaultContent;
  } catch {
    return defaultContent;
  }
}

export function ContentProvider({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation();
  const lang = currentLanguage();
  const [content, setContent] = useState<SiteContent>(() => readCache(lang));
  const [loadedLang, setLoadedLang] = useState(lang);

  // Changement de langue : on affiche tout de suite la version en cache de cette langue
  if (loadedLang !== lang) {
    setLoadedLang(lang);
    setContent(readCache(lang));
  }

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setContent((current) => current ?? defaultContent);
    }, FALLBACK_DELAY_MS);

    fetchSiteContent(lang, controller.signal)
      .then((data) => {
        const merged = withDefaults(data);
        setContent(merged);
        try {
          localStorage.setItem(cacheKey(lang), JSON.stringify(data));
        } catch {
          // Stockage indisponible (navigation privée...)
        }
      })
      .catch(() => {
        // Garde le cache ou defaultContent si l'API est injoignable
      })
      .finally(() => window.clearTimeout(timer));

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [lang]);

  useLayoutEffect(() => {
    applyTheme(content.theme);
  }, [content.theme]);

  useEffect(() => {
    applySeo(content, i18n.language);
  }, [content, i18n.language]);

  return <ContentContext.Provider value={content}>{children}</ContentContext.Provider>;
}

import { Languages } from "lucide-react";
import { TRANSLATION_LANGUAGES, type EditLanguage, type Translations } from "../../services/translation";

interface LanguageTabsProps {
  value: EditLanguage;
  onChange: (lang: EditLanguage) => void;
  translations: Translations;
}

/** Onglets FR / EN / WO / FF des éditeurs de contenu ; un point indique une langue déjà traduite. */
export default function LanguageTabs({ value, onChange, translations }: LanguageTabsProps) {
  const tabs = [{ code: "fr" as const, label: "Français", short: "FR" }, ...TRANSLATION_LANGUAGES];

  return (
    <div className="space-y-2">
      <div role="tablist" aria-label="Langue du contenu" className="inline-flex p-1 rounded-xl bg-gray-100 dark:bg-gray-800 gap-1">
        {tabs.map((tab) => {
          const active = tab.code === value;
          const translated = tab.code !== "fr" && Object.keys(translations[tab.code] ?? {}).length > 0;
          return (
            <button
              key={tab.code}
              type="button"
              role="tab"
              aria-selected={active}
              title={tab.label}
              onClick={() => onChange(tab.code)}
              className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                active
                  ? "bg-white dark:bg-gray-900 text-amber-600 dark:text-amber-400 shadow-sm"
                  : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
              }`}
            >
              {tab.short}
              {translated && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-label="traduit" />}
            </button>
          );
        })}
      </div>
      {value !== "fr" && (
        <p className="flex items-start gap-2 text-xs text-gray-600 dark:text-gray-400 bg-amber-500/5 border border-amber-500/20 rounded-lg p-2.5">
          <Languages className="w-4 h-4 text-amber-500 shrink-0" />
          Traduction {tabs.find((t) => t.code === value)?.label.toLowerCase()} : seuls les textes modifiés sont enregistrés. Un champ
          vidé ou laissé identique reprend le texte français. L'ordre et le nombre d'éléments se gèrent dans l'onglet FR.
        </p>
      )}
    </div>
  );
}

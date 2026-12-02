import { LOCALES, LOCALE_NAMES, isLocale, useLocaleStore, useT } from '../../i18n/i18n.ts';
import { GlobeIcon } from './Icons.tsx';

export function LanguageSwitcher() {
  const t = useT();
  const locale = useLocaleStore((s) => s.locale);
  const setLocale = useLocaleStore((s) => s.setLocale);
  return (
    <label className="pad relative h-9 cursor-pointer gap-1.5 px-2.5 text-sm focus-within:outline-2 focus-within:outline-deck1">
      <GlobeIcon size={16} />
      <span aria-hidden="true" className="font-semibold uppercase">
        {locale}
      </span>
      <select
        value={locale}
        onChange={(e) => {
          if (isLocale(e.target.value)) setLocale(e.target.value);
        }}
        className="absolute inset-0 cursor-pointer appearance-none opacity-0"
        aria-label={t('nav.language')}
      >
        {LOCALES.map((code) => (
          <option key={code} value={code} className="bg-ink-800 normal-case">
            {code.toUpperCase()} · {LOCALE_NAMES[code]}
          </option>
        ))}
      </select>
    </label>
  );
}

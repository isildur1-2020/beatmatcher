import { describe, expect, it } from 'vitest';
import {
  LOCALES,
  catalogs,
  detectLocale,
  formatNumber,
  isLocale,
  translate,
  useLocaleStore,
} from './i18n.ts';
import { en } from './messages/en.ts';

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('message catalogues', () => {
  it('every locale defines exactly the English keys', () => {
    const keys = Object.keys(en).sort();
    for (const locale of LOCALES) {
      expect(Object.keys(catalogs[locale]).sort(), locale).toEqual(keys);
    }
  });

  it('every translation keeps the same placeholders and is not empty', () => {
    for (const locale of LOCALES) {
      for (const [key, text] of Object.entries(catalogs[locale])) {
        expect(text.trim().length, `${locale}:${key}`).toBeGreaterThan(0);
        expect(placeholders(text), `${locale}:${key}`).toEqual(
          placeholders(en[key as keyof typeof en]),
        );
      }
    }
  });

  it('Spanish and French are actually translated', () => {
    expect(catalogs.es['intro.training']).toBe('Entrenamiento');
    expect(catalogs.fr['intro.training']).toBe('Entraînement');
  });
});

describe('translate', () => {
  it('interpolates variables and leaves unknown ones untouched', () => {
    expect(translate('en', 'deck.name', { n: 2 })).toBe('Deck 2');
    expect(translate('es', 'deck.name', { n: 1 })).toBe('Plato 1');
    expect(translate('fr', 'deck.name', { n: 1 })).toBe('Platine 1');
    expect(translate('en', 'deck.name')).toBe('Deck {n}');
    expect(translate('en', 'deck.name', { other: 1 })).toBe('Deck {n}');
  });
});

describe('locale detection and store', () => {
  it('picks the first supported browser language', () => {
    expect(detectLocale(['de-DE', 'fr-CA', 'en'])).toBe('fr');
    expect(detectLocale(['es-CO'])).toBe('es');
    expect(detectLocale(['ja'])).toBe('en');
    expect(detectLocale([])).toBe('en');
    expect(isLocale('es')).toBe(true);
    expect(isLocale('pt')).toBe(false);
  });

  it('switching locale updates <html lang>', () => {
    useLocaleStore.getState().setLocale('fr');
    expect(document.documentElement.lang).toBe('fr');
    useLocaleStore.getState().setLocale('en');
  });

  it('formats numbers per locale', () => {
    expect(formatNumber('en', 1234.56, 1)).toBe('1,234.6');
    expect(formatNumber('es', 1234.56, 1)).toMatch(/1\.?234,6/);
  });
});

import { z } from 'zod';

const markets = {
  PH: ['Philippines', 'PHP'], US: ['United States', 'USD'], CA: ['Canada', 'CAD'],
  AU: ['Australia', 'AUD'], NZ: ['New Zealand', 'NZD'], GB: ['United Kingdom', 'GBP'],
  SG: ['Singapore', 'SGD'], MY: ['Malaysia', 'MYR'], TH: ['Thailand', 'THB'],
  AE: ['United Arab Emirates', 'AED'], SA: ['Saudi Arabia', 'SAR'], HK: ['Hong Kong', 'HKD'],
  TW: ['Taiwan', 'TWD'], IN: ['India', 'INR'], ID: ['Indonesia', 'IDR'],
  DE: ['Germany', 'EUR'], FR: ['France', 'EUR'], IE: ['Ireland', 'EUR'],
  ES: ['Spain', 'EUR'], IT: ['Italy', 'EUR'], NL: ['Netherlands', 'EUR'],
  CH: ['Switzerland', 'CHF'], ZA: ['South Africa', 'ZAR'], BR: ['Brazil', 'BRL'],
  MX: ['Mexico', 'MXN'],
} as const;

export const currencies = ['PHP', 'USD', 'CAD', 'AUD', 'NZD', 'GBP', 'SGD', 'MYR', 'THB',
  'AED', 'SAR', 'HKD', 'TWD', 'INR', 'IDR', 'EUR', 'CHF', 'ZAR', 'BRL', 'MXN'] as const;
const countrySchema = z.string().regex(/^[A-Z]{2}$/);
export const regionSchema = z.object({ country: countrySchema, currency: z.enum(currencies) });
export const languageSchema = z.enum(['auto', 'en', 'fil']);
export const preferencesSchema = regionSchema.extend({ language: languageSchema });
export type Region = z.infer<typeof regionSchema>;
export type Currency = Region['currency'];
export type Preferences = z.infer<typeof preferencesSchema>;
export type Language = Exclude<Preferences['language'], 'auto'>;

export const baseRegion: Region = { country: 'PH', currency: 'PHP' };
export const defaultPreferences: Preferences = { ...baseRegion, language: 'auto' };
export const countryCodes = Object.keys(markets);
export const defaultCurrency = (country: string): Currency | undefined => markets[country as keyof typeof markets]?.[1];

export function preferenceDefaults(languageTag: string, regionCode?: string | null, currencyCode?: string | null): Preferences {
  let country = regionCode?.toUpperCase();
  if (!country) {
    try { country = new Intl.Locale(languageTag).region; } catch { /* Locale unavailable. */ }
  }
  const nativeCurrency = regionSchema.shape.currency.safeParse(currencyCode);
  const validCountry = countrySchema.safeParse(country);
  return {
    country: validCountry.success ? validCountry.data : baseRegion.country,
    currency: nativeCurrency.success ? nativeCurrency.data : (country && defaultCurrency(country)) || baseRegion.currency,
    language: 'auto',
  };
}

export function displayLanguage(preference: Preferences['language'], deviceTag: string, available: readonly Language[]): Language {
  const tag = deviceTag.toLowerCase().split(/[-_]/)[0];
  const language = preference === 'auto' ? (tag === 'tl' ? 'fil' : tag) : preference;
  return available.find((code) => code === language) ?? 'en';
}

export function countryName(country: string, locale: string) {
  try { return new Intl.DisplayNames([locale], { type: 'region' }).of(country) ?? country; }
  catch { return markets[country as keyof typeof markets]?.[0] ?? country; }
}

export function moneyFormatter(currency: Currency = baseRegion.currency, locale = 'en-PH') {
  const formatter = new Intl.NumberFormat(locale, { style: 'currency', currency });
  return (cents: number) => formatter.format(cents / 100);
}

export function toMinorAmount(input: string) {
  const value = input.trim().replace(',', '.');
  if (!value) return 0;
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) return NaN;
  const amount = Math.round(Number(value) * 100);
  return Number.isSafeInteger(amount) ? amount : NaN;
}

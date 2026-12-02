import { type Language } from './types';
import en from './catalogs/en.json';
import fil from './catalogs/fil.json';

export const catalogs: Record<Language, Record<string, string>> = { en, fil };
export const languages = [
  { id: 'en', name: 'English' },
  { id: 'fil', name: 'Filipino' },
] as const;
export const availableLanguages = languages.map(({ id }) => id);
export type MessageValues = Record<string, string | number>;

export function translate(language: Language, message: string, values?: MessageValues) {
  const catalog = catalogs[language];
  const text = [catalog, catalogs.en].find((entries) => Object.hasOwn(entries, message))?.[message] ?? message;
  return values ? text.replace(/\{(\w+)\}/g, (token, key: string) => String(values[key] ?? token)) : text;
}

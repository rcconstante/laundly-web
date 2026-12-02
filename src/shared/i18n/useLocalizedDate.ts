import { useLocale } from './LocaleProvider';

export function useLocalizedDate() {
  const { locale } = useLocale();
  return (value: string) => new Date(value).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
}

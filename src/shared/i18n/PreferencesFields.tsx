"use client";

import { countryCodes, countryName, currencies, defaultCurrency, type Preferences } from "../../features/workspace/domain/regional";
import { Section } from "../../features/workspace/ui";
import { useLocale } from "./LocaleProvider";
import { languages } from "./messages";

export function PreferencesFields({ value, onChange }: { value: Preferences; onChange: (value: Preferences) => void }) {
  const { detected, t, locale } = useLocale();
  const countries = [...new Set([value.country, detected.country, ...countryCodes])].map((id) => ({ id, name: countryName(id, locale) }))
    .sort((first, second) => first.name.localeCompare(second.name, locale));
  return <Section title={t("Regional preferences")} description={t("Country and currency start from your device or browser settings.")}>
    <div className="work-form">
      <label><span>{t("Country")}</span><select value={value.country} onChange={(event) => {
        const country = event.target.value;
        onChange({ ...value, country, currency: defaultCurrency(country) ?? value.currency });
      }}>{countries.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
      <label><span>{t("Currency")}</span><select value={value.currency} onChange={(event) => {
        const currency = currencies.find((id) => id === event.target.value);
        if (currency) onChange({ ...value, currency });
      }}>{currencies.map((id) => <option key={id} value={id}>{id}</option>)}</select></label>
      <label><span>{t("Language")}</span><select value={value.language} onChange={(event) => {
        const language = languages.find(({ id }) => id === event.target.value)?.id ?? "auto";
        onChange({ ...value, language });
      }}><option value="auto">{t("Use device language")}</option>
        {languages.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
    </div>
    {(value.country !== detected.country || value.currency !== detected.currency) &&
      <button className="work-button secondary" type="button" onClick={() => onChange({ ...detected, language: value.language })}>{t("Use detected region")}</button>}
    <p>{t("Your currency is used when you create a new workspace. Existing workspaces keep their original currency.")}</p>
  </Section>;
}

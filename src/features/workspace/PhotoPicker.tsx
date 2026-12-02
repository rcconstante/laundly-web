"use client";

import { useState } from "react";
import { useLocale } from "../../shared/i18n/LocaleProvider";

export function PhotoPicker({ photo, onChange }: { photo?: string; onChange: (photo?: string) => void }) {
  const { t } = useLocale();
  const [error, setError] = useState("");
  return <div className="work-attachment">
    <label>{t("Attach photo")}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => {
      const file = event.target.files?.[0];
      setError("");
      if (!file) return;
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 200000) {
        setError("Choose a JPEG, PNG, or WebP image under 200 KB for this preview.");
        event.target.value = "";
        return;
      }
      const reader = new FileReader();
      reader.onload = () => { if (typeof reader.result === "string") onChange(reader.result); };
      reader.onerror = () => setError("The image could not be opened.");
      reader.readAsDataURL(file);
    }} /></label>
    {error && <p role="alert" className="work-error">{t(error)}</p>}
    {photo && <><AttachedPhoto photo={photo} /><button type="button" className="work-button secondary"
      onClick={() => onChange(undefined)}>{t("Remove photo")}</button></>}
  </div>;
}

export function AttachedPhoto({ photo }: { photo: string }) {
  const { t } = useLocale();
  // eslint-disable-next-line @next/next/no-img-element -- Local data-URI preview.
  return <img className="work-attachment-image" src={photo} alt={t("Laundry attachment")} />;
}

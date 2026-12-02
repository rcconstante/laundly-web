"use client";

import { useLocale } from "../../shared/i18n/LocaleProvider";
import { useState, type FormEvent, type ReactNode } from "react";
import qrcode from "qrcode-generator";

export function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return <section className="work-card"><header><h2>{title}</h2>{description && <p>{description}</p>}</header>{children}</section>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="work-empty">{children}</p>;
}

export function Rows({ rows }: { rows: { name: string; detail?: string; value?: string; actions?: ReactNode }[] }) {
  return <div className="work-rows">{rows.map(({ name, detail, value, actions }, index) =>
    <div className="work-row" key={name + index}>
      <div><strong>{name}</strong>{detail && <p>{detail}</p>}</div>
      {value && <span className="work-badge">{value}</span>}
      {actions}
    </div>)}</div>;
}

export type FieldSpec = {
  name: string; label: string; initial?: string; type?: "text" | "number" | "date" | "datetime-local" | "email" | "url" | "password";
  options?: { id: string; name: string }[]; required?: boolean; step?: string;
};

export const options = (values: readonly string[]) => values.map((id) => ({ id, name: id }));

export function Form({ fields, label, submit, reset = true, children }: {
  fields: FieldSpec[]; label: string; submit: (values: Record<string, string>) => string | undefined;
  reset?: boolean; children?: ReactNode;
}) {
  const { t } = useLocale();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  function handle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(Array.from(new FormData(form)).map(([name, value]) => [name, typeof value === "string" ? value : ""]));
    const problem = submit(values);
    setError(problem ?? "");
    setSaved(!problem);
    if (!problem && reset) form.reset();
  }
  return <form className="work-form" onSubmit={handle}>
    {fields.map((field) => <label key={field.name}><span>{field.label}</span>
      {field.options ? <select name={field.name} defaultValue={field.initial ?? ""} required={field.required ?? true}>
        <option value="" disabled>{t("Choose {field}", { field: field.label.toLowerCase() })}</option>
        {field.options.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select> : <input name={field.name} type={field.type ?? "text"} defaultValue={field.initial}
        required={field.required ?? true} step={field.type === "number" ? field.step ?? "0.01" : undefined} />}
    </label>)}
    {children}
    <button className="work-button" type="submit">{label}</button>
    {error && <p role="alert" className="work-error">{t(error)}</p>}
    {saved && <p role="status" className="work-success">{t("Saved")}</p>}
  </form>;
}

export function MutationButton({ label, run }: { label: string; run: () => string | undefined }) {
  const { t } = useLocale();
  const [error, setError] = useState("");
  return <div className="work-mutation">
    <button className="work-button secondary" type="button" onClick={() => setError(run() ?? "")}>{label}</button>
    {error && <p role="alert" className="work-error">{t(error)}</p>}
  </div>;
}

export function QR({ value }: { value: string }) {
  const qr = qrcode(0, "M");
  qr.addData(value);
  qr.make();
  return <figure className="work-qr">
    {/* eslint-disable-next-line @next/next/no-img-element -- QR is generated locally as a data URI. */}
    <img src={qr.createDataURL(4, 8)} alt={"QR code for " + value} width={126} height={126} />
    <figcaption>{value}</figcaption>
  </figure>;
}

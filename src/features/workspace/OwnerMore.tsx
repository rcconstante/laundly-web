"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { version } from "../../../package.json";
import { legalPages } from "../../components/LegalPageLayout";
import { useLocale } from "../../shared/i18n/LocaleProvider";
import { Businesses, Settings } from "./BranchDesk";
import type { Branch, OwnerState } from "./domain/model";
import { route } from "./navigation";
import { Account, SupportTickets } from "./TrafficDesk";
import { Section } from "./ui";

function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  return <details className="work-card work-disclosure">
    <summary>{title}</summary>
    <div className="work-stack">{children}</div>
  </details>;
}

export function OwnerMore({ state, branch }: { state: OwnerState; branch?: Branch }) {
  const { t } = useLocale();
  return <>
    <Disclosure title={t("Profile and settings")}><Account state={state} role="owner" embedded /></Disclosure>
    <Disclosure title={t("Business workspaces")}><Businesses state={state} /></Disclosure>
    {branch && <Disclosure title={t("Business settings")}><Settings branch={branch} state={state} /></Disclosure>}
    <Section title={t("Plans and billing")}>
      <div className="work-actions"><Link href={route("owner", "billing")} className="work-button secondary">{t("Billing")}</Link></div>
    </Section>
    <Disclosure title={t("Help and support")}><SupportTickets /></Disclosure>
    <Section title={t("About LabaPilot")} description={t("Version {version} · Legal and privacy", { version })}>
      <div className="work-actions">{legalPages.map(({ href, label }) => <Link key={href} href={href} className="work-button secondary">{t(label)}</Link>)}</div>
    </Section>
  </>;
}

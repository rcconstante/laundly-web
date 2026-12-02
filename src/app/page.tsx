"use client";

import { useLocale } from "../shared/i18n/LocaleProvider";
import Image from "next/image";
import Link from "next/link";

export default function Home() {
  const { t } = useLocale();
  return <div className="landing-page">
    <section className="landing-hero">
      <Image src="/laundly-mark.webp" width={68} height={68} alt="" unoptimized priority />
      <p>{t("LAUNDRY MANAGEMENT SOFTWARE")}</p>
      <h1>{t("Run your laundry.")}<br />{t("Keep every load moving.")}</h1>
      <h2>{t("One workspace for orders, machines, branches, and deliveries.")}</h2>
      <div className="work-actions">
        <Link className="work-button" href="/access">{t("Get started")}</Link>
        <Link className="work-button secondary" href="/workspace">{t("Explore workspace")}</Link>
      </div>
    </section>
    <section className="landing-portals" aria-label={t("Customer tools")}>
      <Link href="/track"><strong>{t("Track your laundry")}</strong><span>{t("Check a claim code for status and balance.")}</span></Link>
      <Link href="/book"><strong>{t("Book a pickup")}</strong><span>{t("Choose a laundry shop and preferred schedule.")}</span></Link>
    </section>
  </div>;
}

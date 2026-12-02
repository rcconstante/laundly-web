"use client";

import { useLocalizedDate } from "../../shared/i18n/useLocalizedDate";
import { useLocale, useMoney } from "../../shared/i18n/LocaleProvider";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { balanceFor, statusLabels } from "./domain/model";
import { claimCode, getOps, getWorkspace, selectedBranch } from "./domain/workspace";
import { roleLabels, route, type WebRole } from "./navigation";
import { useDemo } from "./store";
import { BranchPicker } from "./BranchDesk";
import { FirstLogin } from "./FirstLogin";
import { Bookings } from "./TrafficDesk";
import { Empty, Form, QR, Rows, Section } from "./ui";

export function TrackingPortal({ initialCode = "" }: { initialCode?: string }) {
  const { t } = useLocale();
  const date = useLocalizedDate();
  const [code, setCode] = useState(initialCode);
  const { state, ready, error } = useDemo();
  const branch = state.branches.find((branch) => branch.loads.some((load) => claimCode(branch, load.id) === code.trim()));
  const money = useMoney(branch?.region?.currency);
  const load = branch?.loads.find((item) => claimCode(branch, item.id) === code.trim());
  return <div className="public-preview work-stack">
    <div className="work-heading"><div><p>{t("CUSTOMER PORTAL")}</p><h1>{t("Track your laundry")}</h1></div></div>
    <Section title={t("Enter your claim code")} description={t("The preview looks up orders stored in this browser. Live tracking will require a secure link issued by your laundry shop.")}>
      <Form label={t("Track order")} reset={false} fields={[{ name: "code", label: t("Claim code"), initial: initialCode }]}
        submit={({ code }) => { setCode(code.trim()); return undefined; }} />
    </Section>
    {error && <p className="work-error" role="alert">{error}</p>}
    {!ready ? <p>{t("Loading preview orders…")}</p> : code && !load ? <Empty>{t("No local order matches this claim code.")}</Empty> : null}
    {branch && load && <Section title={t("Load #") + load.number + " · " + t(statusLabels[load.status])}>
      <Rows rows={[
        { name: t("Shop"), detail: branch.name + (branch.address ? " · " + branch.address : "") },
        { name: t("Service"), detail: load.serviceName },
        { name: t("Remaining balance"), value: money(balanceFor(load)) },
        { name: t("Estimated ready"), value: load.dueAt ? date(load.dueAt) : "Ask the shop" },
        { name: t("Shop contact"), detail: getOps(branch).contact || t("No public contact provided") },
      ]} />
      <h3>{t("Status history")}</h3>
      <Rows rows={(load.history ?? [{ status: load.status, at: load.createdAt }]).map((item) => ({ name: statusLabels[item.status], detail: date(item.at) }))} />
      <QR value={code} />
      <div className="work-actions"><button className="work-button secondary" onClick={() => window.print()}>{t("Print transaction summary")}</button>
        <Link className="work-button secondary" href={route("client", "inbox")}>{t("Open customer inbox")}</Link></div>
    </Section>}
    <Link className="work-button secondary" href="/book">{t("Book laundry")}</Link>
    <a className="work-button secondary" href="labapilot://workspace/client/orders">{t("Open installed LabaPilot app")}</a>
  </div>;
}

export function PublicBooking() {
  const { t } = useLocale();
  const { state, ready, error } = useDemo();
  const branch = selectedBranch(state, "client");
  return <div className="public-preview work-stack">
    <div className="work-heading"><div><p>{t("CUSTOMER PORTAL")}</p><h1>{t("Book a pickup or delivery")}</h1></div></div>
    {!ready ? <p>{t("Loading shops…")}</p> : error ? <p className="work-error" role="alert">{error}</p> :
      <><BranchPicker state={state} role="client" />{branch && <Bookings branch={branch} role="client" />}</>}
  </div>;
}

export function PreviewAccess() {
  const { t } = useLocale();
  const [mode, setMode] = useState<"login" | "signup" | "reset" | "verify" | "reset-verify" | "password">("login");
  const [role, setRole] = useState<WebRole>("owner");
  const [onboarding, setOnboarding] = useState(false);
  const { state, ready, error } = useDemo();
  const router = useRouter();

  function enter() {
    if (!ready || error) return error || "Branch data is still loading.";
    if (role === "admin" || getWorkspace(state).onboarded?.includes(role)) router.replace(route(role));
    else setOnboarding(true);
  }

  return <div className="public-preview work-stack">
    <div className="work-heading"><div><p>{t("LOCAL PREVIEW")}</p><h1>{mode === "signup" ? t("Create a demo account") : t("Get started")}</h1></div></div>
    <Section title={t("Preview access")} description={t("Use sample details only. These screens do not authenticate users, send email, or store passwords.")}>
      <div className="work-actions">
        <button className="work-button secondary" onClick={() => setMode("login")}>{t("Log in")}</button>
        <button className="work-button secondary" onClick={() => setMode("signup")}>{t("Sign up")}</button>
        <button className="work-button secondary" onClick={() => setMode("reset")}>{t("Forgot password")}</button>
      </div>
      <label className="work-select">{t("Preview role")}<select value={role} onChange={(event) => setRole(event.target.value as WebRole)}>
        {Object.entries(roleLabels).map(([item, label]) => <option key={item} value={item}>{t(label)}</option>)}
      </select></label>
      {mode === "verify" || mode === "reset-verify" ? <>
        <p>{t("Enter preview code")}{" "}<strong>123456</strong>.</p>
        <Form key={mode} label={t("Verify code")} fields={[{ name: "code", label: t("Six-digit code") }]} submit={({ code }) => {
          if (code !== "123456") return "Enter the six-digit preview code.";
          if (mode === "reset-verify") setMode("password");
          else return enter();
        }} />
      </> : mode === "password" ? <Form key="password" label={t("Finish preview reset")} fields={[{ name: "password", label: t("New password"), type: "password" }]}
        submit={({ password }) => {
          if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(password)) return "Use at least eight characters with a letter and a number.";
          setMode("login");
        }} /> : <Form key={mode} label={mode === "reset" ? t("Show preview reset code") : mode === "signup" ? t("Verify email preview") : t("Open workspace")}
        fields={[
          ...(mode === "signup" ? [{ name: "name", label: t("Full name") }] : []),
          { name: "email", label: t("Email address"), type: "email" as const },
          ...(mode !== "reset" ? [{ name: "password", label: t("Password"), type: "password" as const }] : []),
        ]} submit={({ password }) => {
          if (mode === "reset") setMode("reset-verify");
          else if (mode === "signup") {
            if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(password)) return "Use at least eight characters with a letter and a number.";
            setMode("verify");
          } else return enter();
        }} />}
      <Link className="work-button secondary" href={route(role)}>{t("Explore without entering details")}</Link>
    </Section>
    {onboarding && role !== "admin" && <FirstLogin key={role} role={role} onBack={() => setOnboarding(false)} />}
  </div>;
}

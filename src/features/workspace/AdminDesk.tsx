"use client";

import { useLocale } from "../../shared/i18n/LocaleProvider";
import { useLocalizedDate } from "../../shared/i18n/useLocalizedDate";
import { money, type OwnerState } from "./domain/model";
import { getOps, getWorkspace, plansDetails } from "./domain/workspace";
import { Billing } from "./BranchDesk";
import { commit, seedPreview } from "./store";
import { Empty, Form, MutationButton, Rows, Section } from "./ui";

export function AdminDesk({ state, section }: { state: OwnerState; section: string }) {
  const { t } = useLocale();
  const date = useLocalizedDate();
  const app = getWorkspace(state);
  const teams = state.branches.flatMap((branch) => getOps(branch).staff.map((staff) => ({ branch, staff })));
  const audit = state.branches.flatMap((branch) => getOps(branch).activity.map((event) => ({ branch, event })))
    .sort((first, second) => second.event.at.localeCompare(first.event.at));
  if (section === "businesses") return <Section title={t("Business directory")} description={t("Verification and suspension affect preview records only.")}>
    {!app.businesses.length && <Empty>{t("No business records yet.")}</Empty>}
    {app.businesses.map((business) => <details className="work-detail" key={business.id}>
      <summary><strong>{business.name}</strong><span className="work-badge">{business.suspended ? t("Suspended") : business.verified ? t("Verified") : t("Unverified")}</span></summary>
      <p>{business.contact || t("No contact listed")}</p>
      <p>{t(plansDetails[business.billing].label)} / {business.billingCycle}</p>
      <Rows rows={state.branches.filter((branch) => branch.businessId === business.id).map((branch) =>
        ({ name: branch.name, detail: branch.address, value: branch.loads.length + " orders" }))} />
      <div className="work-actions">
        <MutationButton label={business.verified ? t("Remove verification") : t("Verify business")}
          run={() => commit({ type: "workspace.businessStatus", id: business.id, field: "verified" })} />
        <MutationButton label={business.suspended ? t("Restore business") : t("Suspend business")}
          run={() => commit({ type: "workspace.businessStatus", id: business.id, field: "suspended" })} />
      </div>
    </details>)}
  </Section>;
  if (section === "team") return <Section title={t("Branch users")}>{teams.length ? <Rows rows={teams.map(({ branch, staff }) => ({
    name: staff.name, detail: staff.role + " · " + branch.name, value: staff.active ? "Active" : "Inactive",
    actions: <MutationButton label={staff.active ? t("Deactivate") : t("Activate")} run={() =>
      commit({ type: "workspace.staffStatus", branchId: branch.id, staffId: staff.id })} />,
  }))} /> : <Empty>{t("No staff accounts recorded in this browser.")}</Empty>}</Section>;
  if (section === "billing") return app.businesses.length ? <>{app.businesses.map((business) =>
    <Section key={business.id} title={business.name}><Billing business={business} /></Section>)}</> :
    <Section title={t("Subscriptions")}><Empty>{t("Create a business to preview subscriptions.")}</Empty></Section>;
  if (section === "support") return <Section title={t("Support tickets")}>{app.tickets.length ? <Rows rows={app.tickets.map((item) => ({
    name: item.subject, detail: date(item.at), value: item.status, actions: item.status === "open" ?
      <MutationButton label={t("Resolve ticket")} run={() => commit({ type: "workspace.resolve", id: item.id })} /> : undefined,
  }))} /> : <Empty>{t("No preview support tickets.")}</Empty>}</Section>;
  if (section === "audit") return <Section title={t("Activity log")}>{audit.length ? <Rows rows={audit.slice(0, 100).map(({ branch, event }) => ({
    name: event.description, detail: branch.name + " · " + date(event.at),
  }))} /> : <Empty>{t("Branch activity appears here after changes are recorded.")}</Empty>}</Section>;
  if (section === "settings") return <Section title={t("Platform notice")}>
    <Form label={t("Publish preview notice")} reset={false} fields={[{ name: "text", label: t("Announcement"), initial: app.platformNotice, required: false }]}
      submit={({ text }) => commit({ type: "workspace.notice", text })} />
  </Section>;

  const active = app.businesses.filter((item) => !item.suspended);
  const sampleMrr = active.reduce((sum, item) => sum + (item.billing === "growth" ? 200000 : item.billing === "starter" ? 80000 : 0), 0);
  const metrics = [["Businesses", String(app.businesses.length)], ["Branches", String(state.branches.length)],
    ["Registered team members", String(teams.length)], ["Open support tickets", String(app.tickets.filter((item) => item.status === "open").length)],
    ["Estimated preview MRR", money(sampleMrr)], ["Trial workspaces", String(active.filter((item) => item.billing === "trial").length)]];
  return <>
    <div className="work-metrics">{metrics.map(([title, value]) => <div className="work-metric" key={title}><span>{title}</span><strong>{value}</strong></div>)}</div>
    <Section title={t("Preview administration")} description={t("No production business data, payment processing, or privileged access is connected.")}>
      {!state.branches.length && !app.businesses.length && <MutationButton label={t("Load sample business")} run={seedPreview} />}
      <Rows rows={audit.slice(0, 5).map(({ branch, event }) => ({ name: event.description, detail: branch.name + " · " + date(event.at) }))} />
    </Section>
  </>;
}

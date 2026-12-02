"use client";

import { useLocalizedDate } from "../../shared/i18n/useLocalizedDate";
import { toMinorAmount } from "./domain/regional";
import { useState } from "react";
import { getSales, paymentsFor, type Branch, type OwnerState } from "./domain/model";
import { getOps, getWorkspace, inviteCode, memberFor, paymentMethods, plans, plansDetails, staffRoles,
  type Business, type WorkspaceRole } from "./domain/workspace";
import { commit, seedPreview } from "./store";
import { ReportCharts } from "./ReportCharts";
import { scoped } from "./OrderDesk";
import { Empty, Form, MutationButton, options, QR, Rows, Section } from "./ui";
import { useLocale, useMoney } from "../../shared/i18n/LocaleProvider";
import { WorkspaceDialog } from "./WorkspaceDialog";

export function BranchPicker({ state, role, automatic = false }: { state: OwnerState; role: WorkspaceRole; automatic?: boolean }) {
  const { t, preferences } = useLocale();
  const data = getWorkspace(state);
  const branches = role === "owner"
    ? state.branches.filter((item) => item.businessId === data.activeBusinessId)
    : state.branches.filter((item) => memberFor(state, item, role));
  const [adding, setAdding] = useState(automatic && role === "owner" && !branches.length);
  return <Section title={role === "owner" ? t("Branches") : t("Connected shops")}>
    {!branches.length && <Empty>{role === "owner" ? t("Create a branch to open the operations dashboard.") : t("Join a laundry branch to start.")}</Empty>}
    <Rows rows={branches.map((branch) => ({
      name: branch.name, detail: branch.address,
      actions: <MutationButton label={(role === "owner" ? state.activeBranchId : data.selection[role]) === branch.id ? t("Current branch") : t("Switch branch")}
        run={() => commit(role === "owner" ? { type: "branch.select", id: branch.id }
          : { type: "workspace.select", role, branchId: branch.id })} />,
    }))} />
    {role === "owner" ? <>
      <button className="work-button" type="button" onClick={() => setAdding(true)}>{t("Add a branch")}</button>
      {adding && <WorkspaceDialog title={t(branches.length ? "Add a branch" : "Create your first branch")} onClose={() => setAdding(false)}>
        <Form label={t("Create branch")} fields={[
          { name: "name", label: t("Branch name") }, { name: "address", label: t("Address (optional)"), required: false },
        ]} submit={({ name, address }) => {
          const problem = commit({ type: "branch.add", name, address, region: preferences });
          if (!problem) setAdding(false);
          return problem;
        }} />
        {!state.branches.length && !data.businesses.length && <MutationButton label={t("Load sample business")} run={() => {
          const problem = seedPreview();
          if (!problem) setAdding(false);
          return problem;
        }} />}
      </WorkspaceDialog>}
    </>
      : <Form label={t("Join shop")} fields={[{ name: "code", label: t("Invitation code") }]}
        submit={({ code }) => commit({ type: "workspace.join", role, code })} />}
  </Section>;
}

export function Businesses({ state }: { state: OwnerState }) {
  const { t } = useLocale();
  const data = getWorkspace(state);
  return <div className="work-grid">
    <Section title={t("Business workspaces")} description={t("Select a business to scope its branches and reports.")}>
      <Rows rows={[
        ...(state.branches.some((branch) => !branch.businessId) ? [{
          name: t("Original workspace"), detail: t("Branches created before business workspaces"),
          actions: <MutationButton label={t("Open workspace")} run={() => commit({ type: "workspace.activate", id: "" })} />,
        }] : []),
        ...data.businesses.map((business) => ({
          name: business.name, detail: business.contact, value: data.activeBusinessId === business.id ? "Current" : plansDetails[business.billing].label,
          actions: <MutationButton label={t("Open workspace")} run={() => commit({ type: "workspace.activate", id: business.id })} />,
        })),
      ]} />
      {!state.branches.length && !data.businesses.length && <MutationButton label={t("Load sample business")} run={seedPreview} />}
      <Form label={t("Create workspace")} fields={[
        { name: "name", label: t("Business name") }, { name: "contact", label: t("Business contact"), required: false },
        { name: "logoUrl", label: t("Brand logo URL"), type: "url", required: false },
      ]} submit={({ name, contact, logoUrl }) => commit({ type: "workspace.business", name, contact, logoUrl })} />
    </Section>
    <BranchPicker state={state} role="owner" />
  </div>;
}

export function Settings({ branch, state }: { branch: Branch; state: OwnerState }) {
  const { t } = useLocale();
  const ops = getOps(branch);
  const business = getWorkspace(state).businesses.find((item) => item.id === branch.businessId);
  return <>
    <div className="work-grid">
      <Section title={t("Branch details")}><Form key={branch.id} label={t("Save branch")} reset={false} fields={[
        { name: "name", label: t("Branch name"), initial: branch.name }, { name: "address", label: t("Address"), initial: branch.address, required: false },
      ]} submit={({ name, address }) => commit({ type: "branch.edit", id: branch.id, name, address })} /></Section>
      {business && <Section title={t("Business branding")}><Form key={business.id} label={t("Save branding")} reset={false} fields={[
        { name: "name", label: t("Business name"), initial: business.name }, { name: "contact", label: t("Contact"), initial: business.contact, required: false },
        { name: "logoUrl", label: t("Logo URL"), type: "url", initial: business.logoUrl, required: false },
      ]} submit={({ name, contact, logoUrl }) => commit({ type: "workspace.business", id: business.id, name, contact, logoUrl })} /></Section>}
      <Section title={t("Operations and receipts")}><Form key={branch.id} label={t("Save configuration")} reset={false} fields={[
        { name: "hours", label: t("Operating hours"), initial: ops.hours, required: false },
        { name: "contact", label: t("Branch contact"), initial: ops.contact, required: false },
        { name: "note", label: t("Receipt or claim stub note"), initial: ops.receiptNote, required: false },
        { name: "fee", label: t("Delivery fee ({currency})", { currency: branch.region?.currency ?? "PHP" }), type: "number", initial: String(ops.deliveryFee / 100) },
      ]} submit={({ hours, contact, note, fee }) => scoped(branch, "owner", { type: "branch.settings", hours, contact,
        receiptNote: note, deliveryFee: toMinorAmount(fee), paymentMethods: ops.paymentMethods ?? [...paymentMethods] })} />
        <Rows rows={paymentMethods.map((item) => ({ name: item, value: (ops.paymentMethods ?? paymentMethods).includes(item) ? "Enabled" : "Disabled",
          actions: <MutationButton label={((ops.paymentMethods ?? paymentMethods).includes(item) ? t("Disable ") : t("Enable ")) + item} run={() => {
            const selected = ops.paymentMethods ?? [...paymentMethods];
            return scoped(branch, "owner", { type: "branch.settings", hours: ops.hours, contact: ops.contact, receiptNote: ops.receiptNote,
              deliveryFee: ops.deliveryFee, paymentMethods: selected.includes(item) ? selected.filter((method) => method !== item) : [...selected, item] });
          }} />,
        }))} />
      </Section>
      <Section title={t("Customer invitation")} description={t("Scan or enter this code in the customer preview.")}><QR value={inviteCode(branch, "client")} /></Section>
    </div>
  </>;
}

export function Team({ branch }: { branch: Branch }) {
  const { t } = useLocale();
  const ops = getOps(branch);
  const [qr, setQr] = useState("");
  return <>
    <Section title={t("Team and branch access")}>
      <Form label={t("Add team member")} fields={[{ name: "name", label: t("Team member") }, { name: "role", label: t("Role"), options: options(staffRoles) }]}
        submit={({ name, role }) => scoped(branch, "owner", { type: "staff.add", name, role: role as (typeof staffRoles)[number] })} />
      <Rows rows={ops.staff.map((item) => ({ name: item.name, detail: item.role, value: item.active ? "Active" : "Inactive",
        actions: <MutationButton label={item.active ? t("Deactivate") : t("Activate")} run={() => scoped(branch, "owner", { type: "staff.toggle", id: item.id })} /> }))} />
    </Section>
    <Section title={t("Private invitations")} description={t("Role codes work with this local preview. Live expiry and delivery require a backend.")}>
      <div className="work-actions">{ops.staff.filter((member) => member.active).map((member) => <button className="work-button secondary" key={member.id} onClick={() => setQr(inviteCode(branch, member.role, member.id))}>{t("Invite")}{" "}{member.name}
      </button>)}</div>
      {qr && <QR value={qr} />}
    </Section>
  </>;
}

export function Inventory({ branch }: { branch: Branch }) {
  const { t } = useLocale();
  const date = useLocalizedDate();
  const ops = getOps(branch);
  return <>
    <Section title={t("Stock and suppliers")}>
      <Form label={t("Register supply")} fields={[
        { name: "name", label: t("Supply name") }, { name: "supplier", label: t("Supplier"), required: false },
        { name: "count", label: t("Quantity on hand"), type: "number" }, { name: "threshold", label: t("Low-stock threshold"), type: "number" },
      ]} submit={({ name, supplier, count, threshold }) => scoped(branch, "owner", { type: "stock.add", name, supplier, onHand: Number(count), minimum: Number(threshold) })} />
      {!ops.stock.length && <Empty>{t("No supplies recorded yet.")}</Empty>}
      {ops.stock.map((item) => <details className="work-detail" key={item.id}>
        <summary><strong>{item.name}</strong><span className="work-badge">{item.onHand}{" "}{t("on hand")}{" "}{item.onHand <= item.minimum ? t("· Low stock") : ""}</span></summary>
        <p>{item.supplier || t("Supplier not set")}</p>
        <Form label={t("Record stock movement")} fields={[{ name: "qty", label: t("Change (+ stock in / − stock out)"), type: "number" }, { name: "note", label: t("Reason") }]}
          submit={({ qty, note }) => scoped(branch, "owner", { type: "stock.adjust", id: item.id, change: Number(qty), note })} />
      </details>)}
    </Section>
    <Section title={t("Inventory history")}><Rows rows={ops.stockLog.map((item) => ({
      name: ops.stock.find((entry) => entry.id === item.itemId)?.name ?? "Supply", detail: date(item.at) + " · " + item.note, value: String(item.change),
    }))} /></Section>
  </>;
}

export function Finance({ branch, role }: { branch: Branch; role: WorkspaceRole }) {
  const date = useLocalizedDate();
  const { t } = useLocale();
  const money = useMoney(branch.region?.currency);
  const ops = getOps(branch);
  const active = ops.shifts.find((item) => !item.closedAt);
  return <>
    <Section title={t("Cash register")} description={t("Record opening cash and reconcile at shift close.")}>
      <Form key={active?.id ?? "opening"} label={active ? t("Close shift") : t("Open shift")}
        fields={[{ name: "cash", label: active ? t("Counted cash ({currency})", { currency: branch.region?.currency ?? "PHP" }) : t("Opening cash ({currency})", { currency: branch.region?.currency ?? "PHP" }), type: "number" }]}
        submit={({ cash }) => scoped(branch, role, active ? { type: "shift.close", closing: toMinorAmount(cash) } : { type: "shift.open", opening: toMinorAmount(cash) })} />
      <Rows rows={ops.shifts.map((item) => ({ name: item.closedAt ? "Closed shift" : "Open shift", detail: date(item.at),
        value: item.closing === null ? money(item.opening) : "Variance " + money(item.closing - item.expected) }))} />
    </Section>
    {role === "owner" && <>
      <Section title={t("Expenses")}><Form label={t("Record expense")} fields={[
        { name: "label", label: t("Expense description") }, { name: "category", label: t("Category") }, { name: "cost", label: t("Amount ({currency})", { currency: branch.region?.currency ?? "PHP" }), type: "number" },
      ]} submit={({ label, category, cost }) => scoped(branch, role, { type: "expense.add", label, category, amount: toMinorAmount(cost) })} />
        <Rows rows={ops.expenses.map((item) => ({ name: item.label, detail: item.category, value: money(item.amount) }))} />
      </Section>
      <Section title={t("Rider cash handover")}><Rows rows={ops.deliveries.filter((item) => item.collected > 0).map((item) => ({
        name: item.remitted ? "Remitted" : "Pending handover", detail: t("Variance ") + money(item.collected - item.cod), value: money(item.collected),
        actions: !item.remitted ? <MutationButton label={t("Confirm handover")} run={() => scoped(branch, role, { type: "delivery.remit", id: item.id })} /> : undefined,
      }))} /></Section>
    </>}
  </>;
}

function downloadCsv(rows: string[][]) {
  const text = rows.map((row) => row.map((item) => '"' + (/^[=+@\-]/.test(item) ? "'" : "") + item.replaceAll('"', '""') + '"').join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const link = document.createElement("a");
  link.download = "labapilot-report.csv"; link.href = url; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Reports({ state, branch }: { state: OwnerState; branch: Branch }) {
  const { t } = useLocale();
  const money = useMoney(branch.region?.currency);
  const [group, setGroup] = useState("branch");
  const [period, setPeriod] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const now = new Date();
  const days = period === "week" ? 7 : period === "month" ? 30 : period === "year" ? 365 : 1;
  const start = period === "custom" && from ? Date.parse(from + "T00:00") :
    period === "all" || period === "custom" ? 0 : new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1).getTime();
  const end = period === "custom" && to ? Date.parse(to + "T23:59:59.999") : now.getTime();
  const valid = Number.isFinite(start) && Number.isFinite(end) && start <= end;
  const matches = (value: string) => valid && Date.parse(value) >= start && Date.parse(value) <= end;
  const branches = group === "branch" ? [branch] : state.branches.filter((item) => item.businessId === branch.businessId);
  const payments = branches.flatMap((item) => item.loads.flatMap(paymentsFor)).filter((item) => matches(item.at));
  const orders = branches.flatMap((item) => item.loads).filter((item) => matches(item.createdAt));
  const collected = payments.reduce((sum, item) => sum + item.cents, 0);
  const expense = branches.flatMap((item) => getOps(item).expenses).filter((item) => matches(item.at)).reduce((sum, item) => sum + item.amount, 0);
  const rows = [["Revenue", money(collected)], ["Expenses", money(expense)], ["Estimated profit", money(collected - expense)],
    ["Orders", String(orders.length)], ["Pending balances", money(getSales(branches.flatMap((item) => item.loads)).pending)]]
    .map(([label, value]) => [t(label), value]);
  const methods = paymentMethods.map((method) => [method, money(payments.filter((item) => item.method === method).reduce((sum, item) => sum + item.cents, 0))]);
  return <>
    <Section title={t("Sales and profitability")}>
      <div className="work-filters">
        <label>{t("Scope")}<select value={group} onChange={(event) => setGroup(event.target.value)}><option value="branch">{t("Current branch")}</option><option value="all">{t("All business branches")}</option></select></label>
        <label>{t("Period")}<select value={period} onChange={(event) => setPeriod(event.target.value)}>
          <option value="all">{t("All time")}</option><option value="today">{t("Today")}</option><option value="week">{t("Last 7 days")}</option>
          <option value="month">{t("Last 30 days")}</option><option value="year">{t("Last 365 days")}</option><option value="custom">{t("Custom dates")}</option>
        </select></label>
        {period === "custom" && <><label>{t("From")}<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
          <label>{t("To")}<input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label></>}
      </div>
      {!valid && <p className="work-error" role="alert">{t("Enter a valid date range.")}</p>}
      <div className="work-metrics">{rows.map(([title, value]) => <div className="work-metric" key={title}><span>{title}</span><strong>{value}</strong></div>)}</div>
      <div className="work-actions">
        <button className="work-button secondary" disabled={!valid} onClick={() => downloadCsv([["Metric", "Value"], ...rows, ...methods])}>{t("Export CSV")}</button>
        <button className="work-button secondary" disabled={!valid} onClick={() => window.print()}>{t("Print or save PDF")}</button>
      </div>
    </Section>
    {valid && <ReportCharts branches={branches} from={start} to={end} />}
    <Section title={t("Payment methods")}><Rows rows={methods.map(([name, value]) => ({ name, value }))} /></Section>
    <Section title={t("Branch comparison")}><Rows rows={branches.map((item) => ({ name: item.name,
      detail: item.machines.filter((machine) => machine.available).length + t(" machines in service · ") +
        getOps(item).deliveries.filter((delivery) => delivery.status === "delivered" && matches(delivery.at)).length + t(" completed deliveries"),
      value: money(item.loads.flatMap(paymentsFor).filter((payment) => matches(payment.at)).reduce((sum, payment) => sum + payment.cents, 0)),
    }))} /></Section>
  </>;
}

export function Billing({ business }: { business?: Business }) {
  const { t } = useLocale();
  if (!business) return <Section title={t("Select a business")}><Empty>{t("Create or select a business workspace to choose a plan.")}</Empty></Section>;
  return <Section title={t("Subscription options")} description={t("Plan changes are local previews. No payment or subscription is created.")}>
    <div className="work-grid">
      {plans.map((plan) => <Section key={plan} title={t(plansDetails[plan].label)}>
        <p>{t("{branches} branches · {staff} staff members", { branches: plansDetails[plan].branchLimit, staff: plansDetails[plan].staffLimit })}</p>
        <Form label={business.billing === plan ? t("Save billing interval") : t("Select ") + t(plansDetails[plan].label)}
          fields={[{ name: "cycle", label: t("Billing interval"), options: options(["monthly", "annual"]), initial: business.billingCycle }]}
          submit={({ cycle }) => commit({ type: "workspace.billing", id: business.id, plan, cycle: cycle as Business["billingCycle"] })} />
      </Section>)}
    </div>
  </Section>;
}

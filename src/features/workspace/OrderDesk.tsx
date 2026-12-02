"use client";

import { useLocalizedDate } from "../../shared/i18n/useLocalizedDate";
import { toMinorAmount } from "./domain/regional";
import { useMoney, useLocale } from "../../shared/i18n/LocaleProvider";
import { useEffect, useState } from "react";
import Link from "next/link";
import { balanceFor, getSales, isActiveLoad, nextLoadStatus, orderModes, paidFor, paymentsFor,
  remainingSeconds, serviceUnits, statusLabels, type Branch, type Load, type OwnerCommand, type OwnerState, type Payment } from "./domain/model";
import { claimCode, getOps, memberFor, paymentMethods, type BranchAction, type WorkspaceRole } from "./domain/workspace";
import { AttachedPhoto, PhotoPicker } from "./PhotoPicker";
import { route } from "./navigation";
import { commit } from "./store";
import { Empty, Form, MutationButton, options, QR, Rows, Section } from "./ui";

export const scopedOrder = (branch: Branch, role: WorkspaceRole, action: OwnerCommand) =>
  commit({ type: "workspace.ownerAction", branchId: branch.id, role, action });
export const scoped = (branch: Branch, role: WorkspaceRole, action: BranchAction) =>
  commit({ type: "workspace.branch", branchId: branch.id, role, action });

export function Orders({ branch, role, loads = branch.loads }: { branch: Branch; role: WorkspaceRole; loads?: Load[] }) {
  const date = useLocalizedDate();
  const { t } = useLocale();
  const money = useMoney(branch.region?.currency);
  const mayEdit = role === "owner" || role === "staff";
  const mayProcess = mayEdit || role === "attendant";
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState<Load>();
  const [photo, setPhoto] = useState<string>();
  const [selected, setSelected] = useState<string[]>([]);
  const services = branch.services.filter((service) => service.enabled !== false);
  const filtered = loads.filter((load) => (!status || load.status === status) &&
    (!query || [load.customerName, load.serviceName, String(load.number)].some((item) => item.toLowerCase().includes(query.toLowerCase().trim()))));
  return <>
    {mayEdit && <Section title={editing ? t("Edit received order") : t("New order")} description={t("Create a priced laundry load for an existing customer.")}>
      {services.length && branch.customers.length ? <Form key={editing?.id ?? "new"} label={editing ? t("Save order") : t("Create order")} fields={[
        { name: "customer", label: t("Customer"), options: branch.customers, initial: editing?.customerId },
        { name: "service", label: t("Service"), options: services.map((service) => ({ id: service.id, name: service.name + " · " + money(service.price) })), initial: editing?.serviceId },
        { name: "quantity", label: t("Weight or quantity"), type: "number", initial: String(editing?.quantity ?? 1) },
        { name: "mode", label: t("Order type"), options: options(orderModes), initial: editing?.mode ?? "walk-in" },
        { name: "addon", label: t("Add-on"), initial: editing?.addon, required: false },
        { name: "extra", label: t("Additional charges ({currency})", { currency: branch.region?.currency ?? "PHP" }), type: "number", initial: String((editing?.extra ?? 0) / 100), required: false },
        { name: "discount", label: t("Discount ({currency})", { currency: branch.region?.currency ?? "PHP" }), type: "number", initial: String((editing?.discount ?? 0) / 100), required: false },
        { name: "due", label: t("Estimated completion"), type: "datetime-local", initial: editing?.dueAt?.slice(0, 16), required: false },
        { name: "notes", label: t("Instructions"), initial: editing?.notes, required: false },
      ]} submit={(values) => {
        const details = { customerId: values.customer, serviceId: values.service, quantity: Number(values.quantity), mode: values.mode as Load["mode"],
          dueAt: values.due, addon: values.addon, extra: toMinorAmount(values.extra), discount: toMinorAmount(values.discount), notes: values.notes, detailed: true, photo };
        const problem = scopedOrder(branch, role, editing ? { type: "load.edit", id: editing.id, ...details } : { type: "load.add", ...details });
        if (!problem) { setEditing(undefined); setPhoto(undefined); }
        return problem;
      }}><PhotoPicker photo={photo} onChange={setPhoto} /></Form> : <Empty>{t("Add an active service and a customer before creating an order.")}</Empty>}
      {editing && <button type="button" className="work-button secondary" onClick={() => { setEditing(undefined); setPhoto(undefined); }}>{t("Cancel edit")}</button>}
    </Section>}
    <Section title={t("Order history and status")} description={filtered.length + t(" matching orders")}>
      <div className="work-filters"><label>{t("Search orders")}<input value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <label>{t("Status")}<select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">{t("All statuses")}</option>{Object.entries(statusLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select></label></div>
      {selected.length > 0 && <MutationButton label={t("Advance ") + selected.length + t(" selected")} run={() => {
        const result = scopedOrder(branch, role, { type: "load.batch", ids: selected });
        if (!result) setSelected([]);
        return result;
      }} />}
      {!filtered.length && <Empty>{t("No orders in this view.")}</Empty>}
      {filtered.map((load) => {
        const next = nextLoadStatus(load);
        const balance = balanceFor(load);
        return <details key={load.id} id={"order-" + load.id} className="work-detail">
          <summary><strong>{t("Load #")}{load.number} · {load.serviceName}</strong>
            <span className="work-badge">{t(statusLabels[load.status])}</span></summary>
          <p>{load.customerName} · {load.mode ?? t("walk-in")} · {money(load.amount)} · {money(balance)}{" "}{t("due")}</p>
          {load.notes && <p>{load.notes}</p>}
          {load.photo && <AttachedPhoto photo={load.photo} />}
          {load.dueAt && <p>{t("Estimated ready")}{" "}{date(load.dueAt)}</p>}
          <Rows rows={(load.history ?? [{ at: load.createdAt, status: load.status }]).map((item) => ({ name: statusLabels[item.status], detail: date(item.at) }))} />
          <Rows rows={paymentsFor(load).map((item) => ({ name: item.method, detail: date(item.at), value: money(item.cents) }))} />
          <div className="work-actions">
            {mayProcess && next && <MutationButton label={t("Mark ") + t(statusLabels[next].toLowerCase())} run={() => scopedOrder(branch, role, { type: "load.advance", id: load.id })} />}
            {mayEdit && !paymentsFor(load).length && load.status === "received" && <button className="work-button secondary" onClick={() => { setEditing(load); setPhoto(load.photo); }}>{t("Edit order")}</button>}
            {role === "owner" && isActiveLoad(load) && !paidFor(load) && <MutationButton label={t("Cancel order")} run={() =>
              scopedOrder(branch, role, { type: "load.cancel", id: load.id })} />}
            {["owner", "attendant"].includes(role) && next && <label className="work-check"><input type="checkbox" checked={selected.includes(load.id)}
              onChange={(event) => setSelected(event.target.checked ? [...selected, load.id] : selected.filter((id) => id !== load.id))} />{t("Select for batch")}</label>}
          </div>
          {mayProcess && next && branch.machines.some((machine) => machine.available) &&
            <Form label={t("Assign machine")} fields={[{ name: "machine", label: t("Machine"), options: branch.machines.filter((machine) => machine.available), initial: load.machineId }]}
              submit={({ machine }) => scopedOrder(branch, role, { type: "load.assign", id: load.id, machineId: machine })} />}
          {mayEdit && balance > 0 && <Form label={t("Collect payment")} fields={[
            { name: "payment", label: t("Payment ({currency})", { currency: branch.region?.currency ?? "PHP" }), type: "number", initial: String(balance / 100) },
            { name: "method", label: t("Payment method"), options: options(getOps(branch).paymentMethods ?? paymentMethods) },
          ]} submit={({ payment, method }) => scopedOrder(branch, role, { type: "load.payment", id: load.id, cents: toMinorAmount(payment), method: method as Payment["method"] })} />}
          {role === "owner" && paidFor(load) > 0 && <Form label={t("Record refund")} fields={[
            { name: "refund", label: t("Refund ({currency})", { currency: branch.region?.currency ?? "PHP" }), type: "number" }, { name: "method", label: t("Refund method"), options: options(paymentMethods) },
          ]} submit={({ refund, method }) => scopedOrder(branch, role, { type: "load.refund", id: load.id, cents: toMinorAmount(refund), method: method as Payment["method"] })} />}
          <QR value={claimCode(branch, load.id)} />
          <div className="work-actions"><a className="work-button secondary" href={"/track?code=" + encodeURIComponent(claimCode(branch, load.id))}>{t("Check tracking link")}</a>
            <button className="work-button secondary" onClick={() => window.print()}>{t("Print claim stub")}</button></div>
        </details>;
      })}
    </Section>
  </>;
}

export function Catalog({ branch, role, pricing }: { branch: Branch; role: WorkspaceRole; pricing: boolean }) {
  const { t } = useLocale();
  const money = useMoney(branch.region?.currency);
  const [selected, setSelected] = useState("");
  const [query, setQuery] = useState("");
  const customer = branch.customers.find((item) => item.id === selected);
  const service = branch.services.find((item) => item.id === selected);
  const list = (pricing ? branch.services : branch.customers).filter((item) => item.name.toLowerCase().includes(query.toLowerCase()));
  return <>
    <Section title={pricing ? t("Services and pricing") : t("Customer directory")}>
      <div className="work-filters"><label>{pricing ? t("Find service") : t("Find customer")}<input value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
      <Rows rows={list.map((item) => ({ name: item.name,
        detail: "price" in item ? money(item.price) + " / " + (item.unit ?? t("load")) : item.phone || t("No phone recorded"),
        value: "price" in item ? item.enabled === false ? "Unavailable" : "Available" : item.commercial ? "Commercial" : "Individual",
        actions: <button className="work-button secondary" onClick={() => setSelected(item.id)}>{t("Edit")}</button>,
      }))} />
      {!list.length && <Empty>{t("Nothing matches this search.")}</Empty>}
    </Section>
    <Section title={selected ? t("Edit details") : pricing ? t("Add service") : t("Register customer")}>
      {pricing ? <Form key={selected || "new"} label={t("Save service")} fields={[
        { name: "name", label: t("Service name"), initial: service?.name }, { name: "price", label: t("Price ({currency})", { currency: branch.region?.currency ?? "PHP" }), type: "number", initial: service ? String(service.price / 100) : "" },
        { name: "unit", label: t("Pricing unit"), initial: service?.unit ?? "load", options: options(serviceUnits) },
        { name: "minimum", label: t("Minimum quantity"), type: "number", initial: String(service?.minimum ?? 1) },
        { name: "availability", label: t("Availability"), initial: service?.enabled === false ? "Disabled" : "Enabled", options: options(["Enabled", "Disabled"]) },
      ]} submit={({ name, price, unit, minimum, availability }) => {
        const result = scopedOrder(branch, role, { type: "service.save", id: selected || undefined, name, price, minimum: Number(minimum),
          unit: unit as (typeof serviceUnits)[number], enabled: availability === "Enabled" });
        if (!result) setSelected("");
        return result;
      }} /> : <Form key={selected || "new"} label={t("Save customer")} fields={[
        { name: "name", label: t("Customer name"), initial: customer?.name }, { name: "phone", label: t("Phone"), initial: customer?.phone, required: false },
        { name: "notes", label: t("Notes and laundry preferences"), initial: customer?.notes, required: false },
        { name: "account", label: t("Account type"), initial: customer?.commercial ? "Commercial" : "Individual", options: options(["Individual", "Commercial"]) },
      ]} submit={({ name, phone, notes, account }) => {
        const result = scopedOrder(branch, role, { type: "customer.save", id: selected || undefined, name, phone, notes, commercial: account === "Commercial" });
        if (!result) setSelected("");
        return result;
      }} />}
      {selected && <button className="work-button secondary" onClick={() => setSelected("")}>{t("New record")}</button>}
      {customer && <Rows rows={branch.loads.filter((load) => load.customerId === customer.id)
        .map((load) => ({ name: "#" + load.number + " · " + load.serviceName, detail: t(statusLabels[load.status]), value: money(balanceFor(load)) + " due" }))} />}
    </Section>
  </>;
}

export function Machines({ branch, role }: { branch: Branch; role: WorkspaceRole }) {
  const { t } = useLocale();
  const date = useLocalizedDate();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const ticker = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(ticker);
  }, []);
  return <>
    {role === "owner" && <Section title={t("Add washer or dryer")}><Form label={t("Add machine")} fields={[
      { name: "name", label: t("Machine name") }, { name: "kind", label: t("Type"), options: options(["washer", "dryer"]) },
      { name: "capacity", label: t("Capacity (kg)"), type: "number", required: false },
    ]} submit={({ name, kind, capacity }) => scopedOrder(branch, role, { type: "machine.add", name,
      kind: kind as "washer" | "dryer", capacity: capacity ? Number(capacity) : undefined })} /></Section>}
    {!branch.machines.length && <Section title={t("Machine availability")}><Empty>{t("No machines at this branch.")}</Empty></Section>}
    <div className="work-grid">
      {branch.machines.map((machine) => {
        const seconds = remainingSeconds(machine, now);
        return <Section key={machine.id} title={machine.name} description={(machine.kind ?? t("washer")) + " · " +
          (machine.capacity ? machine.capacity + t(" kg · ") : "") + (machine.available ? t("Available") : t("Out of service"))}>
          <Rows rows={branch.loads.filter((load) => load.machineId === machine.id).map((load) => ({ name: "Load #" + load.number, value: statusLabels[load.status] }))} />
          {machine.timer && <p className="work-total">{seconds ? Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0") : t("Timer complete")}</p>}
          {role !== "staff" && <>
            {machine.available && !seconds && <Form label={t("Start countdown")} fields={[{ name: "minutes", label: t("Minutes"), type: "number", initial: "30" }]}
              submit={({ minutes }) => scopedOrder(branch, role, { type: "machine.timer", id: machine.id, action: "start", minutes: Number(minutes) })} />}
            {!!seconds && <MutationButton label={machine.timer?.startedAt ? t("Pause countdown") : t("Resume countdown")}
              run={() => scopedOrder(branch, role, { type: "machine.timer", id: machine.id, action: machine.timer?.startedAt ? "pause" : "start" })} />}
            {machine.timer && <MutationButton label={t("Complete countdown")} run={() => scopedOrder(branch, role, { type: "machine.timer", id: machine.id, action: "finish" })} />}
            {role === "owner" && <MutationButton label={machine.available ? t("Mark out of service") : t("Restore service")}
              run={() => scopedOrder(branch, role, { type: "machine.toggle", id: machine.id })} />}
            <Form label={t("Save maintenance note")} fields={[{ name: "note", label: t("Maintenance notes") }]}
              submit={({ note }) => scoped(branch, role, { type: "machine.note", machineId: machine.id, note })} />
            <Rows rows={getOps(branch).machineNotes.filter((item) => item.machineId === machine.id)
              .map((item) => ({ name: item.note, detail: date(item.at) }))} />
          </>}
        </Section>;
      })}
    </div>
  </>;
}

export function Dashboard({ branch, role, state }: { branch: Branch; role: WorkspaceRole; state: OwnerState }) {
  const { t } = useLocale();
  const date = useLocalizedDate();
  const money = useMoney(branch.region?.currency);
  const ops = getOps(branch);
  const sales = getSales(branch.loads);
  const rider = role === "rider" ? memberFor(state, branch, role)?.staffId : undefined;
  const deliveries = rider ? ops.deliveries.filter((item) => item.riderId === rider) : [];
  const activeOrders = branch.loads.filter(isActiveLoad);
  const cards = role === "client" ? [["Connected shop", branch.name], ["Booking requests", String(ops.bookings.length)],
    ["Available services", String(branch.services.filter((item) => item.enabled !== false).length)]] : role === "rider" ?
    [["Active tasks", String(deliveries.filter((item) => !["delivered", "failed"].includes(item.status)).length)],
      ["Completed", String(deliveries.filter((item) => item.status === "delivered").length)],
      ["Cash pending", money(deliveries.filter((item) => !item.remitted).reduce((sum, item) => sum + item.collected, 0))]] : [
      ...(role === "owner" ? [["Today’s sales", money(sales.today)]] : [["Till", ops.shifts.some((shift) => !shift.closedAt) ? "Open" : "Closed"]]),
      ["Active orders", String(activeOrders.length)], ["Pending payments", money(sales.pending)],
      ["Machines in service", String(branch.machines.filter((item) => item.available).length)],
    ];
  return <>
    <div className="work-metrics">{cards.map(([name, value]) => <div className="work-metric" key={name}><span>{t(name)}</span><strong>{value}</strong></div>)}</div>
    <div className="work-grid">
      <Section title={t("Shop information")}><p>{branch.address || t("No address published")}</p>{ops.hours && <p>{ops.hours}</p>}{ops.contact && <p>{ops.contact}</p>}</Section>
      <Section title={role === "client" ? t("Announcements") : role === "rider" ? t("Delivery tools") : t("Actionable alerts")}>
        {role === "client" ? <Rows rows={ops.announcements.map((item) => ({ name: item.body, detail: date(item.at) }))} /> :
          role === "rider" ? <div className="work-actions"><Link className="work-button" href={route(role, "tasks")}>{t("Open assigned tasks")}</Link>
            <Link className="work-button secondary" href={route(role, "cash")}>{t("Review cash collected")}</Link></div> :
          <Rows rows={[
            { name: t("Booking requests"), value: String(ops.bookings.filter((item) => item.status === "requested").length) },
            { name: t("Unread messages"), value: String(ops.messages.filter((item) => !item.readBy.includes(role)).length) },
            { name: t("Low-stock supplies"), value: String(ops.stock.filter((item) => item.onHand <= item.minimum).length) },
          ]} />}
        {role === "client" && !ops.announcements.length && <Empty>{t("No announcements published.")}</Empty>}
      </Section>
    </div>
    {role === "owner" && <>
      <Section title={t("Quick actions")}><div className="work-actions">
        <Link className="work-button" href={route(role, "orders")}>{t("Create order")}</Link>
        <Link className="work-button secondary" href={route(role, "bookings")}>{t("Review bookings")}</Link>
        <Link className="work-button secondary" href={route(role, "machines")}>{t("Open machines")}</Link>
      </div></Section>
      {(!branch.services.length || !branch.customers.length || !ops.hours) && <Section title={t("Set up this branch")}><Rows rows={[
        { name: t("Add a laundry service"), value: branch.services.length ? "Done" : undefined, actions: <Link href={route(role, "pricing")}>{t("Pricing")}</Link> },
        { name: t("Register a customer"), value: branch.customers.length ? "Done" : undefined, actions: <Link href={route(role, "customers")}>{t("Customers")}</Link> },
        { name: t("Add opening hours"), value: ops.hours ? "Done" : undefined, actions: <Link href={route(role, "settings")}>{t("Settings")}</Link> },
      ]} /></Section>}
      <Section title={t("Active loads")}>{activeOrders.length ? <Rows rows={activeOrders.slice(0, 5).map((load) => ({
        name: "Load #" + load.number + " · " + load.customerName, detail: load.serviceName, value: statusLabels[load.status],
        actions: <Link href={route(role, "orders") + "#order-" + load.id}>{t("Open order")}</Link>,
      }))} /> : <Empty>{t("No active loads.")}</Empty>}</Section>
    </>}
  </>;
}

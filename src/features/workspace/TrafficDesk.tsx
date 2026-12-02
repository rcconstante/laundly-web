"use client";

import { useLocalizedDate } from "../../shared/i18n/useLocalizedDate";
import { toMinorAmount } from "./domain/regional";
import { useState } from "react";
import { claimCode, getOps, getWorkspace, memberFor, type Booking, type Delivery, type WorkspaceRole } from "./domain/workspace";
import { balanceFor, statusLabels, type Branch, type OwnerState } from "./domain/model";
import { AttachedPhoto, PhotoPicker } from "./PhotoPicker";
import { commit, useDemo } from "./store";
import { scoped, scopedOrder } from "./OrderDesk";
import { Empty, Form, MutationButton, options, Rows, Section } from "./ui";
import { useLocale, useMoney } from "../../shared/i18n/LocaleProvider";
import { PreferencesFields } from "../../shared/i18n/PreferencesFields";
import type { Preferences } from "./domain/regional";

export function Bookings({ branch, role }: { branch: Branch; role: WorkspaceRole }) {
  const date = useLocalizedDate();
  const { t } = useLocale();
  const money = useMoney(branch.region?.currency);
  const ops = getOps(branch);
  const [reschedule, setReschedule] = useState("");
  const services = branch.services.filter((service) => service.enabled !== false);
  const riders = ops.staff.filter((person) => person.active && person.role === "rider");
  const [filter, setFilter] = useState("");
  const [service, setService] = useState("");
  const estimate = services.find((item) => item.id === service);
  const state = useDemo().state;
  return <>
    {role === "client" && <Section title={t("Schedule a pickup or delivery")} description={t("Delivery fee ") + money(ops.deliveryFee)}>
      {services.length ? <Form label={t("Request booking")} fields={[
        { name: "name", label: t("Your name") }, { name: "schedule", label: t("Preferred date and time"), type: "datetime-local" },
        { name: "mode", label: t("Booking type"), options: options(["pickup", "delivery"]) },
        { name: "address", label: t("Address"), initial: getWorkspace(state).addresses?.[0] },
        { name: "notes", label: t("Instructions"), required: false },
      ]} submit={({ name, schedule, address, mode, notes }) => {
        if (!service) return "Choose a laundry service.";
        return scoped(branch, role, { type: "booking.add", name, address, schedule, notes, serviceId: service, mode: mode as Booking["mode"] });
      }}>
        <label>{t("Service")}<select value={service} onChange={(event) => setService(event.target.value)} required>
          <option value="">{t("Select a service")}</option>
          {services.map((item) => <option key={item.id} value={item.id}>{item.name} · {money(item.price)}</option>)}
        </select></label>
        {estimate && <p className="work-total">{t("Estimated")}{" "}{money(estimate.price + ops.deliveryFee)}</p>}
      </Form> : <Empty>{t("This branch has no published services.")}</Empty>}
    </Section>}
    <Section title={t("Booking calendar")}>
      <div className="work-filters"><label>{t("Filter status")}<select value={filter} onChange={(event) => setFilter(event.target.value)}>
        <option value="">{t("All requests")}</option>
        {options(["requested", "accepted", "cancelled", "rejected"]).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label></div>
      {!ops.bookings.some((item) => !filter || item.status === filter) && <Empty>{t("No bookings in this view.")}</Empty>}
      {ops.bookings.filter((item) => !filter || item.status === filter).slice()
        .sort((first, second) => Date.parse(first.schedule) - Date.parse(second.schedule)).map((booking) => {
          const delivery = ops.deliveries.find((item) => item.bookingId === booking.id && item.status !== "failed");
          const load = branch.loads.find((item) => item.id === booking.loadId);
          function progress(status: "accepted" | "rejected" | "cancelled") {
            return scoped(branch, role, { type: "booking.status", id: booking.id, status });
          }
          return <details key={booking.id} className="work-detail">
            <summary><strong>{booking.service} · {date(booking.schedule)}</strong><span className="work-badge">{booking.status}</span></summary>
            <p>{booking.name} · {booking.address} · {money(booking.amount)}</p>
            {booking.notes && <p>{booking.notes}</p>}
            {delivery && <p>{t("Delivery")}{" "}{delivery.status}</p>}
            <div className="work-actions">
              {booking.status === "requested" && role !== "client" && <>
                <MutationButton label={t("Accept booking")} run={() => progress("accepted")} />
                <MutationButton label={t("Reject booking")} run={() => progress("rejected")} />
              </>}
              {["requested", "accepted"].includes(booking.status) && !delivery && <>
                <MutationButton label={t("Cancel booking")} run={() => progress("cancelled")} />
                <button className="work-button secondary" onClick={() => setReschedule(reschedule === booking.id ? "" : booking.id)}>{t("Reschedule")}</button>
              </>}
            </div>
            {reschedule === booking.id && <Form label={t("Save new date")}
              fields={[{ name: "schedule", label: t("New date and time"), type: "datetime-local" }, { name: "address", label: t("Address"), initial: booking.address }]}
              submit={({ schedule, address }) => {
                const problem = scoped(branch, role, { type: "booking.reschedule", id: booking.id, schedule, address });
                if (!problem) setReschedule("");
                return problem;
              }} />}
            {role === "owner" && booking.status === "accepted" && !delivery && (riders.length ? <Form label={t("Assign rider")}
              fields={[{ name: "rider", label: t("Rider"), options: riders }, { name: "cod", label: t("Cash to collect ({currency})", { currency: branch.region?.currency ?? "PHP" }), type: "number", initial: String((load ? balanceFor(load) : 0) / 100) }]}
              submit={({ rider, cod }) => scoped(branch, role, { type: "delivery.assign", bookingId: booking.id, riderId: rider, cod: toMinorAmount(cod) })} />
              : <Empty>{t("Add a rider in Team before assigning a delivery.")}</Empty>)}
          </details>;
        })}
    </Section>
  </>;
}

export function Inbox({ branch, role }: { branch: Branch; role: WorkspaceRole }) {
  const { t } = useLocale();
  const date = useLocalizedDate();
  const ops = getOps(branch);
  const orders = role === "client" ? branch.loads.filter((item) => ops.bookings.some((booking) => booking.loadId === item.id)) : branch.loads;
  const [order, setOrder] = useState("");
  const [reply, setReply] = useState("");
  const [photo, setPhoto] = useState<string>();
  const [error, setError] = useState("");
  const messages = ops.messages.filter((message) => (message.orderId ?? "") === order);
  return <>
    <Section title={t("Shop inbox")}>
      <div className="work-filters"><label>{t("Conversation")}<select value={order} onChange={(event) => setOrder(event.target.value)}>
        <option value="">{t("General shop chat")}</option>{orders.map((item) => <option key={item.id} value={item.id}>{t("Load #")}{item.number}</option>)}
      </select></label></div>
      <Rows rows={messages.map((message) => ({ name: message.role === role ? "You" : message.role,
        detail: message.body + " · " + date(message.at), value: message.readBy.includes(role) ? undefined : "Unread", actions: message.photo ? <AttachedPhoto photo={message.photo} /> : undefined }))} />
      {!messages.length && <Empty>{t("No messages yet.")}</Empty>}
      {messages.some((message) => !message.readBy.includes(role)) && <MutationButton label={t("Mark as read")} run={() => scoped(branch, role, { type: "message.read" })} />}
      {role !== "client" && <div className="work-actions">{["Your laundry is ready.", "We received your order.", "We’ll confirm shortly."].map((name) =>
        <button key={name} type="button" className="work-button secondary" onClick={() => setReply(name)}>{name}</button>)}</div>}
      <form className="work-form" onSubmit={(event) => {
        event.preventDefault();
        const problem = scoped(branch, role, { type: "message.send", body: reply, orderId: order || undefined, photo });
        setError(problem ?? "");
        if (!problem) { setReply(""); setPhoto(undefined); }
      }}><label>{t("Message")}<textarea value={reply} onChange={(event) => setReply(event.target.value)} required={!photo} maxLength={500} /></label>
        <PhotoPicker photo={photo} onChange={setPhoto} />
        <button className="work-button">{t("Send message")}</button>{error && <p className="work-error" role="alert">{error}</p>}
      </form>
    </Section>
    {role === "owner" && <Section title={t("Shop announcements")}><Form label={t("Publish announcement")}
      fields={[{ name: "body", label: t("Announcement") }]} submit={({ body }) => scoped(branch, role, { type: "announcement.add", body })} />
      <Rows rows={ops.announcements.map((item) => ({ name: item.body, detail: date(item.at) }))} />
    </Section>}
  </>;
}

export function Deliveries({ branch, section }: { branch: Branch; section: string }) {
  const date = useLocalizedDate();
  const { t } = useLocale();
  const money = useMoney(branch.region?.currency);
  const ops = getOps(branch);
  const { state } = useDemo();
  const member = memberFor(state, branch, 'rider');
  const tasks = ops.deliveries.filter((item) => item.riderId === member?.staffId).filter((item) => section === "cash" ? item.status === "delivered" && item.cod > 0 :
    section === "map" ? !["delivered", "failed"].includes(item.status) : true);
  const total = tasks.reduce((sum, item) => sum + item.collected, 0);
  return <Section title={section === "cash" ? t("Cash collection and remittance") : section === "map" ? t("Navigation stops") : t("Assigned deliveries")}>
    {section === "cash" && <p className="work-total">{t("Collected")}{" "}{money(total)}</p>}
    {!tasks.length && <Empty>{t("No matching tasks at this branch.")}</Empty>}
    {tasks.map((task) => {
      const booking = ops.bookings.find((item) => item.id === task.bookingId);
      if (!booking) return null;
      const transitions: Partial<Record<Delivery["status"], Delivery["status"]>> = { assigned: "accepted", accepted: "picked up", "picked up": "delivered" };
      const next = transitions[task.status];
      return <details key={task.id} className="work-detail" open={section === "map"}>
        <summary><strong>{booking.name} · {booking.mode}</strong><span className="work-badge">{task.status}</span></summary>
        <p>{booking.address} · {date(booking.schedule)}</p>
        {booking.notes && <p>{booking.notes}</p>}
        {task.proof && <p>{task.proof}</p>}
        {section === "cash" ? <>
          <p>{money(task.collected)}{" "}{t("collected ·")}{" "}{money(task.cod)}{" "}{t("expected ·")}{" "}{task.remitted ? t("Remitted") : t("Pending handover")}</p>
          {!task.remitted && <Form label={t("Save cash collection")} fields={[{ name: "cash", label: t("Cash collected ({currency})", { currency: branch.region?.currency ?? "PHP" }), type: "number", initial: String(task.cod / 100) }]}
            submit={({ cash }) => scoped(branch, "rider", { type: "delivery.cash", id: task.id, amount: toMinorAmount(cash) })} />}
        </> : <>
          <a className="work-button secondary" href={"https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(booking.address)} target="_blank" rel="noreferrer">{t("Open directions")}</a>
          {section !== "map" && next && (next === "delivered" ? <Form label={t("Confirm delivery")}
            fields={[{ name: "proof", label: t("Delivery confirmation") }]} submit={({ proof }) => scoped(branch, "rider", { type: "delivery.advance", id: task.id, status: next, proof })} /> :
            <MutationButton label={next === "accepted" ? t("Accept assignment") : t("Confirm pickup")}
              run={() => scoped(branch, "rider", { type: "delivery.advance", id: task.id, status: next })} />)}
          {section !== "map" && next && <Form label={t("Report failed stop")} fields={[{ name: "proof", label: t("Failure reason") }]}
            submit={({ proof }) => scoped(branch, "rider", { type: "delivery.advance", id: task.id, status: "failed", proof })} />}
        </>}
      </details>;
    })}
  </Section>;
}

export function ClaimLookup({ branch, role }: { branch: Branch; role: WorkspaceRole }) {
  const { t } = useLocale();
  const money = useMoney(branch.region?.currency);
  const [id, setId] = useState("");
  const load = branch.loads.find((item) => item.id === id);
  return <Section title={t("Look up a laundry tag")} description={t("Enter a claim code from a printable or digital stub.")}>
    <Form label={t("Find laundry")} fields={[{ name: "code", label: t("Claim code") }]} submit={({ code }) => {
      const found = branch.loads.find((item) => claimCode(branch, item.id) === code.trim());
      setId(found?.id ?? "");
      if (!found) return "This code does not match a load at this branch.";
    }} />
    {load && <><p>{t("Load #")}{load.number} · {t(statusLabels[load.status])} · {money(balanceFor(load))}{" "}{t("due")}</p>
      {role === "staff" && load.status === "ready" && <MutationButton label={t("Confirm release")} run={() => scopedOrder(branch, role, { type: "load.advance", id: load.id })} />}
      {role === "attendant" && <Form label={t("Report laundry issue")} fields={[{ name: "note", label: t("Damage or missing item details") }]}
        submit={({ note }) => scoped(branch, role, { type: "incident.add", loadId: load.id, note })} />}
    </>}
  </Section>;
}

export function Account({ state, role, embedded = false }: { state: OwnerState; role: WorkspaceRole; embedded?: boolean }) {
  const current = getWorkspace(state);
  const { preferences, t } = useLocale();
  const [regional, setRegional] = useState<Preferences>();
  const [regionalError, setRegionalError] = useState("");
  const [regionalSaved, setRegionalSaved] = useState(false);
  const [profile, setProfile] = useState(() => {
    if (typeof window === "undefined") return { name: "", email: "" };
    try { return JSON.parse(localStorage.getItem("labapilot.profile." + role) ?? "{}") as { name?: string; email?: string }; }
    catch { return {}; }
  });
  return <>
    <Section title={t("Profile and settings")}>
      <Form label={t("Save profile")} reset={false} fields={[{ name: "name", label: t("Display name"), initial: profile.name },
        { name: "email", label: t("Email address"), type: "email", initial: profile.email, required: false }]}
        submit={({ name, email }) => {
          const next = { name: name.trim(), email: email.trim() };
          if (!next.name) return "Enter a display name.";
          try {
            localStorage.setItem("labapilot.profile." + role, JSON.stringify(next));
            setProfile(next);
          } catch { return "Profile could not be saved."; }
        }} />
      <p>{t("Profile changes are stored in this browser.")}</p>
    </Section>
    <PreferencesFields value={regional ?? preferences} onChange={(next) => {
      setRegional(next);
      setRegionalSaved(false);
      setRegionalError("");
    }} />
    <div className="work-actions">
      <button className="work-button secondary" disabled={!regional} onClick={() => {
        if (!regional) return;
        const result = commit({ type: "workspace.preferences", preferences: regional });
        setRegionalError(result ?? "");
        if (!result) { setRegional(undefined); setRegionalSaved(true); }
      }}>{t("Save regional preferences")}</button>
      {regionalSaved && <span role="status">{t("Saved")}</span>}
      {regionalError && <span role="alert" className="work-error">{t(regionalError)}</span>}
    </div>
    {role === "client" && <Section title={t("Saved addresses")}><Form label={t("Save address")} fields={[{ name: "address", label: t("Delivery address") }]}
      submit={({ address }) => commit({ type: "workspace.address", address })} />
      <Rows rows={(current.addresses ?? []).map((address) => ({ name: address,
        actions: <MutationButton label={t("Remove")} run={() => commit({ type: "workspace.address", address, remove: true })} />,
      }))} />
    </Section>}
    {role === "rider" && <Section title={t("Availability")}><MutationButton label={current.riderAvailable ? t("Go unavailable") : t("Go available")}
      run={() => commit({ type: "workspace.availability", available: !current.riderAvailable })} /></Section>}
    {!embedded && <SupportTickets />}
  </>;
}

export function SupportTickets() {
  const { t } = useLocale();
  return <Section title={t("Support")}>
    <Form label={t("Create preview ticket")} fields={[{ name: "subject", label: t("How can we help?") }]}
      submit={({ subject }) => commit({ type: "workspace.ticket", subject })} />
    <p>{t("Preview tickets are saved here for the platform admin demo.")}</p>
  </Section>;
}

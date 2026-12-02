"use client";

import { useLocale } from "../../shared/i18n/LocaleProvider";
import AnalyticsUpIcon from "@hugeicons/core-free-icons/AnalyticsUpIcon";
import Building03Icon from "@hugeicons/core-free-icons/Building03Icon";
import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
import CheckListIcon from "@hugeicons/core-free-icons/CheckListIcon";
import ClipboardIcon from "@hugeicons/core-free-icons/ClipboardIcon";
import DeliveryBox01Icon from "@hugeicons/core-free-icons/DeliveryBox01Icon";
import HelpCircleIcon from "@hugeicons/core-free-icons/HelpCircleIcon";
import Home03Icon from "@hugeicons/core-free-icons/Home03Icon";
import Invoice01Icon from "@hugeicons/core-free-icons/Invoice01Icon";
import Location01Icon from "@hugeicons/core-free-icons/Location01Icon";
import Mail01Icon from "@hugeicons/core-free-icons/Mail01Icon";
import MoreHorizontalIcon from "@hugeicons/core-free-icons/MoreHorizontalIcon";
import PackageIcon from "@hugeicons/core-free-icons/PackageIcon";
import QrCodeIcon from "@hugeicons/core-free-icons/QrCodeIcon";
import Settings02Icon from "@hugeicons/core-free-icons/Settings02Icon";
import Store01Icon from "@hugeicons/core-free-icons/Store01Icon";
import Tag01Icon from "@hugeicons/core-free-icons/Tag01Icon";
import Time01Icon from "@hugeicons/core-free-icons/Time01Icon";
import UserCircleIcon from "@hugeicons/core-free-icons/UserCircleIcon";
import UserGroupIcon from "@hugeicons/core-free-icons/UserGroupIcon";
import Wallet01Icon from "@hugeicons/core-free-icons/Wallet01Icon";
import WashingMachineIcon from "@hugeicons/core-free-icons/WashingMachineIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { getOps, getWorkspace, selectedBranch } from "./domain/workspace";
import { isActiveLoad } from "./domain/model";
import { Account, Bookings, ClaimLookup, Deliveries, Inbox } from "./TrafficDesk";
import { Catalog, Dashboard, Machines, Orders } from "./OrderDesk";
import { Billing, BranchPicker, Finance, Inventory, Reports, Settings, Team } from "./BranchDesk";
import { OwnerMore } from "./OwnerMore";
import { AdminDesk } from "./AdminDesk";
import { roleLabels, roleNav, route, titleFor, type WebRole } from "./navigation";
import { commit, useDemo } from "./store";
import { Empty, Rows, Section } from "./ui";

const icons = {
  home: Home03Icon, orders: PackageIcon, machines: WashingMachineIcon, reports: AnalyticsUpIcon, book: Calendar03Icon,
  bookings: Calendar03Icon, inbox: Mail01Icon, profile: UserCircleIcon, tasks: CheckListIcon, cash: Wallet01Icon, finance: Wallet01Icon,
  customers: UserGroupIcon, pricing: Tag01Icon, team: UserGroupIcon, inventory: DeliveryBox01Icon,
  settings: Settings02Icon, billing: Invoice01Icon, shops: Store01Icon, map: Location01Icon, scan: QrCodeIcon,
  history: Time01Icon, businesses: Building03Icon, support: HelpCircleIcon, audit: ClipboardIcon,
};
function listenConnection(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

export function WorkspaceApp({ role, section }: { role: WebRole; section: string }) {
  const { t } = useLocale();
  const { state, ready, error } = useDemo();
  const [query, setQuery] = useState("");
  const [notifications, setNotifications] = useState(false);
  const [account, setAccount] = useState(false);
  const [nav, setNav] = useState(false);
  const [changeError, setChangeError] = useState("");
  const online = useSyncExternalStore(listenConnection, () => navigator.onLine, () => true);
  const router = useRouter();
  const app = getWorkspace(state);
  const branch = role === "admin" ? undefined : selectedBranch(state, role);
  const business = app.businesses.find((item) => item.id === (branch?.businessId ?? app.activeBusinessId));
  const branchList = role === "owner" ? state.branches.filter((branch) => branch.businessId === app.activeBusinessId) :
    state.branches.filter((branch) => app.membership.some((item) => item.branchId === branch.id && item.role === role));
  const ops = branch ? getOps(branch) : undefined;
  const pending = role === "owner" || role === "staff" ? ops?.bookings.filter((item) => item.status === "requested").length ?? 0 : 0;
  const unread = ops?.messages.filter((item) => !item.readBy.includes(role)).length ?? 0;
  const term = query.trim().toLowerCase();
  const destinations = roleNav[role].filter((item) =>
    [titleFor(item), t(titleFor(item))].some((title) => title.toLowerCase().includes(term)));
  const matchingOrders = branch && term && (role === "owner" || role === "staff")
    ? branch.loads.filter((load) => load.customerName.toLowerCase().includes(term) || String(load.number) === term).slice(0, 5)
    : [];

  function render() {
    if (!ready) return <Section title={t("Loading workspace")}><div className="work-skeleton" aria-label={t("Loading workspace")} /></Section>;
    if (error) return <p role="alert" className="work-error">{t(error)}</p>;
    if (role === "admin") return <AdminDesk state={state} section={section} />;
    if (section === "profile") return <Account state={state} role={role} />;
    if (role === "owner" && section === "more") return <OwnerMore state={state} branch={branch} />;
    if (role === "owner" && section === "billing") return <Billing business={business} />;
    if (role === "owner" && !branch) return <>
      <BranchPicker key={app.activeBusinessId ?? "original"} state={state} role="owner" automatic={section === "home"} />
      <div className="work-actions"><Link href={route("owner", "more")} className="work-button secondary">{t("Business workspaces")}</Link></div>
    </>;
    if (role !== "owner" && (!branch || section === "shops")) return <BranchPicker state={state} role={role} />;
    if (!branch) return <Empty>{t("Select a branch to continue.")}</Empty>;
    const customerLoads = branch.loads.filter((load) => getOps(branch).bookings.some((booking) => booking.loadId === load.id));
    switch (section) {
      case "home": return <Dashboard branch={branch} role={role} state={state} />;
      case "orders": return <Orders key={branch.id} branch={branch} role={role} loads={role === "client" ? customerLoads : branch.loads} />;
      case "machines": return <Machines branch={branch} role={role} />;
      case "reports": return <Reports state={state} branch={branch} />;
      case "book":
      case "bookings": return <Bookings key={branch.id} branch={branch} role={role} />;
      case "inbox": return <Inbox key={branch.id} branch={branch} role={role} />;
      case "customers":
      case "pricing": return <Catalog branch={branch} role={role} pricing={section === "pricing"} />;
      case "team": return <Team branch={branch} />;
      case "inventory": return <Inventory branch={branch} />;
      case "finance": return <Finance branch={branch} role={role} />;
      case "settings": return <Settings branch={branch} state={state} />;
      case "scan": return <ClaimLookup branch={branch} role={role} />;
      case "tasks": return role === "attendant" ? <Orders branch={branch} role={role} loads={branch.loads.filter(isActiveLoad)} /> : <Deliveries branch={branch} section={section} />;
      case "history": return <Orders branch={branch} role={role} loads={branch.loads.filter((load) => !isActiveLoad(load))} />;
      case "map":
      case "cash": return <Deliveries branch={branch} section={section} />;
      default: return <>
        <Section title={t("Branch selection")}><BranchPicker state={state} role={role} /></Section>
        <Section title={t("Staff tools")}><Rows rows={["customers", "finance", "inbox", "profile"].map((item) => ({
          name: t(titleFor(item)), actions: <Link href={route(role, item)} className="work-button secondary">{t("Open")}</Link>,
        }))} /></Section>
      </>;
    }
  }

  return <div className="app-shell">
    <aside className={"work-sidebar" + (nav ? " is-open" : "")}>
      <Link className="work-brand" href={route(role)}>
        <Image src="/laundly-mark.webp" width={36} height={36} alt="" unoptimized />
        <span>LabaPilot<small>{t("WORKSPACE")}</small></span>
      </Link>
      <div className="work-sidebar-scope">
        <span>{t(roleLabels[role])}</span><strong>{business?.name ?? branch?.name ?? t("Local preview")}</strong>
      </div>
      <nav aria-label={t("Workspace navigation")}>
        {roleNav[role].map((item) => <Link href={route(role, item)} key={item} aria-current={item === section ? "page" : undefined}
          onClick={() => setNav(false)}>
          <HugeiconsIcon strokeWidth={1.8} size={20} icon={icons[item as keyof typeof icons] ?? MoreHorizontalIcon} />
          {t(titleFor(item))}
        </Link>)}
      </nav>
    </aside>
    <div className="work-main">
      <header className="work-toolbar">
        <button className="work-button secondary work-menu-toggle" aria-expanded={nav} onClick={() => setNav(!nav)}>{t("Menu")}</button>
        <label className="work-search">
          <span className="sr-only">{t("Search workspace")}</span>
          <input placeholder={t("Search destinations")} value={query} onChange={(event) => setQuery(event.target.value)} />
          {query.trim() && <span className="work-popover work-results">
            {destinations.map((item) => <Link href={route(role, item)} key={item} onClick={() => setQuery("")}>{t(titleFor(item))}</Link>)}
            {matchingOrders.map((load) => <Link key={load.id} href={route(role, "orders") + "#order-" + load.id}
              onClick={() => setQuery("")}>{t("Load #")}{load.number} · {load.customerName}</Link>)}
            {!destinations.length && !matchingOrders.length && <span>{t("No matches")}</span>}
          </span>}
        </label>
        <label className="work-select"><span className="sr-only">{t("Preview role")}</span>
          <select value={role} onChange={(event) => router.push(route(event.target.value as WebRole))}>
            {Object.entries(roleLabels).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
          </select>
        </label>
        {role !== "admin" && branchList.length > 0 && <label className="work-select"><span className="sr-only">{t("Switch branch")}</span>
          <select value={branch?.id ?? ""} onChange={(event) => {
            const id = event.target.value;
            setChangeError(commit(role === "owner" ? { type: "branch.select", id } : { type: "workspace.select", branchId: id, role }) ?? "");
          }}><option value="" disabled>{t("Select branch")}</option>
            {branchList.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>}
        <div className="work-dropdown">
          <button className="work-button secondary" aria-expanded={notifications} onClick={() => { setNotifications(!notifications); setAccount(false); }}>{t("Notifications")}{pending + unread > 0 ? " (" + (pending + unread) + ")" : ""}
          </button>
          {notifications && <section className="work-popover" aria-label={t("Notifications")}>
            {pending > 0 && <Link href={route(role, role === "owner" ? "bookings" : "home")} onClick={() => setNotifications(false)}>{pending}{" "}{t("booking requests")}</Link>}
            {unread > 0 && role !== "admin" && roleNav[role].includes("inbox") && <Link href={route(role, "inbox")} onClick={() => setNotifications(false)}>{unread}{" "}{t("unread messages")}</Link>}
            {app.platformNotice && <p>{app.platformNotice}</p>}
            {!pending && !unread && !app.platformNotice && <p>{t("You’re all caught up.")}</p>}
          </section>}
        </div>
        <div className="work-dropdown">
          <button className="work-button secondary" aria-expanded={account} onClick={() => { setAccount(!account); setNotifications(false); }}>{t("Account")}</button>
          {account && <div className="work-popover">
            {role !== "admin" && <Link href={route(role, "profile")} onClick={() => setAccount(false)}>{t("Profile")}</Link>}
            {role === "owner" && <Link href={route(role, "more")} onClick={() => setAccount(false)}>{t("Switch workspace")}</Link>}
            <Link href="/">{t("Exit preview")}</Link>
          </div>}
        </div>
      </header>
      <div className="work-content">
        <nav aria-label={t("Breadcrumb")} className="work-crumb">
          <Link href={route(role)}>{t(roleLabels[role])}</Link><span aria-hidden="true">/</span><span aria-current="page">{t(titleFor(section))}</span>
        </nav>
        <div className="work-heading">
          <div><p>{t("LABAPILOT WORKSPACE")}</p><h1>{t(titleFor(section))}</h1></div>
          <span className="work-badge">{online ? t("Local preview") : t("Offline · local data")}</span>
        </div>
        {changeError && <p role="alert" className="work-error">{changeError}</p>}
        <div className="work-stack" key={role + section + (branch?.id ?? "")}>{render()}</div>
      </div>
    </div>
  </div>;
}

"use client";

import { useSyncExternalStore } from "react";
import { applyOwnerCommand, initialOwnerState, ownerStateSchema, type OwnerCommand, type OwnerState } from "./domain/model";
import { applyWorkspaceCommand, type WorkspaceCommand } from "./domain/workspace";

export type DemoCommand = WorkspaceCommand | OwnerCommand;
type Snapshot = { state: OwnerState; ready: boolean; error: string };
const key = "labapilot.workspace.preview.v1";
const initial: Snapshot = { state: initialOwnerState, ready: false, error: "" };
const listeners = new Set<() => void>();
let snapshot = initial;

function read(): Snapshot {
  try {
    const value = localStorage.getItem(key);
    return { state: value ? ownerStateSchema.parse(JSON.parse(value)) : initialOwnerState, ready: true, error: "" };
  } catch {
    return { state: initialOwnerState, ready: true, error: "The saved preview could not be read. Your data has not been changed." };
  }
}

function publish(next: Snapshot) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!snapshot.ready) publish(read());
  const onStorage = (event: StorageEvent) => { if (event.key === key || event.key === null) publish(read()); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
}
function isWorkspace(command: DemoCommand): command is WorkspaceCommand {
  return command.type.startsWith("workspace.");
}

function save(update: (state: OwnerState) => OwnerState) {
  const latest = read();
  if (latest.error) { publish(latest); return latest.error; }
  try {
    const state = update(latest.state);
    localStorage.setItem(key, JSON.stringify(state));
    publish({ state, ready: true, error: "" });
    return undefined;
  } catch (reason) {
    return reason instanceof Error ? reason.message : "The change could not be saved.";
  }
}

function apply(state: OwnerState, command: DemoCommand, id: string, at: string) {
  return isWorkspace(command) ? applyWorkspaceCommand(state, command, id, at) : applyOwnerCommand(state, command, id, at);
}

export function commit(command: DemoCommand) {
  return save((state) => apply(state, command, crypto.randomUUID(), new Date().toISOString()));
}

export function seedPreview() {
  return save((state) => {
    if (state.branches.length || state.workspace?.businesses.length) throw new Error("This preview already has records.");
    const now = new Date().toISOString();
    let next = state;
    const run = (command: DemoCommand, id: string) => { next = apply(next, command, id, now); };
    run({ type: "workspace.business", name: "Harbor Laundry Co.", contact: "Makati, Metro Manila", logoUrl: "" }, "harbor-laundry");
    run({ type: "branch.add", name: "Makati Central", address: "Makati, Metro Manila" }, "makati-central");
    run({ type: "service.save", name: "Wash, dry and fold", price: "180", unit: "load" }, "wash-fold");
    run({ type: "service.save", name: "Express laundry", price: "260", unit: "load" }, "express");
    run({ type: "customer.save", name: "Preview customer", phone: "", notes: "Fragrance-free wash" }, "preview-customer");
    run({ type: "machine.add", name: "Washer 01", capacity: 8, kind: "washer" }, "washer-01");
    run({ type: "machine.add", name: "Dryer 01", capacity: 10, kind: "dryer" }, "dryer-01");
    run({ type: "load.add", customerId: "preview-customer", serviceId: "wash-fold", detailed: true }, "sample-load");
    run({ type: "load.payment", id: "sample-load", cents: 10000, method: "GCash" }, "sample-payment");
    run({ type: "load.advance", id: "sample-load" }, "sample-progress");
    run({ type: "workspace.branch", role: "owner", branchId: "makati-central", action: {
      type: "staff.add", name: "Preview rider", role: "rider",
    } }, "preview-rider");
    run({ type: "workspace.billing", id: "harbor-laundry", plan: "starter", cycle: "monthly" }, "sample-plan");
    for (const role of ["staff", "attendant"] as const) {
      run({ type: "workspace.branch", role: "owner", branchId: "makati-central", action: {
        type: "staff.add", name: "Preview " + role, role,
      } }, "preview-" + role);
    }
    for (const role of ["client", "staff", "attendant", "rider"] as const) {
      const suffix = role === "client" ? "" : "-PREVIEW-" + role.toUpperCase();
      run({ type: "workspace.join", role, code: role.toUpperCase() + "-MAKATI-CENTRAL" + suffix }, "sample-membership");
    }
    run({ type: "workspace.branch", role: "client", branchId: "makati-central", action: {
      type: "booking.add", name: "Preview customer", serviceId: "express", schedule: new Date(Date.now() + 86400000).toISOString(),
      address: "Makati, Metro Manila", mode: "pickup", notes: "Meet at the lobby.",
    } }, "sample-booking");
    return next;
  });
}

export function useDemo() {
  return useSyncExternalStore(subscribe, () => snapshot, () => initial);
}

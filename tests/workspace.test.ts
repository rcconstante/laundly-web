import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { applyOwnerCommand, balanceFor, getSales, initialOwnerState, ownerStateSchema, remainingSeconds,
  type OwnerCommand, type OwnerState } from "../src/features/workspace/domain/model";
import { applyWorkspaceCommand, demoTeamCode, getOps, getWorkspace, inviteCode, selectedBranch, type WorkspaceCommand } from "../src/features/workspace/domain/workspace";
import { displayLanguage, moneyFormatter, preferenceDefaults, toMinorAmount } from "../src/features/workspace/domain/regional";
import { translate } from "../src/shared/i18n/messages";

const time = "2027-01-15T04:00:00Z";
const add = (state: OwnerState, command: OwnerCommand, id = "event") => applyOwnerCommand(state, command, id, time);
const operate = (state: OwnerState, command: WorkspaceCommand, id = "operation") => applyWorkspaceCommand(state, command, id, time);

function initial() {
  const branch = add(initialOwnerState, { type: "branch.add", name: "Makati", address: "" }, "branch-1");
  return add(branch, { type: "service.save", name: "Wash", price: "50", unit: "kg", minimum: 2 }, "wash");
}

test("legacy storage still loads and standard stages and full payment still work", () => {
  const legacy = ownerStateSchema.parse({
    activeBranchId: "branch-1", branches: [{ id: "branch-1", name: "Legacy", address: "", customers: [], services: [], machines: [],
      loads: [{ id: "legacy", number: 1, customerId: "client", customerName: "Existing", serviceName: "Wash", amount: 10000,
        createdAt: time, status: "washing", paidAt: time }] }],
  });
  assert.equal(getSales(legacy.branches[0].loads, new Date(time)).today, 10000);
  const next = add(legacy, { type: "load.advance", id: "legacy" });
  assert.equal(next.branches[0].loads[0].status, "ready");
  assert.equal(balanceFor(next.branches[0].loads[0]), 0);
});

test("new loads apply minimum quantity, discounts, split payments, and balanced refunds", () => {
  let state = add(initial(), { type: "customer.save", name: "Jamie", phone: "" }, "jamie");
  state = add(state, { type: "load.add", customerId: "jamie", serviceId: "wash", quantity: 1,
    discount: 500, extra: 1000, detailed: true }, "order");
  assert.equal(state.branches[0].loads[0].amount, 10500);
  state = add(state, { type: "load.payment", id: "order", cents: 3000, method: "GCash" });
  state = add(state, { type: "load.payment", id: "order", cents: 7500, method: "Cash" });
  assert.equal(balanceFor(state.branches[0].loads[0]), 0);
  assert.throws(() => add(state, { type: "load.refund", id: "order", cents: 15000, method: "Cash" }));
  state = add(state, { type: "load.refund", id: "order", cents: 1000, method: "Cash" });
  assert.equal(getSales(state.branches[0].loads, new Date(time)).today, 9500);
  assert.equal(balanceFor(state.branches[0].loads[0]), 1000);
  assert.throws(() => add(state, { type: "load.cancel", id: "order" }), /Refund/);
  state = add(add(state, { type: "load.advance", id: "order" }), { type: "load.advance", id: "order" });
  assert.equal(state.branches[0].loads[0].status, "drying");
  assert.equal(state.branches[0].loads[0].history?.length, 3);
});

test("branch pricing and customers remain isolated; plan limits apply within a business", () => {
  const first = initial();
  const second = add(first, { type: "branch.add", name: "Cebu", address: "" }, "branch-2");
  assert.equal(second.branches[1].services.length, 0);
  let business = operate(second, { type: "workspace.business", name: "Metro Laundry", contact: "", logoUrl: "" }, "tenant");
  assert.equal(business.activeBranchId, null);
  business = add(business, { type: "branch.add", name: "Metro", address: "" }, "metro");
  assert.throws(() => add(business, { type: "branch.add", name: "Other", address: "" }, "other"), /branch limit/);
  assert.throws(() => operate(business, { type: "workspace.ownerAction", role: "owner", branchId: "branch-1",
    action: { type: "customer.save", name: "Wrong workspace", phone: "" } }), /Switch to this business/);
  const restored = operate(business, { type: "workspace.activate", id: "" });
  assert.equal(restored.activeBranchId, "branch-1");
});

test("booking acceptance creates a linked load and the assigned rider can complete it", () => {
  let state = initial();
  const submit = (role: "client" | "owner" | "rider", action: Extract<WorkspaceCommand, { type: "workspace.branch" }>["action"], id?: string) => {
    state = operate(state, { type: "workspace.branch", role, branchId: "branch-1", action }, id);
  };
  assert.throws(() => submit("client", { type: "message.send", body: "Hello" }), /Join/);
  state = operate(state, { type: "workspace.join", role: "client", code: inviteCode(state.branches[0], "client") });
  submit("client", { type: "booking.add", name: "Taylor", serviceId: "wash", schedule: time, address: "123 Main Street", mode: "pickup", notes: "" }, "booking");
  assert.throws(() => submit("client", { type: "booking.status", id: "booking", status: "accepted" }), /cannot/);
  submit("owner", { type: "booking.status", id: "booking", status: "accepted" }, "accept");
  const booking = getOps(state.branches[0]).bookings[0];
  assert.equal(booking.loadId, state.branches[0].loads[0].id);
  submit("client", { type: "booking.reschedule", id: booking.id, schedule: "2027-01-15T14:00:00Z", address: booking.address });
  assert.equal(getOps(state.branches[0]).bookings[0].status, "accepted");
  assert.equal(state.branches[0].loads.length, 1);
  for (const id of ["rider-1", "rider-2"]) submit("owner", { type: "staff.add", role: "rider", name: id }, id);
  submit("owner", { type: "delivery.assign", bookingId: "booking", riderId: "rider-1", cod: 5000 }, "delivery");
  state = operate(state, { type: "workspace.join", role: "rider", code: inviteCode(state.branches[0], "rider", "rider-2") });
  assert.throws(() => submit("rider", { type: "delivery.advance", id: "delivery", status: "accepted" }), /another rider/);
  const riderCode = inviteCode(state.branches[0], "rider", "rider-1");
  state = operate(state, { type: "workspace.join", role: "rider", code: riderCode });
  submit("rider", { type: "delivery.advance", id: "delivery", status: "accepted" });
  submit("rider", { type: "delivery.advance", id: "delivery", status: "picked up" });
  submit("rider", { type: "delivery.advance", id: "delivery", status: "delivered", proof: "Signed at lobby" });
  submit("rider", { type: "delivery.cash", id: "delivery", amount: 5000 });
  assert.equal(balanceFor(state.branches[0].loads[0]), 5000);
  submit("owner", { type: "delivery.remit", id: "delivery" });
  assert.equal(getOps(state.branches[0]).deliveries[0].remitted, true);
  assert.equal(balanceFor(state.branches[0].loads[0]), 0);
  assert.throws(() => submit("owner", { type: "delivery.remit", id: "delivery" }), /no pending cash/);
  submit("owner", { type: "staff.toggle", id: "rider-1" });
  assert.equal(selectedBranch(state, "rider"), undefined);
  assert.throws(() => operate(state, { type: "workspace.join", role: "rider", code: riderCode }));
  assert.deepEqual(ownerStateSchema.parse(JSON.parse(JSON.stringify(state))), JSON.parse(JSON.stringify(state)));
});

test("machine clocks pause, stock cannot overdraw, and cashier shifts compute variance", () => {
  let state = add(initial(), { type: "machine.add", name: "Washer 01", kind: "washer", capacity: 7 }, "washer");
  state = add(state, { type: "machine.timer", id: "washer", action: "start", minutes: 1 });
  assert.equal(remainingSeconds(state.branches[0].machines[0], new Date("2027-01-15T04:00:31Z")), 29);
  state = applyOwnerCommand(state, { type: "machine.timer", id: "washer", action: "pause" }, "pause", "2027-01-15T04:00:31Z");
  assert.equal(remainingSeconds(state.branches[0].machines[0], new Date("2027-01-15T04:05:00Z")), 29);
  const run = (action: Extract<WorkspaceCommand, { type: "workspace.branch" }>["action"], id?: string) => {
    state = operate(state, { type: "workspace.branch", role: "owner", branchId: "branch-1", action }, id);
  };
  run({ type: "stock.add", name: "Detergent", onHand: 3, minimum: 1, supplier: "Local supplier" }, "detergent");
  assert.throws(() => run({ type: "stock.adjust", id: "detergent", change: -4, note: "Load" }));
  run({ type: "stock.adjust", id: "detergent", change: -2, note: "Load" });
  assert.equal(getOps(state.branches[0]).stock[0].onHand, 1);
  run({ type: "shift.open", opening: 10000 }, "shift");
  run({ type: "shift.close", closing: 9000 }, "close");
  assert.equal(getOps(state.branches[0]).shifts[0].expected, 10000);
});

test("portable workspace files are in sync when the mobile repository is available", () => {
  const mobile = resolve("../mobile/src/entities/owner");
  if (!existsSync(mobile)) return;
  for (const name of ["model.ts", "workspace.ts", "workspaceSchema.ts", "ports.ts", "regional.ts"]) {
    const web = resolve("src/features/workspace/domain", name);
    assert.equal(readFileSync(web, "utf8").replaceAll("\r\n", "\n"),
      readFileSync(resolve(mobile, name), "utf8").replaceAll("\r\n", "\n"), name);
  }
});

test("first-login joins the selected demo team without changing existing owner records", () => {
  const state = initial();
  const preferences = preferenceDefaults("en-AU");
  assert.throws(() => operate(state, { type: "workspace.onboard", role: "staff", code: "INVALID", preferences }), /invitation code/);
  assert.equal(getWorkspace(state).onboarded, undefined);
  const joined = operate(state, { type: "workspace.onboard", role: "staff", code: demoTeamCode.toLowerCase(), preferences });
  const demo = selectedBranch(joined, "staff");
  assert.equal(demo?.name, "Demo Laundry");
  assert.equal(demo?.region?.currency, "AUD");
  assert.equal(joined.activeBranchId, state.activeBranchId);
  assert.deepEqual(joined.branches[0], state.branches[0]);
  assert.deepEqual(getWorkspace(joined).onboarded, ["staff"]);
  const rider = operate(joined, { type: "workspace.onboard", role: "rider", code: demoTeamCode, preferences });
  assert.equal(rider.branches.length, 2);
  assert.equal(selectedBranch(rider, "rider")?.id, demo?.id);
  assert.deepEqual(getWorkspace(rider).onboarded, ["staff", "rider"]);
  const persisted = ownerStateSchema.parse(JSON.parse(JSON.stringify(rider)));
  assert.deepEqual(getWorkspace(persisted).preferences, preferences);
  assert.equal(selectedBranch(persisted, "rider")?.id, demo?.id);
});

test("first-login can accept a private invite, while empty-code onboarding leaves branches untouched", () => {
  const preferences = preferenceDefaults("fil-PH");
  let state = initial();
  state = operate(state, { type: "workspace.branch", role: "owner", branchId: "branch-1",
    action: { type: "staff.add", role: "attendant", name: "Attendant" } }, "worker");
  state = operate(state, { type: "workspace.onboard", role: "attendant",
    code: inviteCode(state.branches[0], "attendant", "worker"), preferences });
  assert.equal(selectedBranch(state, "attendant")?.id, "branch-1");
  const skipped = operate(state, { type: "workspace.onboard", role: "owner", code: "", preferences });
  assert.deepEqual(skipped.branches, state.branches);
  assert.deepEqual(getWorkspace(skipped).onboarded, ["attendant", "owner"]);
});

test("locale defaults resolve region and language, while branch currency preserves money across preference changes", () => {
  const gb = preferenceDefaults("en-GB");
  const philippines = preferenceDefaults("en", "PH", "PHP");
  assert.deepEqual(gb, { country: "GB", currency: "GBP", language: "auto" });
  assert.equal(philippines.currency, "PHP");
  assert.equal(preferenceDefaults("en").country, "PH");
  assert.equal(displayLanguage("auto", "tl-PH", ["en", "fil"]), "fil");
  assert.equal(displayLanguage("auto", "en-PH", ["en", "fil"]), "en");
  assert.equal(moneyFormatter("GBP", "en-GB")(123), "£1.23");
  assert.equal(toMinorAmount(" 1,23 "), 123);
  assert.ok(Number.isNaN(toMinorAmount("1,234")));
  assert.ok(Number.isNaN(toMinorAmount("2e2")));
  let state = operate(initialOwnerState, { type: "workspace.preferences", preferences: gb });
  state = add(state, { type: "branch.add", name: "London", address: "" }, "london");
  state = operate(state, { type: "workspace.preferences", preferences: philippines });
  state = add(state, { type: "branch.add", name: "Second branch", address: "" }, "second");
  assert.deepEqual(state.branches.map((branch) => branch.region?.currency), ["GBP", "GBP"]);
  state = operate(state, { type: "workspace.business", name: "New Shop", contact: "", logoUrl: "" }, "new-shop");
  state = add(state, { type: "branch.add", name: "Manila", address: "" }, "manila");
  assert.equal(state.branches[2].region?.currency, "PHP");
  assert.equal(translate("fil", "Team code"), "Code ng team");
  assert.equal(translate("fil", "Price in {currency}", { currency: "USD" }), "Presyo sa USD");
  assert.equal(translate("fil", "Untranslated demo message"), "Untranslated demo message");
});

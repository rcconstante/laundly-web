import { applyOwnerCommand, balanceFor, paymentsFor, type Branch, type OwnerCommand, type OwnerState } from './model';
import { paymentMethods, plansDetails, staffRoles, type WorkspaceRole, type BranchRole, type BranchOps, type Booking, type Business, type Delivery, type WorkspaceData } from './workspaceSchema';
import { preferencesSchema, type Preferences } from './regional';

export * from './workspaceSchema';
export const demoTeamCode = 'LABAPILOT-DEMO';
const demoBranchId = 'labapilot-demo-branch';
const demoBusinessId = 'labapilot-demo-business';

const emptyOps: BranchOps = {
  hours: '', contact: '', receiptNote: '', deliveryFee: 0, bookings: [], deliveries: [], messages: [],
  announcements: [], staff: [], stock: [], stockLog: [], expenses: [], shifts: [], machineNotes: [], incidents: [], activity: [],
};
const emptyWorkspace: WorkspaceData = { businesses: [], membership: [], selection: {}, riderAvailable: true, tickets: [], platformNotice: '' };

export const getOps = (branch: Branch) => branch.operations ?? emptyOps;
export const getWorkspace = (state: OwnerState) => state.workspace ?? emptyWorkspace;
export function memberFor(state: OwnerState, branch: Branch, role: BranchRole) {
  const membership = getWorkspace(state).membership.find((item) => item.role === role && item.branchId === branch.id);
  if (role === 'client') return membership;
  return membership && getOps(branch).staff.some((item) =>
    item.id === membership.staffId && item.active && item.role === role) ? membership : undefined;
}
export function selectedBranch(state: OwnerState, role: WorkspaceRole) {
  const selected = role === 'owner' ? state.activeBranchId : getWorkspace(state).selection[role];
  const branch = state.branches.find((item) => item.id === selected);
  if (!branch) return;
  if (getWorkspace(state).businesses.some((business) => business.id === branch.businessId && business.suspended)) return;
  return role === 'owner' || memberFor(state, branch, role) ? branch : undefined;
}
export function inviteCode(branch: Branch, role: BranchRole, staffId?: string) {
  return [role, branch.id, staffId].filter(Boolean).join('-').toUpperCase();
}
export function claimCode(branch: Branch, loadId: string) {
  return branch.id + '.' + loadId;
}

export type BranchAction =
  | { type: 'branch.settings'; hours: string; contact: string; receiptNote: string; deliveryFee: number; paymentMethods: (typeof paymentMethods)[number][] }
  | { type: 'booking.add'; name: string; serviceId: string; schedule: string; address: string; notes: string; mode: Booking['mode'] }
  | { type: 'booking.status'; id: string; status: Exclude<Booking['status'], 'requested'> }
  | { type: 'booking.reschedule'; id: string; schedule: string; address: string }
  | { type: 'delivery.assign'; bookingId: string; riderId: string; cod: number }
  | { type: 'delivery.advance'; id: string; status: Delivery['status']; proof?: string; photo?: string }
  | { type: 'delivery.cash'; id: string; amount: number }
  | { type: 'delivery.remit'; id: string }
  | { type: 'message.send'; body: string; orderId?: string; photo?: string }
  | { type: 'message.read' }
  | { type: 'announcement.add'; body: string }
  | { type: 'staff.add'; name: string; role: (typeof staffRoles)[number] }
  | { type: 'staff.toggle'; id: string }
  | { type: 'stock.add'; name: string; onHand: number; minimum: number; supplier: string }
  | { type: 'stock.adjust'; id: string; change: number; note: string }
  | { type: 'expense.add'; label: string; category: string; amount: number }
  | { type: 'shift.open'; opening: number }
  | { type: 'shift.close'; closing: number }
  | { type: 'machine.note'; machineId: string; note: string }
  | { type: 'incident.add'; loadId: string; note: string; photo?: string };

export type WorkspaceCommand =
  | { type: 'workspace.join'; role: BranchRole; code: string }
  | { type: 'workspace.onboard'; role: WorkspaceRole; code: string; preferences: Preferences }
  | { type: 'workspace.preferences'; preferences: Preferences }
  | { type: 'workspace.select'; role: BranchRole; branchId: string }
  | { type: 'workspace.business'; name: string; contact: string; logoUrl: string; id?: string }
  | { type: 'workspace.activate'; id: string }
  | { type: 'workspace.billing'; id: string; plan: Business['billing']; cycle: Business['billingCycle'] }
  | { type: 'workspace.businessStatus'; id: string; field: 'suspended' | 'verified' }
  | { type: 'workspace.staffStatus'; branchId: string; staffId: string }
  | { type: 'workspace.availability'; available: boolean }
  | { type: 'workspace.address'; address: string; remove?: boolean }
  | { type: 'workspace.ticket'; subject: string }
  | { type: 'workspace.resolve'; id: string }
  | { type: 'workspace.notice'; text: string }
  | { type: 'workspace.branch'; role: WorkspaceRole; branchId: string; action: BranchAction }
  | { type: 'workspace.ownerAction'; role: WorkspaceRole; branchId: string; action: OwnerCommand };

function requireText(text: string, label: string, minimum = 1, maximum = 500) {
  const value = text.trim();
  if (value.length < minimum || value.length > maximum) throw new Error(`${label} must contain ${minimum}–${maximum} characters.`);
  return value;
}

function amount(value: number, allowZero = true) {
  if (!Number.isSafeInteger(value) || value < (allowZero ? 0 : 1)) throw new Error('Enter a valid amount.');
  return value;
}

function find<T extends { id: string }>(records: T[], targetId: string) {
  const item = records.find((entry) => entry.id === targetId);
  if (!item) throw new Error('That record is no longer available.');
  return item;
}

function change<T extends { id: string }>(records: T[], key: string, patch: (item: T) => T) {
  find(records, key);
  return records.map((item) => item.id === key ? patch(item) : item);
}

const permittedActions: Record<BranchRole, readonly BranchAction['type'][]> = {
  client: ['booking.add', 'booking.status', 'booking.reschedule', 'message.send', 'message.read'],
  staff: ['booking.status', 'booking.reschedule', 'message.send', 'message.read', 'shift.open', 'shift.close'],
  attendant: ['machine.note', 'incident.add'],
  rider: ['delivery.advance', 'delivery.cash'],
};
const transitions: Record<Delivery['status'], readonly Delivery['status'][]> = {
  assigned: ['accepted', 'failed'], accepted: ['picked up', 'failed'], 'picked up': ['delivered', 'failed'], delivered: [], failed: [],
};

function applyBranchAction(branch: Branch, action: BranchAction, role: WorkspaceRole, id: string, at: string): Branch {
  const ops = getOps(branch);
  const update = (patch: Partial<BranchOps>): Branch => ({ ...branch, operations: {
    ...ops, ...patch, activity: action.type === 'message.read' ? ops.activity :
      [{ id, at, description: action.type.replace('.', ' · ') }, ...ops.activity].slice(0, 200),
  } });
  const entry = { id, at };

  switch (action.type) {
    case 'branch.settings': return update({ hours: action.hours.trim(), contact: action.contact.trim(),
      receiptNote: action.receiptNote.trim(), deliveryFee: amount(action.deliveryFee), paymentMethods: action.paymentMethods });
    case 'booking.add': {
      const service = find(branch.services, action.serviceId);
      if (service.enabled === false) throw new Error('This service is currently unavailable.');
      const name = requireText(action.name, 'Name', 2, 80);
      const address = requireText(action.address, 'Address', 5, 240);
      const schedule = requireText(action.schedule, 'Date and time', 10, 80);
      if (!Number.isFinite(Date.parse(schedule))) throw new Error('Enter a valid date and time.');
      return update({ bookings: [{ ...entry, name, serviceId: service.id, service: service.name,
        amount: service.price + ops.deliveryFee, schedule, address, notes: action.notes.trim(), mode: action.mode, status: 'requested' }, ...ops.bookings] });
    }
    case 'booking.status': {
      const booking = find(ops.bookings, action.id);
      const assigned = ops.deliveries.some((delivery) => delivery.bookingId === booking.id && delivery.status !== 'failed');
      const load = branch.loads.find((item) => item.id === booking.loadId);
      const valid = booking.status === 'requested' ||
        (booking.status === 'accepted' && action.status === 'cancelled' && (!load || (load.status === 'received' && !paymentsFor(load).length)));
      if (!valid || assigned || (role === 'client' && action.status !== 'cancelled')) throw new Error('This booking cannot change to that state.');
      let next = update({ bookings: change(ops.bookings, action.id, (item) => ({ ...item, status: action.status })) });
      if (action.status === 'accepted' && !load) {
        const customer = branch.customers.find((item) => item.name.toLowerCase() === booking.name.toLowerCase()) ??
          { id: id + '-customer', name: booking.name, phone: '' };
        const loadId = id + '-load';
        next = {
          ...next,
          customers: branch.customers.some((item) => item.id === customer.id) ? branch.customers : [...branch.customers, customer],
          loads: [{
            id: loadId, number: Math.max(0, ...branch.loads.map((item) => item.number)) + 1,
            customerId: customer.id, customerName: customer.name, serviceId: booking.serviceId, serviceName: booking.service,
            amount: booking.amount, mode: booking.mode, notes: booking.notes, status: 'received', createdAt: at,
            paidAt: null, detailed: true, history: [{ status: 'received', at }],
          }, ...branch.loads],
          operations: { ...getOps(next), bookings: change(getOps(next).bookings, action.id, (item) => ({ ...item, loadId })) },
        };
      }
      if (action.status === 'cancelled' && load) {
        next = { ...next, loads: change(next.loads, load.id, (item) => ({
          ...item, status: 'cancelled', history: [...(item.history ?? []), { status: 'cancelled', at }],
        })) };
      }
      return next;
    }
    case 'booking.reschedule': return update({ bookings: change(ops.bookings, action.id, (booking) => {
      const assigned = ops.deliveries.some((delivery) => delivery.bookingId === booking.id && delivery.status !== 'failed');
      if (!['requested', 'accepted'].includes(booking.status) || assigned) throw new Error('This booking can no longer be rescheduled.');
      if (!Number.isFinite(Date.parse(action.schedule))) throw new Error('Enter a valid date and time.');
      return { ...booking, schedule: action.schedule, address: requireText(action.address, 'Address', 5, 240) };
    }) });
    case 'delivery.assign': {
      const booking = find(ops.bookings, action.bookingId);
      const rider = find(ops.staff, action.riderId);
      const load = branch.loads.find((item) => item.id === booking.loadId);
      const cod = amount(action.cod);
      if (booking.status !== 'accepted' || !rider.active || rider.role !== 'rider' ||
        ops.deliveries.some((delivery) => delivery.bookingId === booking.id && delivery.status !== 'failed')) throw new Error('Choose an accepted booking and an available rider.');
      if (!load || load.status === 'cancelled') throw new Error('The linked order is unavailable.');
      if (cod > balanceFor(load)) throw new Error('Cash to collect exceeds the outstanding balance.');
      return update({ deliveries: [{ ...entry, bookingId: booking.id, riderId: rider.id, status: 'assigned',
        cod, collected: 0, remitted: false, proof: '' }, ...ops.deliveries] });
    }
    case 'delivery.advance': return update({ deliveries: change(ops.deliveries, action.id, (delivery) => {
      if (!transitions[delivery.status].includes(action.status)) throw new Error('This delivery cannot change to that state.');
      const proof = (action.status === 'failed' || action.status === 'delivered') ?
        requireText(action.proof ?? '', action.status === 'failed' ? 'Failure reason' : 'Delivery confirmation', 3) : '';
      return { ...delivery, status: action.status, proof, photo: action.photo ?? delivery.photo };
    }) });
    case 'delivery.cash': return update({ deliveries: change(ops.deliveries, action.id, (delivery) => {
      if (delivery.remitted || delivery.status !== 'delivered' || !delivery.cod) throw new Error('Cash can only be recorded for delivered COD tasks.');
      return { ...delivery, collected: amount(action.amount) };
    }) });
    case 'delivery.remit': {
      const delivery = find(ops.deliveries, action.id);
      if (!delivery.collected || delivery.remitted) throw new Error('There is no pending cash to remit.');
      const booking = find(ops.bookings, delivery.bookingId);
      const load = branch.loads.find((item) => item.id === booking.loadId);
      const applied = load ? Math.min(delivery.collected, balanceFor(load)) : 0;
      const next = update({ deliveries: change(ops.deliveries, action.id, (item) => ({ ...item, remitted: true })) });
      if (!load || applied === 0) return next;
      return applyOwnerCommand({ branches: [next], activeBranchId: branch.id },
        { type: 'load.payment', id: load.id, cents: applied, method: 'Cash' }, id, at).branches[0];
    }
    case 'message.send': {
      if (action.orderId) find(branch.loads, action.orderId);
      return update({ messages: [...ops.messages, { ...entry, role, body: action.photo && !action.body.trim() ? '' : requireText(action.body, 'Message'), photo: action.photo, orderId: action.orderId, readBy: [role] }] });
    }
    case 'message.read': return update({ messages: ops.messages.map((message) => message.readBy.includes(role) ? message : { ...message, readBy: [...message.readBy, role] }) });
    case 'announcement.add': return update({ announcements: [{ ...entry, body: requireText(action.body, 'Announcement') }, ...ops.announcements] });
    case 'staff.add': return update({ staff: [...ops.staff, { id, name: requireText(action.name, 'Name', 2, 80), role: action.role, active: true }] });
    case 'staff.toggle': return update({ staff: change(ops.staff, action.id, (staff) => ({ ...staff, active: !staff.active })) });
    case 'stock.add': {
      if (![action.onHand, action.minimum].every((value) => Number.isFinite(value) && value >= 0)) throw new Error('Stock must be zero or more.');
      return update({ stock: [...ops.stock, { id, name: requireText(action.name, 'Supply', 2, 80), onHand: action.onHand, minimum: action.minimum, supplier: action.supplier.trim() }] });
    }
    case 'stock.adjust': {
      if (!Number.isFinite(action.change) || action.change === 0) throw new Error('Enter a quantity other than zero.');
      return update({ stock: change(ops.stock, action.id, (item) => {
        const onHand = Math.round((item.onHand + action.change) * 1000) / 1000;
        if (onHand < 0) throw new Error('The quantity exceeds available stock.');
        return { ...item, onHand };
      }), stockLog: [{ ...entry, itemId: action.id, change: action.change, note: requireText(action.note, 'Reason') }, ...ops.stockLog] });
    }
    case 'expense.add': return update({ expenses: [{ ...entry, label: requireText(action.label, 'Expense'), category: requireText(action.category, 'Category'), amount: amount(action.amount, false) }, ...ops.expenses] });
    case 'shift.open': {
      if (ops.shifts.some((shift) => !shift.closedAt)) throw new Error('Close the current shift first.');
      const opening = amount(action.opening);
      return update({ shifts: [{ ...entry, opening, expected: opening, closing: null, closedAt: null }, ...ops.shifts] });
    }
    case 'shift.close': {
      const open = ops.shifts.find((shift) => !shift.closedAt);
      if (!open) throw new Error('Open a shift first.');
      const cash = branch.loads.reduce((sum, load) => {
        const payments = paymentsFor(load).filter((payment) => payment.method === 'Cash' && payment.at >= open.at);
        return sum + payments.reduce((total, payment) => total + payment.cents, 0);
      }, 0);
      return update({ shifts: change(ops.shifts, open.id, (shift) => ({ ...shift, expected: shift.opening + cash, closing: amount(action.closing), closedAt: at })) });
    }
    case 'machine.note':
      find(branch.machines, action.machineId);
      return update({ machineNotes: [{ ...entry, machineId: action.machineId, note: requireText(action.note, 'Maintenance note') }, ...ops.machineNotes] });
    case 'incident.add':
      find(branch.loads, action.loadId);
      return update({ incidents: [{ ...entry, loadId: action.loadId, note: requireText(action.note, 'Incident report'), photo: action.photo }, ...ops.incidents] });
  }
}

function joinDemo(state: OwnerState, role: WorkspaceRole, preferences: Preferences, now: string) {
  const active = getWorkspace(state).activeBusinessId;
  let next = state;
  if (!state.branches.some(({ id }) => id === demoBranchId)) {
    next = applyWorkspaceCommand(next, { type: 'workspace.business', name: 'LabaPilot Demo Laundry', contact: '', logoUrl: '' }, demoBusinessId, now);
    next = applyOwnerCommand(next, { type: 'branch.add', name: 'Demo Laundry', address: '', region: preferences }, demoBranchId, now);
    next = applyOwnerCommand(next, { type: 'service.save', name: 'Wash, dry and fold', price: '35', unit: 'load' }, 'demo-service', now);
    next = applyOwnerCommand(next, { type: 'customer.save', name: 'Demo customer', phone: '' }, 'demo-customer', now);
    next = applyOwnerCommand(next, { type: 'machine.add', name: 'Washer 01', kind: 'washer', capacity: 8 }, 'demo-machine', now);
    next = applyWorkspaceCommand(next, { type: 'workspace.billing', id: demoBusinessId, plan: 'starter', cycle: 'monthly' }, demoBusinessId, now);
    for (const staffRole of staffRoles) {
      next = applyWorkspaceCommand(next, { type: 'workspace.branch', branchId: demoBranchId, role: 'owner',
        action: { type: 'staff.add', name: 'Demo ' + staffRole, role: staffRole } }, 'demo-' + staffRole, now);
    }
  }
  if (role === 'owner') return applyOwnerCommand(next, { type: 'branch.select', id: demoBranchId }, demoBranchId, now);
  const branch = find(next.branches, demoBranchId);
  const joined = applyWorkspaceCommand(next, { type: 'workspace.join', role,
    code: inviteCode(branch, role, role === 'client' ? undefined : 'demo-' + role) }, demoBranchId, now);
  return { ...joined, activeBranchId: state.activeBranchId, workspace: { ...getWorkspace(joined), activeBusinessId: active } };
}

export function applyWorkspaceCommand(state: OwnerState, command: WorkspaceCommand, id: string, at: string): OwnerState {
  const data = getWorkspace(state);
  const save = (patch: Partial<WorkspaceData>): OwnerState => ({ ...state, workspace: { ...data, ...patch } });
  switch (command.type) {
    case 'workspace.preferences': return save({ preferences: preferencesSchema.parse(command.preferences) });
    case 'workspace.onboard': {
      const preferences = preferencesSchema.parse(command.preferences);
      const code = command.code.trim().toUpperCase();
      let next = state;
      if (code === demoTeamCode) next = joinDemo(state, command.role, preferences, at);
      else if (code) {
        if (command.role === 'owner') throw new Error('Use the demo team code or set up your own workspace.');
        next = applyWorkspaceCommand(state, { type: 'workspace.join', code, role: command.role }, id, at);
      }
      const workspace = getWorkspace(next);
      const onboarded = [...new Set([...(workspace.onboarded ?? []), command.role])];
      return { ...next, workspace: { ...workspace, preferences, onboarded } };
    }
    case 'workspace.join': {
      const code = command.code.trim().toUpperCase();
      let staffId: string | undefined;
      const branch = state.branches.find((item) => {
        if (data.businesses.some((business) => business.id === item.businessId && business.suspended)) return false;
        if (command.role === 'client') return inviteCode(item, command.role) === code;
        const staff = getOps(item).staff.find((person) => person.active && person.role === command.role &&
          inviteCode(item, command.role, person.id) === code);
        staffId = staff?.id;
        return Boolean(staff);
      });
      if (!branch) throw new Error('This invitation code does not match an active branch and role.');
      const otherMemberships = data.membership.filter((item) => item.branchId !== branch.id || item.role !== command.role);
      return save({ membership: [...otherMemberships, { branchId: branch.id, role: command.role, staffId }],
        selection: { ...data.selection, [command.role]: branch.id } });
    }
    case 'workspace.select':
      if (!memberFor(state, find(state.branches, command.branchId), command.role)) throw new Error('Join this shop before switching to it.');
      return save({ selection: { ...data.selection, [command.role]: command.branchId } });
    case 'workspace.business': {
      const name = requireText(command.name, 'Business name', 2, 80);
      if (command.logoUrl && !/^https:\/\//i.test(command.logoUrl)) throw new Error('Use an HTTPS logo URL.');
      const patch = { name, contact: command.contact.trim(), logoUrl: command.logoUrl.trim(), updatedAt: at };
      if (command.id) return save({ businesses: change(data.businesses, command.id, (business) => ({ ...business, ...patch })) });
      return { ...save({ businesses: [...data.businesses, { id, ...patch, verified: false, suspended: false, billing: 'trial', billingCycle: 'monthly' }], activeBusinessId: id }), activeBranchId: null };
    }
    case 'workspace.activate':
      if (command.id) find(data.businesses, command.id);
      return { ...save({ activeBusinessId: command.id || undefined }), activeBranchId: state.branches.find((branch) => branch.businessId === (command.id || undefined))?.id ?? null };
    case 'workspace.billing': return save({ businesses: change(data.businesses, command.id,
      (business) => ({ ...business, billing: command.plan, billingCycle: command.cycle, updatedAt: at })) });
    case 'workspace.businessStatus': return save({ businesses: change(data.businesses, command.id,
      (business) => ({ ...business, [command.field]: !business[command.field], updatedAt: at })) });
    case 'workspace.staffStatus': return { ...state, branches: change(state.branches, command.branchId, (branch) =>
      applyBranchAction(branch, { type: 'staff.toggle', id: command.staffId }, 'owner', id, at)) };
    case 'workspace.availability': return save({ riderAvailable: command.available });
    case 'workspace.address': {
      const address = requireText(command.address, 'Address', 5, 240);
      const addresses = data.addresses ?? [];
      return save({ addresses: command.remove ? addresses.filter((item) => item !== address) : [...new Set([...addresses, address])] });
    }
    case 'workspace.ticket': return save({ tickets: [{ id, at, subject: requireText(command.subject, 'Subject'), status: 'open' }, ...data.tickets] });
    case 'workspace.resolve': return save({ tickets: change(data.tickets, command.id, (ticket) => ({ ...ticket, status: 'resolved' })) });
    case 'workspace.notice': return save({ platformNotice: command.text.trim() });
    case 'workspace.branch':
    case 'workspace.ownerAction': {
      const { role, branchId } = command;
      const branch = find(state.branches, branchId);
      const member = role === 'owner' ? undefined : memberFor(state, branch, role);
      if (role === 'owner' && branch.businessId !== data.activeBusinessId) throw new Error('Switch to this business before making changes.');
      if (role !== 'owner' && !member) throw new Error('Join this branch before making changes.');
      const business = data.businesses.find((item) => item.id === branch.businessId);
      if (business?.suspended) throw new Error('This business is suspended in the preview.');
      if (command.type === 'workspace.branch') {
        const action = command.action;
        if (role !== 'owner' && !permittedActions[role].includes(action.type)) throw new Error('This role cannot perform that action.');
        if (role === 'rider' && (action.type === 'delivery.advance' || action.type === 'delivery.cash') &&
          find(getOps(branch).deliveries, action.id).riderId !== member?.staffId) throw new Error('This delivery is assigned to another rider.');
        if (role === 'client' && action.type === 'message.send' && action.orderId &&
          !getOps(branch).bookings.some((booking) => booking.loadId === action.orderId)) throw new Error('That conversation is not available.');
        if (action.type === 'staff.add' && business &&
          state.branches.filter((item) => item.businessId === business.id).reduce((sum, item) => sum + getOps(item).staff.filter((staff) => staff.active).length, 0) >= plansDetails[business.billing].staffLimit) {
          throw new Error('This business has reached its preview plan staff limit.');
        }
        return { ...state, branches: change(state.branches, branchId, () => applyBranchAction(branch, action, role, id, at)) };
      }
      const scope = command.action.type;
      const staffAllowed = ['customer.save', 'load.add', 'load.edit', 'load.advance', 'load.pay', 'load.payment', 'load.assign'];
      const attendantAllowed = ['load.advance', 'load.assign', 'machine.toggle', 'machine.timer', 'load.batch'];
      if (scope.startsWith('branch.') ||
        !(role === 'owner' || (role === 'staff' && staffAllowed.includes(scope)) || (role === 'attendant' && attendantAllowed.includes(scope)))) {
        throw new Error('This role cannot perform that action.');
      }
      const updated = applyOwnerCommand({ ...state, activeBranchId: branchId }, command.action, id, at);
      return { ...updated, activeBranchId: state.activeBranchId };
    }
  }
}

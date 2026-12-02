import { z } from 'zod';
import { branchOpsSchema, paymentMethods, plansDetails, workspaceSchema } from './workspaceSchema';
import { baseRegion, moneyFormatter, regionSchema, toMinorAmount, type Region } from './regional';

const record = z.object({ id: z.string(), name: z.string() });
const loadStatus = z.enum(['received', 'washing', 'drying', 'folding', 'ready', 'completed', 'cancelled']);
export const orderModes = ['walk-in', 'pickup', 'delivery'] as const;
export const serviceUnits = ['load', 'kg', 'piece'] as const;
const customer = record.extend({ phone: z.string(), notes: z.string().optional(), commercial: z.boolean().optional() });
const service = record.extend({
  price: z.number().int().positive(), unit: z.enum(serviceUnits).optional(), minimum: z.number().positive().optional(),
  enabled: z.boolean().optional(),
});
const machine = record.extend({
  available: z.boolean(), kind: z.enum(['washer', 'dryer']).optional(), capacity: z.number().positive().optional(),
  timer: z.object({ remaining: z.number().nonnegative(), startedAt: z.string().nullable() }).optional(),
});
const payment = z.object({ cents: z.number().int(), method: z.enum(paymentMethods), at: z.string() });
const load = z.object({
  id: z.string(), number: z.number().int().positive(), customerId: z.string(), customerName: z.string(),
  serviceName: z.string(), amount: z.number().int().positive(), status: loadStatus,
  createdAt: z.string(), paidAt: z.string().nullable(),
  serviceId: z.string().optional(), mode: z.enum(orderModes).optional(), quantity: z.number().positive().optional(),
  addon: z.string().optional(), notes: z.string().optional(), dueAt: z.string().optional(),
  discount: z.number().int().nonnegative().optional(), extra: z.number().int().nonnegative().optional(),
  machineId: z.string().optional(), detailed: z.boolean().optional(), payments: z.array(payment).optional(),
  history: z.array(z.object({ status: loadStatus, at: z.string() })).optional(), photo: z.string().optional(),
});
const branch = record.extend({
  address: z.string(), customers: z.array(customer), services: z.array(service), machines: z.array(machine), loads: z.array(load),
  businessId: z.string().optional(), operations: branchOpsSchema.optional(),
  region: regionSchema.optional(),
});
export const ownerStateSchema = z.object({ activeBranchId: z.string().nullable(), branches: z.array(branch), workspace: workspaceSchema.optional() });

export type OwnerState = z.infer<typeof ownerStateSchema>;
export type Branch = z.infer<typeof branch>;
export type Load = z.infer<typeof load>;
export type Service = z.infer<typeof service>;
export type Machine = z.infer<typeof machine>;
export type LoadStatus = z.infer<typeof loadStatus>;
export type Payment = z.infer<typeof payment>;

export const initialOwnerState: OwnerState = { activeBranchId: null, branches: [] };
export const statusLabels: Record<LoadStatus, string> = {
  received: 'Received', washing: 'Washing', drying: 'Drying', folding: 'Folding', ready: 'Ready for pickup',
  completed: 'Completed', cancelled: 'Cancelled',
};
export const isActiveLoad = (load: Load) => !['completed', 'cancelled'].includes(load.status);
const nextStatus: Partial<Record<LoadStatus, LoadStatus>> = {
  received: 'washing', washing: 'drying', drying: 'folding', folding: 'ready', ready: 'completed',
};
export function nextLoadStatus(load: Load) {
  return load.status === 'washing' && !load.detailed ? 'ready' : nextStatus[load.status];
}
export function paymentsFor(load: Load): Payment[] {
  return load.payments ?? (load.paidAt ? [{ at: load.paidAt, cents: load.amount, method: 'Cash' }] : []);
}
export const paidFor = (load: Load) => paymentsFor(load).reduce((sum, item) => sum + item.cents, 0);
export const balanceFor = (load: Load) => load.status === 'cancelled' ? 0 : Math.max(0, load.amount - paidFor(load));

export type LoadDetails = {
  customerId: string; serviceId: string; quantity?: number; mode?: Load['mode']; notes?: string; dueAt?: string;
  discount?: number; extra?: number; addon?: string; detailed?: boolean; photo?: string;
};
export type OwnerCommand =
  | { type: 'branch.add'; name: string; address: string; region?: Region }
  | { type: 'branch.select'; id: string }
  | { type: 'branch.edit'; id: string; name: string; address: string }
  | { type: 'customer.save'; id?: string; name: string; phone: string; notes?: string; commercial?: boolean }
  | { type: 'service.save'; id?: string; name: string; price: string; unit?: Service['unit']; minimum?: number; enabled?: boolean }
  | { type: 'machine.add'; name: string; kind?: Machine['kind']; capacity?: number }
  | { type: 'machine.toggle'; id: string }
  | { type: 'machine.timer'; id: string; action: 'start' | 'pause' | 'finish'; minutes?: number }
  | ({ type: 'load.add' } & LoadDetails)
  | ({ type: 'load.edit'; id: string } & LoadDetails)
  | { type: 'load.advance'; id: string }
  | { type: 'load.batch'; ids: string[] }
  | { type: 'load.assign'; id: string; machineId: string }
  | { type: 'load.cancel'; id: string }
  | { type: 'load.pay'; id: string }
  | { type: 'load.payment'; id: string; cents: number; method: Payment['method'] }
  | { type: 'load.refund'; id: string; cents: number; method: Payment['method'] };

function uniqueName(input: string, records: { name: string }[], label: string) {
  const name = input.trim();
  if (name.length < 2 || name.length > 80) throw new Error(`Enter a ${label} name between 2 and 80 characters.`);
  if (records.some((item) => item.name.toLowerCase() === name.toLowerCase())) throw new Error(`This ${label} name is already in use.`);
  return name;
}
export function priceLoad(service: Service, quantity = 1, discount = 0, extra = 0) {
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 10000 ||
    ![discount, extra].every((value) => Number.isSafeInteger(value) && value >= 0)) throw new Error('Enter a valid quantity, discount, and additional charge.');
  if (service.unit === 'piece' && !Number.isInteger(quantity)) throw new Error('Enter a whole number of pieces.');
  const total = Math.round(Math.max(quantity, service.minimum ?? 1) * service.price) - discount + extra;
  if (total <= 0 || !Number.isSafeInteger(total)) throw new Error('The order total must be positive.');
  return total;
}

function advance(load: Load, now: string): Load {
  const status = nextLoadStatus(load);
  return status ? { ...load, status, machineId: status === 'ready' ? undefined : load.machineId,
    history: [...(load.history ?? [{ status: 'received', at: load.createdAt }]), { status, at: now }] } : load;
}

export function applyOwnerCommand(state: OwnerState, command: OwnerCommand, id: string, now: string): OwnerState {
  if (command.type === 'branch.select') {
    const branch = state.branches.find((item) => item.id === command.id);
    if (!branch) throw new Error('That branch is unavailable.');
    return { ...state, activeBranchId: command.id, workspace: state.workspace ? { ...state.workspace, activeBusinessId: branch.businessId } : undefined };
  }
  if (command.type === 'branch.add' || command.type === 'branch.edit') {
    const previous = command.type === 'branch.edit' ? state.branches.find((item) => item.id === command.id) : undefined;
    if (command.type === 'branch.edit' && !previous) throw new Error('That branch is unavailable.');
    const businessId = previous?.businessId ?? state.workspace?.activeBusinessId;
    const siblings = state.branches.filter((item) => item.businessId === businessId);
    const business = state.workspace?.businesses.find((item) => item.id === businessId);
    if (!previous && business && siblings.length >= plansDetails[business.billing].branchLimit) throw new Error('This workspace has reached its preview plan branch limit.');
    const name = uniqueName(command.name, siblings.filter((item) => item.id !== previous?.id), 'branch');
    const address = command.address.trim();
    if (address.length > 180) throw new Error('Use an address of 180 characters or fewer.');
    if (previous) return { ...state, branches: state.branches.map((item) => item.id === previous.id ? { ...item, name, address } : item) };
    const first = siblings[0];
    const preference = command.type === 'branch.add' ? command.region ?? state.workspace?.preferences : undefined;
    const region = first ? first.region ?? baseRegion : regionSchema.parse(preference ?? baseRegion);
    const added: Branch = { id, name, address, businessId, region, customers: [], services: [], machines: [], loads: [] };
    return { ...state, branches: [...state.branches, added], activeBranchId: added.id };
  }

  const current = state.branches.find((item) => item.id === state.activeBranchId);
  if (!current) throw new Error('Create a branch to continue.');
  const update = (changes: Partial<Branch>): OwnerState => ({
    ...state, branches: state.branches.map((item) => item.id === current.id ? { ...item, ...changes } : item),
  });
  const updateLoad = (loadId: string, change: (item: Load) => Load) => {
    if (!current.loads.some((load) => load.id === loadId)) throw new Error('That load is unavailable.');
    return update({ loads: current.loads.map((item) => item.id === loadId ? change(item) : item) });
  };

  switch (command.type) {
    case 'customer.save': {
      const existing = current.customers.find((item) => item.id === command.id);
      if (command.id && !existing) throw new Error('That customer is unavailable.');
      const name = uniqueName(command.name, current.customers.filter((item) => item.id !== command.id), 'customer');
      if (command.phone.trim().length > 35) throw new Error('Use a phone number of 35 characters or fewer.');
      const customer = { ...existing, id: command.id ?? id, name, phone: command.phone.trim(),
        notes: command.notes?.trim() ?? existing?.notes, commercial: command.commercial ?? existing?.commercial };
      return update({ customers: command.id ? current.customers.map((item) => item.id === customer.id ? customer : item) : [...current.customers, customer] });
    }
    case 'service.save': {
      const existing = current.services.find((item) => item.id === command.id);
      if (command.id && !existing) throw new Error('That service is unavailable.');
      const name = uniqueName(command.name, current.services.filter((item) => item.id !== command.id), 'service');
      const input = command.price.trim();
      const price = toMinorAmount(input);
      if (!Number.isSafeInteger(price) || price <= 0 || price >= 100000000) throw new Error('Enter a positive price under one million with up to two decimals.');
      if (command.minimum !== undefined && (!Number.isFinite(command.minimum) || command.minimum <= 0)) throw new Error('Enter a positive minimum.');
      const service = { ...existing, id: command.id ?? id, name, price,
        unit: command.unit ?? existing?.unit, minimum: command.minimum ?? existing?.minimum, enabled: command.enabled ?? existing?.enabled };
      return update({ services: command.id ? current.services.map((item) => item.id === service.id ? service : item) : [...current.services, service] });
    }
    case 'machine.add': {
      const name = uniqueName(command.name, current.machines, 'machine');
      if (command.capacity !== undefined && (!Number.isFinite(command.capacity) || command.capacity <= 0)) throw new Error('Enter a positive machine capacity.');
      return update({ machines: [...current.machines, { id, name, available: true, kind: command.kind, capacity: command.capacity }] });
    }
    case 'machine.toggle':
    case 'machine.timer': {
      if (!current.machines.some((item) => item.id === command.id)) throw new Error('That machine is unavailable.');
      return update({ machines: current.machines.map((item) => {
        if (item.id !== command.id) return item;
        if (command.type === 'machine.toggle') {
          if (item.timer?.startedAt || current.loads.some((load) => load.machineId === item.id && isActiveLoad(load))) throw new Error('Finish the current work first.');
          return { ...item, available: !item.available };
        }
        if (!item.available) throw new Error('Restore this machine to service before starting a timer.');
        if (command.action === 'finish') return { ...item, timer: undefined };
        if (command.action === 'pause') return { ...item, timer: { remaining: remainingSeconds(item, new Date(now)), startedAt: null } };
        const seconds = command.minutes === undefined ? item.timer?.remaining ?? 0 : command.minutes * 60;
        if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 36000) throw new Error('Choose a duration between one minute and ten hours.');
        return { ...item, timer: { remaining: seconds, startedAt: now } };
      }) });
    }
    case 'load.add':
    case 'load.edit': {
      const customer = current.customers.find((item) => item.id === command.customerId);
      const service = current.services.find((item) => item.id === command.serviceId);
      if (!customer || !service || service.enabled === false) throw new Error('Choose a customer and an available service.');
      const fee = command.mode && command.mode !== 'walk-in' ? current.operations?.deliveryFee ?? 0 : 0;
      const total = priceLoad(service, command.quantity, command.discount, (command.extra ?? 0) + fee);
      const details = {
        customerId: customer.id, customerName: customer.name, serviceName: service.name, serviceId: service.id, amount: total,
        quantity: command.quantity, mode: command.mode, notes: command.notes?.trim(), dueAt: command.dueAt?.trim(),
        discount: command.discount, extra: command.extra, addon: command.addon?.trim(), detailed: command.detailed, photo: command.photo,
      };
      if (command.dueAt && !Number.isFinite(Date.parse(command.dueAt))) throw new Error('Enter a valid estimated completion date.');
      if (command.type === 'load.edit') return updateLoad(command.id, (load) => {
        if (load.status !== 'received' || paymentsFor(load).length) throw new Error('Only unpaid received orders can be edited.');
        return { ...load, ...details };
      });
      return update({ loads: [{
        id, number: Math.max(0, ...current.loads.map((item) => item.number)) + 1, ...details,
        status: 'received', createdAt: now, paidAt: null, history: [{ status: 'received', at: now }],
      }, ...current.loads] });
    }
    case 'load.advance': return updateLoad(command.id, (load) => advance(load, now));
    case 'load.batch': return update({ loads: current.loads.map((item) => command.ids.includes(item.id) ? advance(item, now) : item) });
    case 'load.assign': return updateLoad(command.id, (load) => {
      if (!isActiveLoad(load) || load.status === 'ready') throw new Error('This order is no longer processing.');
      const machine = current.machines.find((item) => item.id === command.machineId && item.available);
      if (!machine || (machine.capacity && (load.quantity ?? 1) > machine.capacity) ||
        current.loads.some((item) => item.id !== load.id && item.machineId === machine.id && isActiveLoad(item))) throw new Error('Choose an available machine with enough capacity.');
      return { ...load, machineId: machine.id };
    });
    case 'load.cancel': return updateLoad(command.id, (load) => {
      if (!isActiveLoad(load) || paidFor(load) > 0) throw new Error('Refund collected funds before cancelling an active load.');
      return { ...load, status: 'cancelled', machineId: undefined,
        history: [...(load.history ?? [{ status: 'received', at: load.createdAt }]), { status: 'cancelled', at: now }] };
    });
    case 'load.pay':
    case 'load.payment':
    case 'load.refund': return updateLoad(command.id, (load) => {
      const refund = command.type === 'load.refund';
      const amount = command.type === 'load.pay' ? balanceFor(load) : command.cents;
      if (!amount && command.type === 'load.pay') return load;
      if (!Number.isSafeInteger(amount) || amount <= 0 || load.status === 'cancelled' ||
        amount > (refund ? paidFor(load) : balanceFor(load))) throw new Error('The amount exceeds the available balance.');
      const payments = [...paymentsFor(load), { cents: refund ? -amount : amount, method: command.type === 'load.pay' ? 'Cash' as const : command.method, at: now }];
      const paid = payments.reduce((sum, item) => sum + item.cents, 0);
      return { ...load, payments, paidAt: paid >= load.amount ? load.paidAt ?? now : null };
    });
  }
}

export function remainingSeconds(machine: Machine, now = new Date()) {
  if (!machine.timer) return 0;
  const elapsed = machine.timer.startedAt ? Math.floor((now.getTime() - Date.parse(machine.timer.startedAt)) / 1000) : 0;
  return Math.max(0, machine.timer.remaining - elapsed);
}

export const money = moneyFormatter();

export function getSales(loads: Load[], today = new Date()) {
  const payments = loads.flatMap(paymentsFor);
  const todayPaid = payments.filter(({ at }) => new Date(at).toDateString() === today.toDateString());
  return {
    today: todayPaid.reduce((sum, payment) => sum + payment.cents, 0),
    paidToday: todayPaid.filter((payment) => payment.cents > 0).length,
    collected: payments.reduce((sum, payment) => sum + payment.cents, 0),
    pending: loads.reduce((sum, load) => sum + balanceFor(load), 0),
    completed: loads.filter((load) => load.status === 'completed').length,
  };
}

import { z } from 'zod';
import { preferencesSchema } from './regional';

const id = z.string();
const cents = z.number().int().nonnegative();
const entity = z.object({ id, name: z.string() });
export const branchRoles = ['client', 'staff', 'attendant', 'rider'] as const;
export type BranchRole = typeof branchRoles[number];
export type WorkspaceRole = 'owner' | BranchRole;
export const plans = ['trial', 'starter', 'growth'] as const;
export const plansDetails = {
  trial: { label: 'Trial', branchLimit: 1, staffLimit: 2 },
  starter: { label: 'Starter', branchLimit: 3, staffLimit: 10 },
  growth: { label: 'Growth', branchLimit: 20, staffLimit: 50 },
} as const;
export const businessSchema = entity.extend({
  contact: z.string(), logoUrl: z.string(), billing: z.enum(plans), billingCycle: z.enum(['monthly', 'annual']),
  suspended: z.boolean(), verified: z.boolean(), updatedAt: z.string(),
});
export const bookingStates = ['requested', 'accepted', 'rejected', 'cancelled'] as const;
export const deliveryStates = ['assigned', 'accepted', 'picked up', 'delivered', 'failed'] as const;
export const staffRoles = ['staff', 'attendant', 'rider'] as const;
export const paymentMethods = ['Cash', 'GCash', 'Maya', 'Card', 'Other'] as const;

const record = z.object({ id, at: z.string() });
export const branchOpsSchema = z.object({
  hours: z.string(),
  contact: z.string(),
  receiptNote: z.string(),
  deliveryFee: cents,
  paymentMethods: z.array(z.enum(paymentMethods)).optional(),
  bookings: z.array(record.extend({
    name: z.string(), serviceId: id, service: z.string(), amount: cents, schedule: z.string(), address: z.string(),
    notes: z.string(), mode: z.enum(['pickup', 'delivery']), status: z.enum(bookingStates), loadId: id.optional(),
  })),
  deliveries: z.array(record.extend({
    bookingId: id, riderId: id, status: z.enum(deliveryStates), cod: cents, collected: cents, remitted: z.boolean(), proof: z.string(), photo: z.string().optional(),
  })),
  messages: z.array(record.extend({ role: z.enum(['owner', ...branchRoles]), orderId: id.optional(), body: z.string(), photo: z.string().optional(), readBy: z.array(z.string()) })),
  announcements: z.array(record.extend({ body: z.string() })),
  staff: z.array(entity.extend({ role: z.enum(staffRoles), active: z.boolean() })),
  stock: z.array(entity.extend({ onHand: z.number().nonnegative(), minimum: z.number().nonnegative(), supplier: z.string() })),
  stockLog: z.array(record.extend({ itemId: id, change: z.number(), note: z.string() })),
  expenses: z.array(record.extend({ label: z.string(), category: z.string(), amount: cents })),
  shifts: z.array(record.extend({ opening: cents, expected: cents, closing: cents.nullable(), closedAt: z.string().nullable() })),
  machineNotes: z.array(record.extend({ machineId: id, note: z.string() })),
  incidents: z.array(record.extend({ loadId: id, note: z.string(), photo: z.string().optional() })),
  activity: z.array(record.extend({ description: z.string() })),
});
export const workspaceSchema = z.object({
  businesses: z.array(businessSchema),
  activeBusinessId: id.optional(),
  membership: z.array(z.object({ role: z.enum(branchRoles), branchId: id, staffId: id.optional() })),
  selection: z.partialRecord(z.enum(branchRoles), id),
  riderAvailable: z.boolean(),
  addresses: z.array(z.string()).optional(),
  tickets: z.array(record.extend({ subject: z.string(), status: z.enum(['open', 'resolved']) })),
  platformNotice: z.string(),
  preferences: preferencesSchema.optional(),
  onboarded: z.array(z.enum(['owner', ...branchRoles])).optional(),
});

export type BranchOps = z.infer<typeof branchOpsSchema>;
export type WorkspaceData = z.infer<typeof workspaceSchema>;
export type Delivery = BranchOps['deliveries'][number];
export type Booking = BranchOps['bookings'][number];
export type Business = WorkspaceData['businesses'][number];


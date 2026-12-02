import type { OwnerCommand, OwnerState } from './model';
import type { WorkspaceCommand, WorkspaceRole } from './workspace';

export interface WorkspaceRepository {
  read(): Promise<OwnerState>;
  write(state: OwnerState): Promise<void>;
}

export type Session = { userId: string; email: string; expiresAt: string };
export type WorkspaceScope = { businessId: string; branchId: string; role: WorkspaceRole };
export type CommandEnvelope = {
  scope: WorkspaceScope; idempotencyKey: string; revision: string;
  command: OwnerCommand | WorkspaceCommand;
};
export type WorkspaceSnapshot = { revision: string; state: OwnerState };

export interface AuthenticationService {
  signIn(email: string, password: string): Promise<Session>;
  register(name: string, email: string, password: string): Promise<{ verificationId: string }>;
  verify(verificationId: string, code: string): Promise<Session>;
  requestPasswordReset(email: string): Promise<{ requestId: string }>;
  resetPassword(requestId: string, code: string, password: string): Promise<void>;
  signOut(): Promise<void>;
}

export interface WorkspaceService {
  read(scope: WorkspaceScope): Promise<WorkspaceSnapshot>;
  submit(envelope: CommandEnvelope): Promise<WorkspaceSnapshot>;
  subscribe(scope: WorkspaceScope, onChange: (snapshot: WorkspaceSnapshot) => void): () => void;
}

export interface UploadService {
  prepare(scope: WorkspaceScope, file: { contentType: string; bytes: number }): Promise<{ fileId: string; uploadUrl: string }>;
  publish(scope: WorkspaceScope, fileId: string): Promise<void>;
}

export interface NotificationService {
  registerDevice(token: string): Promise<void>;
  unregisterDevice(token: string): Promise<void>;
}

export interface PaymentService {
  createIntent(scope: WorkspaceScope, orderId: string, amount: number, idempotencyKey: string): Promise<{ intentId: string; checkoutUrl: string }>;
  getStatus(scope: WorkspaceScope, intentId: string): Promise<'pending' | 'confirmed' | 'failed'>;
}

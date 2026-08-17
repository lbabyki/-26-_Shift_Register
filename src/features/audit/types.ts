export type AuditLog = {
  id: string;
  actor_id: string | null;
  actor_email: string | null;

  action: string;

  entity_type: string;
  entity_id: string | null;

  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;

  metadata: Record<string, unknown>;

  created_at: string;
};

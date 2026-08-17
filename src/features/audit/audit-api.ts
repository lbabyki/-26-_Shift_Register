import { supabase } from "../../lib/supabase";
import type { AuditLog } from "./types";

export async function listAuditLogs(): Promise<AuditLog[]> {
  const { data, error } = await supabase
    .from("audit_logs")
    .select(
      `
      id,
      actor_id,
      actor_email,
      action,
      entity_type,
      entity_id,
      old_data,
      new_data,
      metadata,
      created_at
    `,
    )
    .order("created_at", {
      ascending: false,
    })
    .limit(200);

  if (error) {
    throw new Error(`Không thể tải nhật ký: ${error.message}`);
  }

  return (data ?? []) as AuditLog[];
}

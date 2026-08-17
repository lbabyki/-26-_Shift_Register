import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

/* global Deno */

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const cleanupSecret = Deno.env.get("CLEANUP_PENDING_SECRET");

if (!supabaseUrl || !serviceRoleKey || !cleanupSecret) {
  throw new Error(
    "Missing required environment variables for cleanup-pending-users",
  );
}

const adminClient = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

serve(async (request) => {
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  const suppliedSecret = request.headers.get("x-cleanup-secret");

  if (!suppliedSecret || suppliedSecret !== cleanupSecret) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();

  const { data: pendingUsers, error: listError } = await adminClient
    .from("profiles")
    .select("id, email, full_name, status, created_at")
    .eq("status", "PENDING")
    .lte("created_at", cutoff);

  if (listError) {
    console.error("Failed to load expired pending users", listError);
    return Response.json(
      { error: "Failed to load pending users" },
      { status: 500 },
    );
  }

  let deleted = 0;
  let failed = 0;

  for (const profile of pendingUsers ?? []) {
    const { error: deleteError } = await adminClient.auth.admin.deleteUser(
      profile.id,
    );

    if (deleteError) {
      failed += 1;
      console.error(
        "Failed to delete expired pending user",
        profile.id,
        deleteError,
      );
      continue;
    }

    deleted += 1;

    const { error: auditError } = await adminClient.from("audit_logs").insert({
      actor_id: null,
      actor_email: "SYSTEM",
      action: "AUTO_DELETE_PENDING_USER",
      entity_type: "USER",
      entity_id: profile.id,
      old_data: profile,
      new_data: null,
      metadata: {
        reason: "PENDING_OVER_48_HOURS",
        cutoff,
      },
    });

    if (auditError) {
      console.error("Failed to write pending cleanup audit log", auditError);
    }
  }

  return Response.json({
    success: true,
    cutoff,
    matched: pendingUsers?.length ?? 0,
    deleted,
    failed,
  });
});

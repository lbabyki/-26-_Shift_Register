import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

/* global Deno */

type AppRole = "OWNER" | "ADMIN" | "USER";
type UserStatus = "PENDING" | "ACTIVE" | "INACTIVE";

type CallerProfile = {
  id: string;
  email: string;
  role: AppRole;
  status: UserStatus;
};

type ListAction = {
  action: "list";
};

type ResetPasswordAction = {
  action: "reset_password";
  id: string;
  password: string;
};

type CreateAdminAction = {
  action: "create_admin";
  email: string;
  password: string;
  full_name: string;
};

type UpdateAdminAction = {
  action: "update_admin";
  id: string;
  full_name: string;
  status: "ACTIVE" | "INACTIVE";
};

type AccountSecurityPayload =
  | ListAction
  | ResetPasswordAction
  | CreateAdminAction
  | UpdateAdminAction;

const PROFILE_COLUMNS = `
  id,
  email,
  full_name,
  gender,
  phone_number,
  role,
  status,
  max_shifts_per_week,
  max_shifts_per_day,
  approved_by,
  approved_at,
  created_at,
  updated_at
`;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
  throw new Error(
    "Missing required Supabase environment variables for account-security",
  );
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function jsonResponse(status: number, payload: Record<string, unknown>) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: corsHeaders,
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseString(value: unknown, fieldName: string): string {
  if (typeof value !== "string") {
    throw new Error(`${fieldName} must be a string`);
  }

  const parsed = value.trim();

  if (!parsed) {
    throw new Error(`${fieldName} is required`);
  }

  return parsed;
}

function parseUuid(value: unknown, fieldName: string): string {
  const parsed = parseString(value, fieldName);

  if (!uuidPattern.test(parsed)) {
    throw new Error(`${fieldName} must be a valid UUID`);
  }

  return parsed;
}

function parseEmail(value: unknown): string {
  const email = parseString(value, "email").toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("email is invalid");
  }

  return email;
}

function parsePassword(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("password must be a string");
  }

  if (value.length < 6) {
    throw new Error("password must be at least 6 characters");
  }

  return value;
}

function parseStatus(value: unknown): "ACTIVE" | "INACTIVE" {
  if (value === "ACTIVE" || value === "INACTIVE") {
    return value;
  }

  throw new Error("status must be ACTIVE or INACTIVE");
}

function parsePayload(body: unknown): AccountSecurityPayload {
  if (!isRecord(body)) {
    throw new Error("Request body must be a JSON object");
  }

  if (body.action === "list") {
    return { action: "list" };
  }

  if (body.action === "reset_password") {
    return {
      action: "reset_password",
      id: parseUuid(body.id, "id"),
      password: parsePassword(body.password),
    };
  }

  if (body.action === "create_admin") {
    return {
      action: "create_admin",
      email: parseEmail(body.email),
      password: parsePassword(body.password),
      full_name: parseString(body.full_name, "full_name"),
    };
  }

  if (body.action === "update_admin") {
    return {
      action: "update_admin",
      id: parseUuid(body.id, "id"),
      full_name: parseString(body.full_name, "full_name"),
      status: parseStatus(body.status),
    };
  }

  throw new Error(
    "action must be one of: list, reset_password, create_admin, update_admin",
  );
}

async function writeAuditLog(
  adminClient: ReturnType<typeof createClient>,
  input: {
    actor: CallerProfile;
    action: string;
    entityId: string;
    oldData?: unknown;
    newData?: unknown;
    metadata?: Record<string, unknown>;
  },
) {
  const { error } = await adminClient.from("audit_logs").insert({
    actor_id: input.actor.id,
    actor_email: input.actor.email,
    action: input.action,
    entity_type: "ACCOUNT_SECURITY",
    entity_id: input.entityId,
    old_data: input.oldData ?? null,
    new_data: input.newData ?? null,
    metadata: {
      ...(input.metadata ?? {}),
      password_stored: false,
    },
  });

  if (error) {
    console.error("Failed to write account security audit log:", error);
  }
}

async function getCallerProfile(
  adminClient: ReturnType<typeof createClient>,
  userId: string,
): Promise<CallerProfile | null> {
  const { data, error } = await adminClient
    .from("profiles")
    .select("id,email,role,status")
    .eq("id", userId)
    .maybeSingle();

  if (error || !data) {
    if (error) console.error("Unable to load caller profile:", error);
    return null;
  }

  return data as CallerProfile;
}

async function markPasswordReset(
  adminClient: ReturnType<typeof createClient>,
  input: {
    targetId: string;
    actorId: string;
    source: "ADMIN_RESET" | "OWNER_RESET";
  },
) {
  const { data: current, error: currentError } = await adminClient
    .from("account_password_security")
    .select("reset_count")
    .eq("user_id", input.targetId)
    .maybeSingle();

  if (currentError) {
    console.error("Unable to read password metadata:", currentError);
  }

  const resetCount =
    typeof current?.reset_count === "number" ? current.reset_count + 1 : 1;

  const { error } = await adminClient.from("account_password_security").upsert(
    {
      user_id: input.targetId,
      last_password_changed_at: new Date().toISOString(),
      last_changed_by: input.actorId,
      last_change_source: input.source,
      reset_count: resetCount,
    },
    { onConflict: "user_id" },
  );

  if (error) {
    console.error("Unable to update password metadata:", error);
    throw new Error("Password changed but security metadata could not be saved");
  }
}

serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (request.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed" });
  }

  const authorizationHeader = request.headers.get("Authorization");

  if (!authorizationHeader) {
    return jsonResponse(401, { error: "Missing authorization header" });
  }

  const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: {
        Authorization: authorizationHeader,
      },
    },
  });

  const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const {
    data: { user },
    error: userError,
  } = await callerClient.auth.getUser();

  if (userError || !user) {
    return jsonResponse(401, { error: "Authentication required" });
  }

  const caller = await getCallerProfile(adminClient, user.id);

  if (!caller || caller.status !== "ACTIVE") {
    return jsonResponse(403, { error: "Active account required" });
  }

  let payload: AccountSecurityPayload;

  try {
    payload = parsePayload(await request.json());
  } catch (error) {
    return jsonResponse(400, {
      error: error instanceof Error ? error.message : "Invalid request payload",
    });
  }

  try {
    if (payload.action === "list") {
      if (caller.role !== "OWNER") {
        return jsonResponse(403, { error: "Owner access required" });
      }

      const [{ data: profiles, error: profileError }, securityResult] =
        await Promise.all([
          adminClient
            .from("profiles")
            .select(PROFILE_COLUMNS)
            .order("created_at", { ascending: true }),
          adminClient
            .from("account_password_security")
            .select(
              "user_id,last_password_changed_at,last_changed_by,last_change_source,reset_count,created_at,updated_at",
            ),
        ]);

      if (profileError) {
        return jsonResponse(500, { error: profileError.message });
      }

      if (securityResult.error) {
        return jsonResponse(500, { error: securityResult.error.message });
      }

      const securityByUser = new Map(
        (securityResult.data ?? []).map((item) => [item.user_id, item]),
      );

      const roleOrder: Record<AppRole, number> = {
        OWNER: 0,
        ADMIN: 1,
        USER: 2,
      };

      const accounts = (profiles ?? [])
        .map((profile) => ({
          ...profile,
          password_security: securityByUser.get(profile.id) ?? null,
        }))
        .sort((left, right) => {
          const roleCompare =
            roleOrder[left.role as AppRole] - roleOrder[right.role as AppRole];

          if (roleCompare !== 0) return roleCompare;
          return String(left.email).localeCompare(String(right.email));
        });

      return jsonResponse(200, { data: accounts });
    }

    if (payload.action === "create_admin") {
      if (caller.role !== "OWNER") {
        return jsonResponse(403, { error: "Only Owner can create Admin accounts" });
      }

      const { data: created, error: createError } =
        await adminClient.auth.admin.createUser({
          email: payload.email,
          password: payload.password,
          email_confirm: true,
          user_metadata: {
            full_name: payload.full_name,
          },
        });

      if (createError || !created.user) {
        return jsonResponse(400, {
          error: createError?.message ?? "Failed to create Admin account",
        });
      }

      const now = new Date().toISOString();
      const adminId = created.user.id;

      const { data: profile, error: profileError } = await adminClient
        .from("profiles")
        .upsert(
          {
            id: adminId,
            email: payload.email,
            full_name: payload.full_name,
            role: "ADMIN",
            status: "ACTIVE",
            approved_by: caller.id,
            approved_at: now,
          },
          { onConflict: "id" },
        )
        .select(PROFILE_COLUMNS)
        .single();

      if (profileError) {
        await adminClient.auth.admin.deleteUser(adminId);
        return jsonResponse(500, { error: profileError.message });
      }

      const { error: metadataError } = await adminClient
        .from("account_password_security")
        .upsert(
          {
            user_id: adminId,
            last_password_changed_at: now,
            last_changed_by: caller.id,
            last_change_source: "ACCOUNT_CREATED",
            reset_count: 0,
          },
          { onConflict: "user_id" },
        );

      if (metadataError) {
        console.error("Unable to initialize Admin password metadata:", metadataError);
      }

      await writeAuditLog(adminClient, {
        actor: caller,
        action: "OWNER_CREATE_ADMIN",
        entityId: adminId,
        newData: profile,
        metadata: { created_role: "ADMIN" },
      });

      return jsonResponse(201, { data: profile });
    }

    if (payload.action === "update_admin") {
      if (caller.role !== "OWNER") {
        return jsonResponse(403, { error: "Only Owner can update Admin accounts" });
      }

      const { data: oldProfile, error: findError } = await adminClient
        .from("profiles")
        .select(PROFILE_COLUMNS)
        .eq("id", payload.id)
        .maybeSingle();

      if (findError || !oldProfile) {
        return jsonResponse(404, { error: "Account not found" });
      }

      if (oldProfile.role !== "ADMIN") {
        return jsonResponse(403, {
          error: "Owner account cannot be modified here; this action only manages Admin accounts",
        });
      }

      const { data: updatedProfile, error: updateError } = await adminClient
        .from("profiles")
        .update({
          full_name: payload.full_name,
          status: payload.status,
        })
        .eq("id", payload.id)
        .eq("role", "ADMIN")
        .select(PROFILE_COLUMNS)
        .single();

      if (updateError) {
        return jsonResponse(500, { error: updateError.message });
      }

      await writeAuditLog(adminClient, {
        actor: caller,
        action: "OWNER_UPDATE_ADMIN",
        entityId: payload.id,
        oldData: oldProfile,
        newData: updatedProfile,
      });

      return jsonResponse(200, { data: updatedProfile });
    }

    const { data: target, error: targetError } = await adminClient
      .from("profiles")
      .select("id,email,full_name,role,status")
      .eq("id", payload.id)
      .maybeSingle();

    if (targetError || !target) {
      return jsonResponse(404, { error: "Target account not found" });
    }

    const targetRole = target.role as AppRole;

    if (targetRole === "OWNER") {
      return jsonResponse(403, {
        error: "Owner password cannot be reset by another account",
      });
    }

    if (caller.role === "ADMIN" && targetRole !== "USER") {
      return jsonResponse(403, {
        error: "Admin can reset passwords for USER accounts only",
      });
    }

    if (caller.role !== "OWNER" && caller.role !== "ADMIN") {
      return jsonResponse(403, {
        error: "Account management permission required",
      });
    }

    const { error: passwordError } = await adminClient.auth.admin.updateUserById(
      payload.id,
      { password: payload.password },
    );

    if (passwordError) {
      return jsonResponse(400, { error: passwordError.message });
    }

    const resetSource = caller.role === "OWNER" ? "OWNER_RESET" : "ADMIN_RESET";

    await markPasswordReset(adminClient, {
      targetId: payload.id,
      actorId: caller.id,
      source: resetSource,
    });

    await writeAuditLog(adminClient, {
      actor: caller,
      action:
        targetRole === "ADMIN"
          ? "OWNER_RESET_ADMIN_PASSWORD"
          : caller.role === "OWNER"
            ? "OWNER_RESET_USER_PASSWORD"
            : "ADMIN_RESET_USER_PASSWORD",
      entityId: payload.id,
      metadata: {
        target_role: targetRole,
        target_email: target.email,
        reset_source: resetSource,
      },
    });

    return jsonResponse(200, {
      success: true,
      data: {
        id: payload.id,
        role: targetRole,
      },
    });
  } catch (error) {
    console.error("Unexpected account-security error:", error);

    return jsonResponse(500, {
      error:
        error instanceof Error
          ? error.message
          : "Unexpected account-security failure",
    });
  }
});

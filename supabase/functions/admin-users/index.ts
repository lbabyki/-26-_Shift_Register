import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

/* global Deno */

type AppGender = "MALE" | "FEMALE";

type EditableUserStatus = "ACTIVE" | "INACTIVE";

type ListActionPayload = {
  action: "list";
};

type CreateActionPayload = {
  action: "create";
  email: string;
  password: string;
  full_name: string;
  gender: AppGender;
  phone_number: string | null;
  max_shifts_per_week: number;
  max_shifts_per_day: number;
};

type UpdateActionPayload = {
  action: "update";
  id: string;
  full_name: string;
  gender: AppGender;
  phone_number: string | null;
  status: EditableUserStatus;
  max_shifts_per_week: number;
  max_shifts_per_day: number;
};

type ApproveActionPayload = {
  action: "approve";
  id: string;
};

type RejectActionPayload = {
  action: "reject";
  id: string;
};

type AdminUsersPayload =
  | ListActionPayload
  | CreateActionPayload
  | UpdateActionPayload
  | ApproveActionPayload
  | RejectActionPayload;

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
    "Missing required Supabase environment variables for admin-users",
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

function parseString(value: unknown, fieldName: string) {
  if (typeof value !== "string") {
    throw new Error(`${fieldName} must be a string`);
  }

  const trimmed = value.trim();

  if (!trimmed) {
    throw new Error(`${fieldName} is required`);
  }

  return trimmed;
}

function parseEmail(value: unknown) {
  const email = parseString(value, "email").toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("email is invalid");
  }

  return email;
}

function parsePassword(value: unknown) {
  const password = parseString(value, "password");

  if (password.length < 6) {
    throw new Error("password must be at least 6 characters");
  }

  return password;
}

function parseGender(value: unknown): AppGender {
  if (value === "MALE" || value === "FEMALE") {
    return value;
  }

  throw new Error("gender must be MALE or FEMALE");
}

function parsePhoneNumber(value: unknown): string | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  if (typeof value !== "string") {
    throw new Error("phone_number must be a string");
  }

  let phone = value.trim().replace(/[^0-9+]/g, "");

  if (!phone) return null;

  if (/^\+84[0-9]{9}$/.test(phone)) {
    phone = `0${phone.slice(3)}`;
  } else if (/^84[0-9]{9}$/.test(phone)) {
    phone = `0${phone.slice(2)}`;
  }

  if (!/^0[0-9]{9}$/.test(phone)) {
    throw new Error("phone_number must be a valid Vietnamese mobile number");
  }

  return phone;
}

function parseEditableStatus(value: unknown): EditableUserStatus {
  if (value === "ACTIVE" || value === "INACTIVE") {
    return value;
  }

  throw new Error("status must be ACTIVE or INACTIVE");
}

function parsePositiveInteger(value: unknown, fieldName: string) {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new Error(`${fieldName} must be a positive integer`);
  }

  return value;
}

function parseUuid(value: unknown, fieldName: string) {
  const parsed = parseString(value, fieldName);

  if (!uuidPattern.test(parsed)) {
    throw new Error(`${fieldName} must be a valid UUID`);
  }

  return parsed;
}

function parsePayload(body: unknown): AdminUsersPayload {
  if (!isRecord(body)) {
    throw new Error("Request body must be a JSON object");
  }

  const action = body.action;

  if (action === "list") {
    return {
      action,
    };
  }

  if (action === "create") {
    return {
      action,

      email: parseEmail(body.email),

      password: parsePassword(body.password),

      full_name: parseString(body.full_name, "full_name"),

      gender: parseGender(body.gender),

      phone_number: parsePhoneNumber(body.phone_number),

      max_shifts_per_week: parsePositiveInteger(
        body.max_shifts_per_week,
        "max_shifts_per_week",
      ),

      max_shifts_per_day: parsePositiveInteger(
        body.max_shifts_per_day,
        "max_shifts_per_day",
      ),
    };
  }

  if (action === "update") {
    return {
      action,

      id: parseUuid(body.id, "id"),

      full_name: parseString(body.full_name, "full_name"),

      gender: parseGender(body.gender),

      phone_number: parsePhoneNumber(body.phone_number),

      status: parseEditableStatus(body.status),

      max_shifts_per_week: parsePositiveInteger(
        body.max_shifts_per_week,
        "max_shifts_per_week",
      ),

      max_shifts_per_day: parsePositiveInteger(
        body.max_shifts_per_day,
        "max_shifts_per_day",
      ),
    };
  }

  if (action === "approve" || action === "reject") {
    return {
      action,

      id: parseUuid(body.id, "id"),
    };
  }

  throw new Error(
    "action must be one of: list, create, update, approve, reject",
  );
}

async function writeAuditLog(
  adminClient: ReturnType<typeof createClient>,

  input: {
    actorId: string;
    actorEmail: string | null;

    action: string;
    entityId: string;

    oldData?: unknown;
    newData?: unknown;

    metadata?: Record<string, unknown>;
  },
) {
  const { error } = await adminClient.from("audit_logs").insert({
    actor_id: input.actorId,

    actor_email: input.actorEmail,

    action: input.action,

    entity_type: "USER",

    entity_id: input.entityId,

    old_data: input.oldData ?? null,

    new_data: input.newData ?? null,

    metadata: input.metadata ?? {},
  });

  if (error) {
    console.error("Failed to write audit log:", error);
  }
}

serve(async (request) => {
  /*
   * ===================================================
   * CORS
   * ===================================================
   */

  if (request.method === "OPTIONS") {
    return new Response("ok", {
      headers: corsHeaders,
    });
  }

  if (request.method !== "POST") {
    return jsonResponse(405, {
      error: "Method not allowed",
    });
  }

  /*
   * ===================================================
   * AUTH
   * ===================================================
   */

  const authorizationHeader = request.headers.get("Authorization");

  if (!authorizationHeader) {
    return jsonResponse(401, {
      error: "Missing authorization header",
    });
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
    return jsonResponse(401, {
      error: "Authentication required",
    });
  }

  /*
   * ===================================================
   * ADMIN CHECK
   * ===================================================
   */

  const {
    data: isAdmin,

    error: isAdminError,
  } = await callerClient.rpc("is_admin");

  if (isAdminError) {
    console.error("is_admin failed:", isAdminError);

    return jsonResponse(500, {
      error: "Failed to verify admin access",
    });
  }

  if (!isAdmin) {
    return jsonResponse(403, {
      error: "Admin access required",
    });
  }

  /*
   * ===================================================
   * PARSE BODY
   * ===================================================
   */

  let payload: AdminUsersPayload;

  try {
    payload = parsePayload(await request.json());
  } catch (error) {
    return jsonResponse(400, {
      error: error instanceof Error ? error.message : "Invalid request payload",
    });
  }

  try {
    /*
     * =================================================
     * LIST
     * =================================================
     */

    if (payload.action === "list") {
      const { data, error } = await adminClient
        .from("profiles")
        .select(PROFILE_COLUMNS)
        .eq("role", "USER")
        .order("created_at", {
          ascending: false,
        });

      if (error) {
        console.error("List users failed:", error);

        return jsonResponse(500, {
          error: error.message,
        });
      }

      return jsonResponse(200, {
        data,
      });
    }

    /*
     * =================================================
     * CREATE BY ADMIN
     * =================================================
     */

    if (payload.action === "create") {
      const {
        data: createdUser,

        error: createError,
      } = await adminClient.auth.admin.createUser({
        email: payload.email,

        password: payload.password,

        email_confirm: true,

        user_metadata: {
          full_name: payload.full_name,

          gender: payload.gender,
          phone_number: payload.phone_number,
        },
      });

      if (createError || !createdUser.user) {
        return jsonResponse(400, {
          error: createError?.message ?? "Failed to create user",
        });
      }

      const userId = createdUser.user.id;

      const now = new Date().toISOString();

      /*
       * Trigger tạo profile ban đầu = PENDING,
       * nhưng vì đây là ADMIN tạo user
       * nên override thành ACTIVE.
       */
      const {
        data: profile,

        error: profileError,
      } = await adminClient
        .from("profiles")
        .upsert(
          {
            id: userId,

            email: payload.email,

            full_name: payload.full_name,

            gender: payload.gender,

            phone_number: payload.phone_number,

            role: "USER",

            status: "ACTIVE",

            max_shifts_per_week: payload.max_shifts_per_week,

            max_shifts_per_day: payload.max_shifts_per_day,

            approved_by: user.id,

            approved_at: now,
          },

          {
            onConflict: "id",
          },
        )
        .select(PROFILE_COLUMNS)
        .single();

      if (profileError) {
        console.error("Profile create/update failed:", profileError);

        await adminClient.auth.admin.deleteUser(userId);

        return jsonResponse(500, {
          error: profileError.message,
        });
      }

      const { error: passwordMetadataError } = await adminClient
        .from("account_password_security")
        .upsert(
          {
            user_id: userId,
            last_password_changed_at: now,
            last_changed_by: user.id,
            last_change_source: "ACCOUNT_CREATED",
            reset_count: 0,
          },
          { onConflict: "user_id" },
        );

      if (passwordMetadataError) {
        console.error(
          "Failed to initialize password security metadata:",
          passwordMetadataError,
        );
      }

      await writeAuditLog(adminClient, {
        actorId: user.id,

        actorEmail: user.email ?? null,

        action: "CREATE_USER",

        entityId: userId,

        newData: profile,

        metadata: {
          creation_source: "ADMIN",
        },
      });

      return jsonResponse(201, {
        data: profile,
      });
    }

    /*
     * =================================================
     * APPROVE PENDING
     * =================================================
     */

    if (payload.action === "approve") {
      const {
        data: oldProfile,

        error: findError,
      } = await adminClient
        .from("profiles")
        .select(PROFILE_COLUMNS)
        .eq("id", payload.id)
        .single();

      if (findError || !oldProfile) {
        return jsonResponse(404, {
          error: "User profile not found",
        });
      }

      if (oldProfile.role !== "USER") {
        return jsonResponse(403, {
          error: "Admin user management can act on USER accounts only",
        });
      }

      if (oldProfile.status !== "PENDING") {
        return jsonResponse(400, {
          error: "Only pending users can be approved",
        });
      }

      const {
        data: updatedProfile,

        error: updateError,
      } = await adminClient
        .from("profiles")
        .update({
          status: "ACTIVE",

          approved_by: user.id,

          approved_at: new Date().toISOString(),
        })
        .eq("id", payload.id)
        .eq("status", "PENDING")
        .select(PROFILE_COLUMNS)
        .single();

      if (updateError) {
        console.error("Approve user failed:", updateError);

        return jsonResponse(500, {
          error: updateError.message,
        });
      }

      await writeAuditLog(adminClient, {
        actorId: user.id,

        actorEmail: user.email ?? null,

        action: "APPROVE_USER",

        entityId: payload.id,

        oldData: oldProfile,

        newData: updatedProfile,
      });

      return jsonResponse(200, {
        data: updatedProfile,
      });
    }

    /*
     * =================================================
     * REJECT PENDING
     * =================================================
     */

    if (payload.action === "reject") {
      const {
        data: profile,

        error: findError,
      } = await adminClient
        .from("profiles")
        .select(PROFILE_COLUMNS)
        .eq("id", payload.id)
        .single();

      if (findError || !profile) {
        return jsonResponse(404, {
          error: "User profile not found",
        });
      }

      if (profile.role !== "USER") {
        return jsonResponse(403, {
          error: "Admin user management can act on USER accounts only",
        });
      }

      if (profile.status !== "PENDING") {
        return jsonResponse(400, {
          error: "Only pending users can be rejected",
        });
      }

      /*
       * Ghi audit TRƯỚC delete.
       */
      await writeAuditLog(adminClient, {
        actorId: user.id,

        actorEmail: user.email ?? null,

        action: "REJECT_USER",

        entityId: payload.id,

        oldData: profile,

        metadata: {
          reason: "ADMIN_REJECTED",
        },
      });

      const { error: deleteError } = await adminClient.auth.admin.deleteUser(
        payload.id,
      );

      if (deleteError) {
        console.error("Reject user delete failed:", deleteError);

        return jsonResponse(500, {
          error: deleteError.message,
        });
      }

      return jsonResponse(200, {
        success: true,
      });
    }

    /*
     * =================================================
     * UPDATE ACTIVE / INACTIVE
     * =================================================
     */

    const {
      data: oldProfile,

      error: findError,
    } = await adminClient
      .from("profiles")
      .select(PROFILE_COLUMNS)
      .eq("id", payload.id)
      .single();

    if (findError || !oldProfile) {
      return jsonResponse(404, {
        error: "User profile not found",
      });
    }

    if (oldProfile.role !== "USER") {
      return jsonResponse(403, {
        error: "Admin user management can act on USER accounts only",
      });
    }

    if (oldProfile.status === "PENDING") {
      return jsonResponse(400, {
        error: "Pending users must be approved or rejected first",
      });
    }

    const {
      data: updatedProfile,

      error: updateError,
    } = await adminClient
      .from("profiles")
      .update({
        full_name: payload.full_name,

        gender: payload.gender,

        phone_number: payload.phone_number,

        status: payload.status,

        max_shifts_per_week: payload.max_shifts_per_week,

        max_shifts_per_day: payload.max_shifts_per_day,
      })
      .eq("id", payload.id)
      .select(PROFILE_COLUMNS)
      .single();

    if (updateError) {
      console.error("Update user failed:", updateError);

      return jsonResponse(500, {
        error: updateError.message,
      });
    }

    await writeAuditLog(adminClient, {
      actorId: user.id,

      actorEmail: user.email ?? null,

      action: "UPDATE_USER",

      entityId: payload.id,

      oldData: oldProfile,

      newData: updatedProfile,
    });

    return jsonResponse(200, {
      data: updatedProfile,
    });
  } catch (error) {
    console.error("Unexpected admin-users error:", error);

    return jsonResponse(500, {
      error:
        error instanceof Error
          ? error.message
          : "Unexpected admin-users failure",
    });
  }
});

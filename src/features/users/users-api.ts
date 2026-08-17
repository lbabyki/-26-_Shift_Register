import { supabase } from "../../lib/supabase.ts";
import type { AdminUser, CreateUserInput, UpdateUserInput } from "./types.ts";

type AdminUsersResponse = {
  data?: AdminUser | AdminUser[];
  success?: boolean;
  error?: string;
};

async function extractFunctionError(error: unknown) {
  if (
    typeof error === "object" &&
    error !== null &&
    "context" in error &&
    error.context instanceof Response
  ) {
    try {
      const payload = (await error.context.json()) as AdminUsersResponse;

      if (payload.error) {
        return payload.error;
      }
    } catch {
      return "Yêu cầu quản lý tài khoản thất bại.";
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "Yêu cầu quản lý tài khoản thất bại.";
}

async function invokeAdminUsers<
  TPayload extends Record<string, unknown>,
  TResult,
>(payload: TPayload): Promise<TResult> {
  const { data, error } = await supabase.functions.invoke<AdminUsersResponse>(
    "admin-users",
    {
      body: payload,
    },
  );

  if (error) {
    throw new Error(await extractFunctionError(error));
  }

  if (!data) {
    throw new Error("Không nhận được phản hồi từ admin-users.");
  }

  if (data.error) {
    throw new Error(data.error);
  }

  return data.data as TResult;
}

export function listUsers() {
  return invokeAdminUsers<{ action: "list" }, AdminUser[]>({
    action: "list",
  });
}

export function createUser(input: CreateUserInput) {
  return invokeAdminUsers<CreateUserInput & { action: "create" }, AdminUser>({
    action: "create",
    ...input,
  });
}

export function updateUser(input: UpdateUserInput) {
  return invokeAdminUsers<UpdateUserInput & { action: "update" }, AdminUser>({
    action: "update",
    ...input,
  });
}

export function approveUser(id: string) {
  return invokeAdminUsers<{ action: "approve"; id: string }, AdminUser>({
    action: "approve",
    id,
  });
}

export async function rejectUser(id: string): Promise<void> {
  const { data, error } = await supabase.functions.invoke<AdminUsersResponse>(
    "admin-users",
    {
      body: {
        action: "reject",
        id,
      },
    },
  );

  if (error) {
    throw new Error(await extractFunctionError(error));
  }

  if (!data) {
    throw new Error("Không nhận được phản hồi từ admin-users.");
  }

  if (data.error) {
    throw new Error(data.error);
  }
}

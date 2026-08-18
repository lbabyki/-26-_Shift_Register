import { supabase } from "../../lib/supabase";
import type {
  CreateAdminAccountInput,
  OwnerManagedAccount,
  UpdateAdminAccountInput,
} from "./types";

type AccountSecurityResponse<T = unknown> = {
  data?: T;
  success?: boolean;
  error?: string;
};

async function extractFunctionError(error: unknown): Promise<string> {
  if (
    typeof error === "object" &&
    error !== null &&
    "context" in error &&
    error.context instanceof Response
  ) {
    try {
      const payload = (await error.context.json()) as AccountSecurityResponse;
      if (payload.error) return payload.error;
    } catch {
      return "Yêu cầu bảo mật tài khoản thất bại.";
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "Yêu cầu bảo mật tài khoản thất bại.";
}

async function invokeAccountSecurity<T>(
  body: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await supabase.functions.invoke<
    AccountSecurityResponse<T>
  >("account-security", { body });

  if (error) {
    throw new Error(await extractFunctionError(error));
  }

  if (!data) {
    throw new Error("Không nhận được phản hồi từ account-security.");
  }

  if (data.error) {
    throw new Error(data.error);
  }

  return data.data as T;
}

export function listOwnerAccounts(): Promise<OwnerManagedAccount[]> {
  return invokeAccountSecurity<OwnerManagedAccount[]>({ action: "list" });
}

export function createAdminAccount(
  input: CreateAdminAccountInput,
): Promise<OwnerManagedAccount> {
  return invokeAccountSecurity<OwnerManagedAccount>({
    action: "create_admin",
    ...input,
  });
}

export function updateAdminAccount(
  input: UpdateAdminAccountInput,
): Promise<OwnerManagedAccount> {
  return invokeAccountSecurity<OwnerManagedAccount>({
    action: "update_admin",
    ...input,
  });
}

export async function resetManagedAccountPassword(
  accountId: string,
  password: string,
): Promise<void> {
  await invokeAccountSecurity<{ id: string; role: string }>({
    action: "reset_password",
    id: accountId,
    password,
  });
}

export async function changeOwnPassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    throw new Error(error.message);
  }

  const { error: metadataError } = await supabase.rpc(
    "record_my_password_change",
    { p_source: "SELF_CHANGE" },
  );

  if (metadataError) {
    console.warn(
      "Password changed but password security metadata could not be recorded:",
      metadataError,
    );
  }
}

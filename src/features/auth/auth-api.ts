import { supabase } from "../../lib/supabase";

export type RegisterInput = {
  email: string;
  password: string;
  fullName: string;
  gender: "MALE" | "FEMALE";
};

export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/reset-password`,
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function updatePassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({
    password,
  });

  if (error) {
    throw new Error(error.message);
  }

  const { error: metadataError } = await supabase.rpc(
    "record_my_password_change",
    { p_source: "RECOVERY" },
  );

  if (metadataError && import.meta.env.DEV) {
    console.warn(
      "Password recovery succeeded but metadata could not be recorded",
      metadataError,
    );
  }
}
export async function registerUser(input: RegisterInput): Promise<void> {
  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim(),

    password: input.password,

    options: {
      emailRedirectTo: `${window.location.origin}/login?verified=1`,

      data: {
        full_name: input.fullName.trim(),

        gender: input.gender,
      },
    },
  });

  if (error) {
    throw error;
  }

  if (data.session) {
    await supabase.auth.signOut();
  }
}

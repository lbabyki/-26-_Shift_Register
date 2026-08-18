import { createContext } from "react";
import type { User } from "@supabase/supabase-js";

export type AppRole = "OWNER" | "ADMIN" | "USER";

export type AccountStatus = "PENDING" | "ACTIVE" | "INACTIVE";

export type AuthContextValue = {
  user: User | null;
  role: AppRole | null;
  status: AccountStatus | null;
  loading: boolean;

  signIn: (email: string, password: string) => Promise<AppRole>;

  signOut: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | undefined>(
  undefined,
);

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AuthChangeEvent, User } from "@supabase/supabase-js";
import { supabase } from "../../lib/supabase.ts";
import {
  AuthContext,
  type AccountStatus,
  type AppRole,
  type AuthContextValue,
} from "./auth-context.ts";

type AuthState = Pick<AuthContextValue, "user" | "role" | "status" | "loading">;

type AccessState = {
  role: AppRole;
  status: AccountStatus;
};

const initialAuthState: AuthState = {
  user: null,
  role: null,
  status: null,
  loading: true,
};

function isAppRole(value: unknown): value is AppRole {
  return value === "OWNER" || value === "ADMIN" || value === "USER";
}

function isAccountStatus(value: unknown): value is AccountStatus {
  return value === "PENDING" || value === "ACTIVE" || value === "INACTIVE";
}

async function resolveAccessState(): Promise<AccessState> {
  const { data, error } = await supabase.rpc("get_my_access_state");

  if (error) {
    throw error;
  }

  if (
    !data ||
    typeof data !== "object" ||
    !("role" in data) ||
    !("status" in data) ||
    !isAppRole(data.role) ||
    !isAccountStatus(data.status)
  ) {
    throw new Error("ACCOUNT_PROFILE_NOT_FOUND");
  }

  return {
    role: data.role,
    status: data.status,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authState, setAuthState] = useState<AuthState>(initialAuthState);
  const requestIdRef = useRef(0);

  const clearAuthState = () => {
    requestIdRef.current += 1;
    setAuthState({
      user: null,
      role: null,
      status: null,
      loading: false,
    });
  };

  const syncAuthenticatedUser = async (user: User): Promise<AppRole> => {
    const requestId = ++requestIdRef.current;

    setAuthState((current) => ({
      ...current,
      loading: true,
    }));

    const access = await resolveAccessState();

    if (access.status !== "ACTIVE") {
      await supabase.auth.signOut();
      clearAuthState();

      if (access.status === "PENDING") {
        throw new Error("ACCOUNT_PENDING");
      }

      throw new Error("ACCOUNT_INACTIVE");
    }

    if (requestId !== requestIdRef.current) {
      return access.role;
    }

    setAuthState({
      user,
      role: access.role,
      status: access.status,
      loading: false,
    });

    return access.role;
  };

  useEffect(() => {
    let isMounted = true;

    const handleSignedOut = () => {
      if (!isMounted) return;
      clearAuthState();
    };

    const handleAuthenticatedState = async (user: User) => {
      try {
        await syncAuthenticatedUser(user);
      } catch (error) {
        if (import.meta.env.DEV) {
          console.error("Failed to restore user access", error);
        }

        if (isMounted) {
          clearAuthState();
        }
      }
    };

    const processAuthEvent = (event: AuthChangeEvent, user: User | null) => {
      switch (event) {
        case "SIGNED_OUT":
          handleSignedOut();
          return;
        case "INITIAL_SESSION":
        case "SIGNED_IN":
        case "USER_UPDATED":
          if (user) {
            setTimeout(() => {
              if (isMounted) {
                void handleAuthenticatedState(user);
              }
            }, 0);
          } else {
            handleSignedOut();
          }
          return;
        default:
          return;
      }
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      processAuthEvent(event, session?.user ?? null);
    });

    void supabase.auth
      .getSession()
      .then(async ({ data, error }) => {
        if (error) throw error;
        if (!isMounted) return;

        if (data.session?.user) {
          await handleAuthenticatedState(data.session.user);
          return;
        }

        handleSignedOut();
      })
      .catch((error) => {
        if (import.meta.env.DEV) {
          console.error("Failed to restore authentication session", error);
        }

        if (isMounted) {
          clearAuthState();
        }
      });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: authState.user,
      role: authState.role,
      status: authState.status,
      loading: authState.loading,

      async signIn(email: string, password: string) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error || !data.user) {
          if (import.meta.env.DEV && error) {
            console.error("Supabase sign in failed", error);
          }

          throw new Error("INVALID_CREDENTIALS");
        }

        try {
          return await syncAuthenticatedUser(data.user);
        } catch (error) {
          if (
            error instanceof Error &&
            ["ACCOUNT_PENDING", "ACCOUNT_INACTIVE"].includes(error.message)
          ) {
            throw error;
          }

          await supabase.auth.signOut();
          clearAuthState();

          throw new Error("ACCESS_CHECK_FAILED");
        }
      },

      async signOut() {
        const { error } = await supabase.auth.signOut();

        if (error) {
          if (import.meta.env.DEV) {
            console.error("Supabase sign out failed", error);
          }

          throw new Error("Unable to sign out right now. Please try again.");
        }

        clearAuthState();
      },
    }),
    [authState.loading, authState.role, authState.status, authState.user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

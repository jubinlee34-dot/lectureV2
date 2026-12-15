import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  ApiError,
  AUTH_UNAUTHORIZED_EVENT,
  apiClient,
  clearAuthToken,
  getAuthToken,
  setAuthToken,
} from "../lib/apiClient";

const REQUIRED_PASSWORD_MESSAGE = "관리자 비밀번호를 입력해 주세요.";
const OWNER_USER_ID = "owner";

export interface AuthUser {
  id: string;
  role: "admin" | "ai";
}

export interface AuthSession {
  token: string;
  user: AuthUser;
}

type AuthActionResult = {
  error: string | null;
};

interface AuthContextValue {
  session: AuthSession | null;
  user: AuthUser | null;
  loading: boolean;
  authError: string | null;
  signIn: (password: string) => Promise<AuthActionResult>;
  signOut: () => Promise<AuthActionResult>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function loadSession() {
      const token = getAuthToken();
      if (!token) {
        if (!mounted) return;
        setSession(null);
        setUser(null);
        setAuthError(null);
        setLoading(false);
        return;
      }

      try {
        const data = await apiClient.get<{ user: AuthUser }>("/api/auth/me");
        if (!mounted) return;

        const nextUser: AuthUser = {
          id: OWNER_USER_ID,
          role: data.user?.role || "admin",
        };
        setSession({ token, user: nextUser });
        setUser(nextUser);
        setAuthError(null);
      } catch (err) {
        if (!mounted) return;
        clearAuthToken();
        setSession(null);
        setUser(null);
        if (err instanceof ApiError && err.status === 401) {
          setAuthError(null);
        } else {
          setAuthError("인증 세션을 확인하는 중 오류가 발생했습니다.");
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void loadSession();

    const handleUnauthorized = () => {
      setSession(null);
      setUser(null);
      setAuthError("세션이 만료되었습니다. 다시 로그인해 주세요.");
      setLoading(false);
    };

    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => {
      mounted = false;
      window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
    };
  }, []);

  const signIn = useCallback(async (password: string): Promise<AuthActionResult> => {
    if (!password) {
      setAuthError(REQUIRED_PASSWORD_MESSAGE);
      return { error: REQUIRED_PASSWORD_MESSAGE };
    }

    setAuthError(null);

    try {
      const data = await apiClient.post<{ token: string; user: { id: string } }>(
        "/api/auth/login",
        { password },
        { auth: false }
      );

      if (!data.token) {
        const message = "로그인 토큰을 받지 못했습니다.";
        setAuthError(message);
        return { error: message };
      }

      setAuthToken(data.token);
      const nextUser: AuthUser = {
        id: OWNER_USER_ID,
        role: "admin",
      };
      setSession({ token: data.token, user: nextUser });
      setUser(nextUser);
      return { error: null };
    } catch (err) {
      const message =
        err instanceof ApiError && err.status === 401
          ? "비밀번호가 올바르지 않습니다."
          : err instanceof Error
            ? err.message
            : "로그인 중 오류가 발생했습니다.";
      setAuthError(message);
      return { error: message };
    }
  }, []);

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    setAuthError(null);
    try {
      await apiClient.post("/api/auth/logout");
    } catch {
      // Stateless JWT logout: always clear local token even if network fails
    } finally {
      clearAuthToken();
      setSession(null);
      setUser(null);
    }
    return { error: null };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user,
      loading,
      authError,
      signIn,
      signOut,
    }),
    [authError, loading, session, signIn, signOut, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }

  return context;
}

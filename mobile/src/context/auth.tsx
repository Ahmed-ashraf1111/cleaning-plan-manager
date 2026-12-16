import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import * as SecureStore from "expo-secure-store";
import { api, ApiError, setSession } from "../lib/api";

export type User = {
  id: string;
  email: string;
  name: string;
  role: string;
};

type LoginResponse = {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
};

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};

const TOKEN_KEY = "auth_token";
const EXPIRES_KEY = "auth_expires_at";
const USER_KEY = "auth_user";

const AuthContext = createContext<AuthContextValue | null>(null);

async function clearStorage() {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await SecureStore.deleteItemAsync(EXPIRES_KEY);
  await SecureStore.deleteItemAsync(USER_KEY);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(async () => {
    setSession(null);
    setUser(null);
    await clearStorage();
  }, []);

  // Restore the saved session on app start (works offline)
  useEffect(() => {
    async function restore() {
      try {
        const token = await SecureStore.getItemAsync(TOKEN_KEY);
        const expires = await SecureStore.getItemAsync(EXPIRES_KEY);
        const savedUser = await SecureStore.getItemAsync(USER_KEY);

        const expired = expires ? Number(expires) * 1000 < Date.now() : true;

        if (token && savedUser && !expired) {
          setSession(token, () => {
            logout();
          });
          setUser(JSON.parse(savedUser));
        } else if (token || savedUser) {
          await clearStorage();
        }
      } catch {
        await clearStorage();
      } finally {
        setLoading(false);
      }
    }
    restore();
  }, [logout]);

  const login = useCallback(
    async (email: string, password: string) => {
      const session = await api<LoginResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });

      // The token must be set before calling /auth/me
      setSession(session.accessToken, () => {
        logout();
      });

      try {
        const me = await api<User>("/auth/me");
        await SecureStore.setItemAsync(TOKEN_KEY, session.accessToken);
        await SecureStore.setItemAsync(EXPIRES_KEY, String(session.expiresAt));
        await SecureStore.setItemAsync(USER_KEY, JSON.stringify(me));
        setUser(me);
      } catch (error) {
        setSession(null);
        throw error;
      }
    },
    [logout]
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      await api("/auth/register", {
        method: "POST",
        body: JSON.stringify({ name, email, password }),
      });
      await login(email, password);
    },
    [login]
  );

  const value = useMemo(
    () => ({ user, loading, login, register, logout }),
    [user, loading, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}

export { ApiError };
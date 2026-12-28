import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import authService from "../features/auth/authService";

import AuthContext from "./authContext";

// Share the initial refresh request across React StrictMode effect runs.
// This matters because the backend rotates refresh tokens and detects reuse.
let sessionInitializationPromise = null;

const initializeSession = () => {
  if (!sessionInitializationPromise) {
    sessionInitializationPromise = authService.refreshSession();
  }

  return sessionInitializationPromise;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [sessionExpiresAt, setSessionExpiresAt] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const updateSession = useCallback((sessionData) => {
    setUser(sessionData?.user ?? null);
    setSessionExpiresAt(sessionData?.sessionExpiresAt ?? null);
  }, []);

  useEffect(() => {
    let isMounted = true;

    const restoreSession = async () => {
      try {
        const sessionData = await initializeSession();

        if (isMounted) {
          updateSession(sessionData);
        }
      } catch {
        if (isMounted) {
          updateSession(null);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    restoreSession();

    return () => {
      isMounted = false;
    };
  }, [updateSession]);

  const register = useCallback(async (userData) => {
    return authService.register(userData);
  }, []);

  const login = useCallback(async (credentials) => {
    const sessionData = await authService.login(credentials);

    updateSession(sessionData);
    sessionInitializationPromise = Promise.resolve(sessionData);

    return sessionData;
  }, [updateSession]);

  const refreshSession = useCallback(async () => {
    const sessionData = await authService.refreshSession();

    updateSession(sessionData);
    sessionInitializationPromise = Promise.resolve(sessionData);

    return sessionData;
  }, [updateSession]);

  const logout = useCallback(async () => {
    const response = await authService.logout();

    updateSession(null);
    sessionInitializationPromise = null;

    return response;
  }, [updateSession]);

  const value = useMemo(() => ({
    user,
    sessionExpiresAt,
    isLoading,
    isAuthenticated: Boolean(user),
    register,
    login,
    refreshSession,
    logout,
  }), [
    user,
    sessionExpiresAt,
    isLoading,
    register,
    login,
    refreshSession,
    logout,
  ]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

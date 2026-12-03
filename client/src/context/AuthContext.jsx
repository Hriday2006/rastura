import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiFetch, setAccessToken, tryRefresh, getAccessToken } from '../api/client';

const AuthContext = createContext(null);

export const ROLE_HOME = {
  ADMIN: '/admin',
  CHEF: '/kitchen',
  WAITER: '/waiter',
  CUSTOMER: '/menu',
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      const refreshed = await tryRefresh();
      if (!active) return;
      if (refreshed?.user) {
        setUser(refreshed.user);
        setToken(refreshed.accessToken);
      } else {
        setUser(null);
        setToken(null);
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email, password) => {
    const data = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setAccessToken(data.accessToken);
    setToken(data.accessToken);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (name, email, password) => {
    const data = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: { name, email, password },
    });
    setAccessToken(data.accessToken);
    setToken(data.accessToken);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setAccessToken(null);
      setToken(null);
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token: token || getAccessToken(),
        loading,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}


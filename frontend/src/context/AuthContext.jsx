import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authMeta, setAuthMeta] = useState({
    turnstileSiteKey: import.meta.env.VITE_TURNSTILE_SITE_KEY || null,
    googleOAuthEnabled: false,
  });

  const bootstrap = useCallback(async () => {
    try {
      const csrfRes = await api.get('/auth/csrf-token');
      setAuthMeta({
        turnstileSiteKey:
          csrfRes.turnstileSiteKey || import.meta.env.VITE_TURNSTILE_SITE_KEY || null,
        googleOAuthEnabled: Boolean(csrfRes.googleOAuthEnabled),
      });
    } catch {
      // Ignore if backend unreachable during initial boot
    }

    try {
      const me = await api.get('/auth/me');
      setUser(me.user || null);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  const login = async (payload) => {
    const data = await api.post('/auth/login', payload);
    setUser(data.user);
    return data.user;
  };

  const register = async (payload) => {
    const data = await api.post('/auth/register', payload);
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout', {});
    } finally {
      setUser(null);
    }
  };

  const updateProfile = async (fullName) => {
    const data = await api.put('/auth/profile', { fullName });
    setUser(data.user);
    return data.user;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authMeta,
        login,
        register,
        logout,
        updateProfile,
        refreshUser: bootstrap,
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

import { createContext, useContext, useEffect, useState } from 'react';
import { authApi } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(() => {
    try {
      const saved = localStorage.getItem('mlms_admin');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('mlms_token')));

  useEffect(() => {
    const token = localStorage.getItem('mlms_token');
    if (!token) {
      setLoading(false);
      return;
    }

    authApi
      .me()
      .then((res) => {
        setAdmin(res.admin);
        localStorage.setItem('mlms_admin', JSON.stringify(res.admin));
      })
      .catch(() => {
        localStorage.removeItem('mlms_token');
        localStorage.removeItem('mlms_admin');
        setAdmin(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const register = async (name, email, password) => {
    const res = await authApi.register({ name, email, password });
    localStorage.setItem('mlms_token', res.token);
    localStorage.setItem('mlms_admin', JSON.stringify(res.admin));
    setAdmin(res.admin);
    return res.admin;
  };

  const login = async (email, password) => {
    const res = await authApi.login({ email, password });
    localStorage.setItem('mlms_token', res.token);
    localStorage.setItem('mlms_admin', JSON.stringify(res.admin));
    setAdmin(res.admin);
    return res.admin;
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Ignore network errors during logout
    } finally {
      localStorage.removeItem('mlms_token');
      localStorage.removeItem('mlms_admin');
      setAdmin(null);
    }
  };

  return (
    <AuthContext.Provider value={{ admin, loading, register, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

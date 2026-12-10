import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authService } from '../services/ecommerceServices';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const savedToken = localStorage.getItem('edkart_auth_token');
    const savedUser = localStorage.getItem('edkart_user');

    if (savedToken && savedUser) {
      try {
        setToken(savedToken);
        setUser(JSON.parse(savedUser));
      } catch (e) {
        localStorage.removeItem('edkart_auth_token');
        localStorage.removeItem('edkart_user');
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const handleSessionExpired = () => {
      setUser(null);
      setToken(null);
      window.dispatchEvent(new CustomEvent('edkart:logout'));
    };
    window.addEventListener('edkart:session_expired', handleSessionExpired);
    return () => window.removeEventListener('edkart:session_expired', handleSessionExpired);
  }, []);

  const login = useCallback(async (email, password) => {
    setLoading(true);
    try {
      const res = await authService.login(email, password);
      setUser(res.user);
      setToken(res.token);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('edkart:login', { detail: { user: res.user } }));
      }
      return res;
    } finally {
      setLoading(false);
    }
  }, []);

  const register = useCallback(async (registerData) => {
    setLoading(true);
    try {
      const res = await authService.register(registerData);
      setUser(res.user);
      setToken(res.token);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('edkart:login', { detail: { user: res.user } }));
      }
      return res;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    await authService.logout();
    setUser(null);
    setToken(null);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('edkart:logout'));
    }
  }, []);

  const value = {
    user,
    token,
    isAuthenticated: !!token && !!user,
    isAdmin: user?.role === 'ADMIN',
    isSeller: user?.role === 'SELLER',
    role: user?.role || 'GUEST',
    loading,
    login,
    register,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};

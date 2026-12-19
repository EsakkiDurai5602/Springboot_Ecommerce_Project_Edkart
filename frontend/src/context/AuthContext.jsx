import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authService } from '../services/ecommerceServices';
import apiClient from '../services/apiClient';
import { connectRealtimeSync, disconnectRealtimeSync } from '../utils/liveSync';

const AuthContext = createContext(null);

const isJwtExpired = (token) => {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const payloadJson = atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'));
    const payload = JSON.parse(payloadJson);
    if (!payload.exp) return false;
    return payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const savedToken = localStorage.getItem('edkart_auth_token');
    const savedUser = localStorage.getItem('edkart_user');

    if (savedToken && savedUser && !isJwtExpired(savedToken)) {
      try {
        const parsedUser = JSON.parse(savedUser);
        setToken(savedToken);
        setUser(parsedUser);
        // Verify active session with backend for real signed JWTs without blocking initial render
        if (savedToken.split('.').length === 3) {
          apiClient.get('/auth/me')
            .then((res) => {
              if (active && res.data?.id) {
                setUser(res.data);
                localStorage.setItem('edkart_user', JSON.stringify(res.data));
              }
            })
            .catch((err) => {
              if (active && err?.status === 401) {
                localStorage.removeItem('edkart_auth_token');
                localStorage.removeItem('edkart_user');
                setUser(null);
                setToken(null);
              }
            });
        }
      } catch {
        localStorage.removeItem('edkart_auth_token');
        localStorage.removeItem('edkart_user');
      }
    } else if (savedToken || savedUser) {
      localStorage.removeItem('edkart_auth_token');
      localStorage.removeItem('edkart_user');
    }
    setLoading(false);

    return () => {
      active = false;
    };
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

  useEffect(() => {
    if (token) {
      connectRealtimeSync(token);
    } else {
      disconnectRealtimeSync();
    }
    return () => {
      disconnectRealtimeSync();
    };
  }, [token]);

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

import * as SecureStore from 'expo-secure-store';
import { apiClient, TOKEN_STORAGE_KEY } from '../api/client';
import { User } from '../types';

export interface AuthPayload {
  token: string;
  user?: User;
  id?: number;
  email?: string;
  fullName?: string;
  role?: 'USER' | 'SELLER' | 'ADMIN';
  sellerId?: number | null;
}

export const authService = {
  async login(email: string, password: string): Promise<{ token: string; user: User }> {
    const res = await apiClient.post<AuthPayload>('/auth/login', { email: email.trim(), password });
    const data = res.data;
    const token = data.token;
    await SecureStore.setItemAsync(TOKEN_STORAGE_KEY, token);
    const user: User = data.user || {
      id: Number(data.id),
      email: data.email || email.trim(),
      fullName: data.fullName || email.split('@')[0],
      role: data.role || 'USER',
      sellerId: data.sellerId ?? null,
    };
    return { token, user };
  },

  async sendSignupOtp(email: string) {
    const res = await apiClient.post('/auth/signup/send-otp', { email: email.trim() });
    return res.data;
  },

  async register(payload: { fullName: string; email: string; password: string; otp?: string; role?: string }): Promise<{ token: string; user: User }> {
    const res = await apiClient.post<AuthPayload>('/auth/register', payload);
    const data = res.data;
    await SecureStore.setItemAsync(TOKEN_STORAGE_KEY, data.token);
    const user: User = data.user || {
      id: Number(data.id),
      email: data.email || payload.email,
      fullName: data.fullName || payload.fullName,
      role: data.role || 'USER',
      sellerId: data.sellerId ?? null,
    };
    return { token: data.token, user };
  },

  async sendForgotPasswordOtp(email: string) {
    const res = await apiClient.post('/auth/forgot-password/send-otp', { email: email.trim() });
    return res.data;
  },

  async verifyForgotPasswordOtp(email: string, otp: string) {
    const res = await apiClient.post('/auth/forgot-password/verify-otp', { email: email.trim(), otp: otp.trim() });
    return res.data;
  },

  async resetPassword(email: string, otp: string, newPassword: string) {
    const res = await apiClient.post('/auth/forgot-password/reset', {
      email: email.trim(),
      otp: otp.trim(),
      newPassword,
    });
    return res.data;
  },

  async getCurrentUser(): Promise<User> {
    const res = await apiClient.get<User>('/auth/me');
    return res.data;
  },

  async getStoredToken(): Promise<string | null> {
    return SecureStore.getItemAsync(TOKEN_STORAGE_KEY);
  },

  async clearToken(): Promise<void> {
    await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEY);
  },
};

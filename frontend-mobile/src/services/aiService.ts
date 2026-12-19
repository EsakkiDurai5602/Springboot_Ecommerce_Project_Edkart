import { aiApiClient, apiClient } from '../api/client';
import { AiChatResponse } from '../types';

export const aiService = {
  async chat(message: string, conversationId?: string | null): Promise<AiChatResponse> {
    const res = await aiApiClient.post<AiChatResponse>('/chat', {
      message,
      conversation_id: conversationId || undefined,
    });
    return res.data;
  },

  async getConversations() {
    const res = await aiApiClient.get('/conversations');
    return Array.isArray(res.data) ? res.data : res.data?.conversations || [];
  },

  async getConversation(id: string) {
    const res = await aiApiClient.get(`/conversations/${id}`);
    return res.data;
  },

  async deleteConversation(id: string) {
    await aiApiClient.delete(`/conversations/${id}`);
  },
};

export const sellerService = {
  async getAnalytics(period = 'ALL_TIME') {
    const res = await apiClient.get('/seller/analytics', { params: { period } });
    return res.data;
  },
  async getProducts() {
    const res = await apiClient.get('/seller/products');
    return Array.isArray(res.data) ? res.data : [];
  },
  async getLowStock() {
    const res = await apiClient.get('/seller/inventory/low-stock');
    return Array.isArray(res.data) ? res.data : [];
  },
  async updateStock(productId: number, stock: number) {
    const res = await apiClient.put(`/seller/products/${productId}/stock`, { stock });
    return res.data;
  },
  async getOrders() {
    const res = await apiClient.get('/seller/orders');
    return Array.isArray(res.data) ? res.data : [];
  },
  async getDiscounts() {
    const res = await apiClient.get('/seller/discounts');
    return Array.isArray(res.data) ? res.data : [];
  },
};

export const adminService = {
  async getAnalytics() {
    const res = await apiClient.get('/admin/analytics');
    return res.data;
  },
  async getOrders() {
    const res = await apiClient.get('/orders');
    return Array.isArray(res.data) ? res.data : [];
  },
  async getCoupons() {
    const res = await apiClient.get('/admin/coupons');
    return Array.isArray(res.data) ? res.data : [];
  },
  async getAfterSales() {
    const res = await apiClient.get('/admin/after-sales');
    return Array.isArray(res.data) ? res.data : [];
  },
};

import { apiClient } from '../api/client';
import { cacheCartSnapshot } from '../database/offlineDb';
import { CartResponse } from '../types';

export const cartService = {
  async getCart(): Promise<CartResponse> {
    const res = await apiClient.get<CartResponse>('/cart');
    cacheCartSnapshot(res.data).catch(() => {});
    return res.data;
  },

  async getSelectedCart(): Promise<CartResponse> {
    const res = await apiClient.get<CartResponse>('/cart/selected');
    return res.data;
  },

  async addItem(productId: number, quantity = 1): Promise<CartResponse> {
    const res = await apiClient.post<CartResponse>('/cart/items', { productId, quantity });
    cacheCartSnapshot(res.data).catch(() => {});
    return res.data;
  },

  async updateItem(itemId: number, quantity: number): Promise<CartResponse> {
    const res = await apiClient.put<CartResponse>(`/cart/items/${itemId}`, { quantity });
    cacheCartSnapshot(res.data).catch(() => {});
    return res.data;
  },

  async toggleSelection(itemId: number, selected: boolean): Promise<CartResponse> {
    const res = await apiClient.patch<CartResponse>(`/cart/items/${itemId}/select`, { selected });
    cacheCartSnapshot(res.data).catch(() => {});
    return res.data;
  },

  async selectAll(selected: boolean): Promise<CartResponse> {
    const res = await apiClient.patch<CartResponse>('/cart/select-all', { selected });
    cacheCartSnapshot(res.data).catch(() => {});
    return res.data;
  },

  async removeItem(itemId: number): Promise<CartResponse> {
    const res = await apiClient.delete<CartResponse>(`/cart/items/${itemId}`);
    cacheCartSnapshot(res.data).catch(() => {});
    return res.data;
  },

  async clearCart(): Promise<void> {
    await apiClient.delete('/cart');
  },
};

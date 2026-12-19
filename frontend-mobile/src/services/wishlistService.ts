import { apiClient } from '../api/client';
import { CartResponse, WishlistResponse } from '../types';

export const wishlistService = {
  async getWishlist(): Promise<WishlistResponse> {
    const res = await apiClient.get<WishlistResponse>('/wishlist');
    return res.data;
  },

  async addItem(productId: number): Promise<WishlistResponse> {
    const res = await apiClient.post<WishlistResponse>('/wishlist/items', { productId });
    return res.data;
  },

  async removeItem(productId: number): Promise<WishlistResponse> {
    const res = await apiClient.delete<WishlistResponse>(`/wishlist/items/${productId}`);
    return res.data;
  },

  async clearWishlist(): Promise<WishlistResponse> {
    const res = await apiClient.delete<WishlistResponse>('/wishlist');
    return res.data;
  },

  async moveToCart(productId: number, quantity = 1): Promise<{ wishlist: WishlistResponse; cart: CartResponse }> {
    const res = await apiClient.post(`/wishlist/items/${productId}/move-to-cart`, { quantity });
    return res.data;
  },

  async copyToCart(productId: number, quantity = 1): Promise<{ wishlist: WishlistResponse; cart: CartResponse }> {
    const res = await apiClient.post(`/wishlist/items/${productId}/copy-to-cart`, { quantity });
    return res.data;
  },
};

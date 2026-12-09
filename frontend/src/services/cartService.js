import apiClient from './apiClient';

export const cartService = {
  getCart: async () => {
    const res = await apiClient.get('/cart');
    return res.data;
  },

  addItem: async (productId, quantity) => {
    const res = await apiClient.post('/cart/items', { productId, quantity });
    return res.data;
  },

  updateItem: async (itemId, quantity) => {
    const res = await apiClient.put(`/cart/items/${itemId}`, { quantity });
    return res.data;
  },

  removeItem: async (itemId) => {
    const res = await apiClient.delete(`/cart/items/${itemId}`);
    return res.data;
  },

  clearCart: async () => {
    await apiClient.delete('/cart');
  },
};

import apiClient from './apiClient';

export const cartService = {
  getCart: async () => {
    const res = await apiClient.get('/cart');
    return res.data;
  },

  getSelectedCart: async () => {
    const res = await apiClient.get('/cart/selected');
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

  toggleSelection: async (itemId, selected) => {
    const res = await apiClient.patch(`/cart/items/${itemId}/select`, { selected });
    return res.data;
  },

  selectAll: async (selected) => {
    const res = await apiClient.patch('/cart/select-all', { selected });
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

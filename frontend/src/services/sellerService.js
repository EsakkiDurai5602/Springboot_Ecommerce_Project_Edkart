import apiClient from './apiClient';

export const sellerService = {
  getProfile: async () => {
    const res = await apiClient.get('/seller/profile');
    return res.data;
  },

  getProducts: async () => {
    const res = await apiClient.get('/seller/products');
    return res.data || [];
  },

  createProduct: async (productData) => {
    const res = await apiClient.post('/seller/products', productData);
    return res.data;
  },

  updateProduct: async (id, updatedFields) => {
    const res = await apiClient.put(`/seller/products/${id}`, updatedFields);
    return res.data;
  },

  updateStock: async (id, newStock) => {
    const res = await apiClient.put(`/seller/products/${id}/stock`, { stock: Number(newStock) });
    return res.data;
  },

  getInventory: async () => {
    const res = await apiClient.get('/seller/inventory');
    return res.data || [];
  },

  getOrders: async () => {
    const res = await apiClient.get('/seller/orders');
    return res.data || [];
  },

  updateOrderStatus: async (orderNo, status) => {
    const res = await apiClient.put(`/seller/orders/${orderNo}/status`, { status });
    return res.data;
  },

  getAnalytics: async (period = 'ALL_TIME') => {
    const res = await apiClient.get(`/seller/analytics?period=${period}`);
    return res.data;
  },
};

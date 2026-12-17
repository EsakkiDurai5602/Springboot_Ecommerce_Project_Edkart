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

  uploadProductImage: async (file, onProgress) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post('/seller/uploads/image', formData, {
      onUploadProgress: (event) => {
        if (onProgress && event.total) {
          onProgress(Math.round((event.loaded * 100) / event.total));
        }
      },
    });
    return res.data?.url;
  },

  deleteUploadedImage: async (url) => {
    const res = await apiClient.delete('/seller/uploads/image', { params: { url } });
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

  confirmCodCollection: async (orderNo) => {
    const res = await apiClient.post(`/seller/orders/${orderNo}/collect-cod`);
    return res.data;
  },

  getAfterSalesCases: async () => {
    const res = await apiClient.get('/seller/after-sales');
    return res.data || [];
  },

  decideAfterSalesCase: async (caseId, approved, note = '') => {
    const res = await apiClient.put(`/seller/after-sales/${caseId}/decision`, { approved, note });
    return res.data;
  },

  receiveReturn: async (caseId, restock, note = '') => {
    const res = await apiClient.put(`/seller/after-sales/${caseId}/received`, { restock, note });
    return res.data;
  },

  recordCodRefund: async (caseId, refundReference) => {
    const res = await apiClient.post(`/seller/after-sales/${caseId}/cod-refund`, { refundReference });
    return res.data;
  },

  retryRefund: async (caseId) => {
    const res = await apiClient.post(`/seller/after-sales/${caseId}/refund/retry`);
    return res.data;
  },

  getAnalytics: async (period = 'ALL_TIME') => {
    const res = await apiClient.get(`/seller/analytics?period=${period}`);
    return res.data;
  },

  getDiscounts: async (status = null) => {
    const res = await apiClient.get('/seller/discounts', { params: status ? { status } : undefined });
    return res.data || [];
  },

  createDiscount: async (payload) => {
    const res = await apiClient.post('/seller/discounts', payload);
    return res.data || [];
  },

  updateDiscount: async (discountId, payload) => {
    const res = await apiClient.put(`/seller/discounts/${discountId}`, payload);
    return res.data;
  },

  deactivateDiscount: async (discountId) => {
    const res = await apiClient.delete(`/seller/discounts/${discountId}`);
    return res.data;
  },
};

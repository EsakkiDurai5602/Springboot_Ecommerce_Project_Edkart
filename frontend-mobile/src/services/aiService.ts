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

function normalizePortalOrderItem(raw: any) {
  return {
    id: Number(raw?.id || 0),
    productId: raw?.productId ?? raw?.product?.id,
    name: String(raw?.name || raw?.productName || raw?.product?.name || 'Product'),
    quantity: Number(raw?.quantity || 1),
    price: Number(raw?.price ?? raw?.unitPrice ?? raw?.product?.price ?? 0),
    imageUrl: raw?.imageUrl || raw?.image || raw?.product?.images?.[0]?.url || raw?.product?.imageUrl,
    fulfillmentStatus: String(raw?.fulfillmentStatus || raw?.status || 'PROCESSING').toUpperCase(),
  };
}

function normalizePortalOrder(raw: any) {
  const rawItems = Array.isArray(raw?.orderItem)
    ? raw.orderItem
    : Array.isArray(raw?.items)
      ? raw.items
      : [];
  const orderNo = String(raw?.orderNo || raw?.orderNumber || raw?.id || '');
  const status = String(raw?.orderStatus || raw?.status || 'PROCESSING').toUpperCase();
  return {
    ...raw,
    orderNo,
    orderNumber: orderNo,
    status,
    orderStatus: status,
    createdAt: raw?.createdAt || raw?.orderDate,
    totalAmount: Number(raw?.totalAmount ?? raw?.total ?? 0),
    items: rawItems.map(normalizePortalOrderItem),
  };
}

export const sellerService = {
  async getProfile() {
    const res = await apiClient.get('/seller/profile');
    return res.data;
  },
  async getAnalytics(period = 'ALL_TIME') {
    const res = await apiClient.get('/seller/analytics', { params: { period } });
    return res.data;
  },
  async getProducts() {
    const res = await apiClient.get('/seller/products');
    return Array.isArray(res.data) ? res.data : [];
  },
  async getLowStock(threshold = 10) {
    const res = await apiClient.get('/seller/inventory/low-stock', { params: { threshold } });
    return Array.isArray(res.data) ? res.data : [];
  },
  async createProduct(payload: any) {
    const res = await apiClient.post('/seller/products', payload);
    return res.data;
  },
  async updateProduct(productId: number, payload: any) {
    const res = await apiClient.put(`/seller/products/${productId}`, payload);
    return res.data;
  },
  async updateStock(productId: number, stock: number) {
    const res = await apiClient.put(`/seller/products/${productId}/stock`, { stock });
    return res.data;
  },
  async deleteProduct(productId: number) {
    const res = await apiClient.delete(`/seller/products/${productId}`);
    return res.data;
  },
  async getOrders() {
    const res = await apiClient.get('/seller/orders');
    return Array.isArray(res.data) ? res.data.map(normalizePortalOrder) : [];
  },
  async updateOrderStatus(orderNo: string, status: 'SHIPPED' | 'DELIVERED') {
    const res = await apiClient.put(`/seller/orders/${encodeURIComponent(orderNo)}/status`, { status });
    return normalizePortalOrder(res.data);
  },
  async confirmCodCollection(orderNo: string) {
    const res = await apiClient.post(`/seller/orders/${encodeURIComponent(orderNo)}/collect-cod`);
    return normalizePortalOrder(res.data);
  },
  async getAfterSales() {
    const res = await apiClient.get('/seller/after-sales');
    return Array.isArray(res.data) ? res.data : [];
  },
  async decideAfterSales(caseId: number, approved: boolean, note = '') {
    const res = await apiClient.put(`/seller/after-sales/${caseId}/decision`, { approved, note });
    return res.data;
  },
  async receiveReturn(caseId: number, restock: boolean, note = '') {
    const res = await apiClient.put(`/seller/after-sales/${caseId}/received`, { restock, note });
    return res.data;
  },
  async getDiscounts(status?: string) {
    const res = await apiClient.get('/seller/discounts', { params: status ? { status } : undefined });
    return Array.isArray(res.data) ? res.data : [];
  },
  async createDiscount(payload: any) {
    const res = await apiClient.post('/seller/discounts', payload);
    return res.data;
  },
  async deactivateDiscount(discountId: number) {
    const res = await apiClient.delete(`/seller/discounts/${discountId}`);
    return res.data;
  },
};

export const adminService = {
  async getAnalytics() {
    const res = await apiClient.get('/admin/analytics');
    return res.data;
  },
  async getOrders() {
    const res = await apiClient.get('/orders');
    return Array.isArray(res.data) ? res.data.map(normalizePortalOrder) : [];
  },
  async getCoupons() {
    const res = await apiClient.get('/admin/coupons');
    return Array.isArray(res.data) ? res.data : [];
  },
  async createCoupon(dto: any) {
    const res = await apiClient.post('/admin/coupons', dto);
    return res.data;
  },
  async deleteCoupon(id: number) {
    await apiClient.delete(`/admin/coupons/${id}`);
  },
  async getAfterSales() {
    const res = await apiClient.get('/admin/after-sales');
    return Array.isArray(res.data) ? res.data : [];
  },
  async getUsers(q?: string, status?: string) {
    const res = await apiClient.get('/admin/users', { params: { q: q || undefined, status: status || undefined } });
    return Array.isArray(res.data) ? res.data : [];
  },
  async getUserDetails(userId: number) {
    const res = await apiClient.get(`/admin/users/${userId}`);
    return res.data;
  },
  async updateUserStatus(userId: number, status: string, reason = '') {
    const res = await apiClient.put(`/admin/users/${userId}/status`, { status, reason });
    return res.data;
  },
  async getSellers(q?: string, status?: string) {
    const res = await apiClient.get('/admin/sellers', { params: { q: q || undefined, status: status || undefined } });
    return Array.isArray(res.data) ? res.data : [];
  },
  async getSellerDetails(sellerId: number) {
    const res = await apiClient.get(`/admin/sellers/${sellerId}`);
    return res.data;
  },
  async updateSellerStatus(sellerId: number, status: string, reason = '') {
    const res = await apiClient.put(`/admin/sellers/${sellerId}/status`, { status, reason });
    return res.data;
  },
  async getReports(status?: string) {
    const res = await apiClient.get('/admin/reports', { params: { status: status || undefined } });
    return Array.isArray(res.data) ? res.data : [];
  },
  async getProducts() {
    const res = await apiClient.get('/products', { params: { size: 100 } });
    return Array.isArray(res.data?.products) ? res.data.products : Array.isArray(res.data) ? res.data : [];
  },
  async deleteProduct(productId: number) {
    await apiClient.delete(`/products/${productId}`);
  },
  async resolveReport(reportId: number, status: string, accountAction = 'NONE', adminNote = '', durationDays?: number) {
    const res = await apiClient.put(`/admin/reports/${reportId}/resolve`, { status, accountAction, adminNote, durationDays });
    return res.data;
  },
};

export const reportService = {
  async reportProduct(productId: number, reasonCode: string, description: string, severity = 'MEDIUM') {
    const res = await apiClient.post('/reports/product', { productId, reasonCode, severity, description });
    return res.data;
  },
  async reportSeller(sellerId: number, reasonCode: string, description: string, severity = 'MEDIUM') {
    const res = await apiClient.post('/reports/seller', { sellerId, reasonCode, severity, description });
    return res.data;
  },
  async reportUser(userId: number, reasonCode: string, description: string, severity = 'MEDIUM') {
    const res = await apiClient.post('/reports/user', { userId, reasonCode, severity, description });
    return res.data;
  },
  async getMyReports() {
    const res = await apiClient.get('/reports/my');
    return Array.isArray(res.data) ? res.data : [];
  },
  async getMyStatus() {
    const res = await apiClient.get('/reports/my-status');
    return res.data;
  },
  async getPublicSellerStore(sellerId: number) {
    const res = await apiClient.get(`/sellers/${sellerId}/public`);
    return res.data;
  },
};

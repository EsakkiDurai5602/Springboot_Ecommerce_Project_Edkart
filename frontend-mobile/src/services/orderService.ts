import { apiClient } from '../api/client';
import { CouponValidationResult, DeliveryAddress, Order } from '../types';

function normalizeOrderItem(raw: any) {
  const imageUrl =
    raw?.imageUrl ||
    raw?.image ||
    raw?.product?.images?.[0]?.url ||
    raw?.product?.imageUrl ||
    undefined;
  return {
    id: Number(raw?.id || 0),
    productId: raw?.productId ?? raw?.product?.id,
    name: String(raw?.name || raw?.productName || raw?.product?.name || 'Product'),
    quantity: Number(raw?.quantity || 1),
    price: Number(raw?.price ?? raw?.unitPrice ?? raw?.product?.price ?? 0),
    imageUrl,
    status: String(raw?.fulfillmentStatus || raw?.status || 'PROCESSING').toUpperCase(),
    fulfillmentStatus: String(raw?.fulfillmentStatus || raw?.status || 'PROCESSING').toUpperCase(),
  };
}

function normalizeOrder(raw: any): Order {
  const rawItems = Array.isArray(raw?.orderItem)
    ? raw.orderItem
    : Array.isArray(raw?.items)
      ? raw.items
      : [];
  const status = String(raw?.orderStatus || raw?.status || 'PROCESSING').toUpperCase();
  const orderNo = String(raw?.orderNo || raw?.orderNumber || raw?.id || '');
  return {
    ...raw,
    orderNo,
    orderNumber: orderNo,
    status,
    orderStatus: status,
    createdAt: raw?.createdAt || raw?.orderDate,
    orderDate: raw?.orderDate || raw?.createdAt,
    totalAmount: Number(raw?.totalAmount ?? raw?.total ?? 0),
    items: rawItems.map(normalizeOrderItem),
  };
}

export const orderService = {
  async getMyOrders(): Promise<Order[]> {
    const res = await apiClient.get<any[]>('/orders/my-orders');
    return Array.isArray(res.data) ? res.data.map(normalizeOrder) : [];
  },

  async getOrderByNo(orderNo: string): Promise<Order> {
    const res = await apiClient.get<any>(`/orders/${encodeURIComponent(orderNo)}`);
    return normalizeOrder(res.data);
  },

  async createOrder(payload: unknown): Promise<{ orderNo: string }> {
    const res = await apiClient.post<{ orderNo: string }>('/orders', payload);
    return res.data;
  },

  async validateCoupon(code: string, subtotal: number): Promise<CouponValidationResult> {
    const res = await apiClient.post<CouponValidationResult>('/coupons/validate', {
      code: code.trim().toUpperCase(),
      subtotal,
    });
    return res.data;
  },

  async getPaymentConfig(): Promise<{ enabled: boolean; testMode: boolean; keyId: string | null }> {
    const res = await apiClient.get('/payments/config');
    return res.data;
  },

  async createRazorpayOrder(payload: unknown) {
    const res = await apiClient.post('/payments/razorpay/create-order', payload);
    return res.data;
  },

  async verifyRazorpayPayment(payload: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
    orderRequest: unknown;
  }): Promise<{ orderNo: string }> {
    const res = await apiClient.post<{ orderNo: string }>('/payments/razorpay/verify', payload);
    return res.data;
  },

  async recordRazorpayFailure(payload: {
    razorpayOrderId?: string;
    razorpayPaymentId?: string;
    errorCode?: string;
    errorDescription?: string;
  }) {
    await apiClient.post('/payments/razorpay/failure', payload);
  },

  async requestAfterSales(payload: {
    orderNo: string;
    caseType: 'CANCELLATION' | 'RETURN';
    reasonCode: string;
    customerNote?: string;
    items: { orderItemId: number; quantity: number }[];
  }) {
    const res = await apiClient.post('/after-sales/cases', payload);
    return res.data;
  },

  async getMyAfterSalesCases() {
    const res = await apiClient.get('/after-sales/cases/my');
    return Array.isArray(res.data) ? res.data : [];
  },
};

export const addressService = {
  async getAddresses(): Promise<DeliveryAddress[]> {
    const res = await apiClient.get<DeliveryAddress[]>('/addresses');
    return Array.isArray(res.data) ? res.data : [];
  },

  async addAddress(dto: DeliveryAddress): Promise<DeliveryAddress> {
    const res = await apiClient.post<DeliveryAddress>('/addresses', dto);
    return res.data;
  },

  async updateAddress(id: number, dto: DeliveryAddress): Promise<DeliveryAddress> {
    const res = await apiClient.put<DeliveryAddress>(`/addresses/${id}`, dto);
    return res.data;
  },

  async deleteAddress(id: number): Promise<void> {
    await apiClient.delete(`/addresses/${id}`);
  },

  async setDefault(id: number): Promise<DeliveryAddress> {
    const res = await apiClient.patch<DeliveryAddress>(`/addresses/${id}/default`);
    return res.data;
  },
};

export const profileService = {
  async sendPasswordChangeOtp() {
    const res = await apiClient.post('/profile/password/send-otp');
    return res.data;
  },

  async changePassword(otp: string, newPassword: string) {
    const res = await apiClient.put('/profile/password', { otp, newPassword });
    return res.data;
  },
};

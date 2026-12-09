import { afterEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../services/apiClient';
import { orderService, paymentService } from '../services/ecommerceServices';

describe('customer order history', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.removeItem('edkart_auth_token');
    localStorage.removeItem('edkart_user');
  });

  it('loads the signed-in customer orders from the account endpoint', async () => {
    localStorage.setItem('edkart_auth_token', 'customer-token');
    localStorage.setItem('edkart_user', JSON.stringify({ role: 'USER' }));
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: [{
        id: 21,
        orderNo: 'EDK-ORDER-21',
        status: 'SHIPPED',
        paymentStatus: 'PENDING',
        shippingAddress: 'Main Street, Chennai',
        orderItem: [{ productId: 7, name: 'Laptop', quantity: 1, price: 50000 }],
      }],
    });

    const orders = await orderService.getOrders();

    expect(apiClient.get).toHaveBeenCalledWith('/orders/my-orders');
    expect(orders[0].orderNumber).toBe('EDK-ORDER-21');
    expect(orders[0].orderStatus).toBe('SHIPPED');
    expect(orders[0].paymentStatus).toBe('PENDING');
    expect(orders[0].shippingAddress.street).toBe('Main Street, Chennai');
  });

  it('surfaces API errors instead of showing stale local orders', async () => {
    localStorage.setItem('edkart_auth_token', 'customer-token');
    localStorage.setItem('edkart_user', JSON.stringify({ role: 'USER' }));
    vi.spyOn(apiClient, 'get').mockRejectedValueOnce({
      status: 503,
      message: 'Order service unavailable',
    });

    await expect(orderService.getOrders()).rejects.toMatchObject({
      message: 'Order service unavailable',
    });
  });

  it('loads the signed-in customer payment-attempt history', async () => {
    localStorage.setItem('edkart_auth_token', 'customer-token');
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: [{ razorpayOrderId: 'order_failed', status: 'FAILED', amountInr: 54990 }],
    });

    const attempts = await paymentService.getMyAttempts();

    expect(apiClient.get).toHaveBeenCalledWith('/payments/my-attempts');
    expect(attempts[0].status).toBe('FAILED');
  });
});

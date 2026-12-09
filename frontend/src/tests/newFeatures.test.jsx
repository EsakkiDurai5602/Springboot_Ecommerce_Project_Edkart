import { describe, it, expect, vi, beforeEach } from 'vitest';
import apiClient from '../services/apiClient';
import { authService, addressService, paymentService } from '../services/ecommerceServices';

vi.mock('../services/apiClient', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('OTP Auth, Multi-Address & Razorpay Services', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('requests Amazon SES signup OTP and completes OTP-verified registration', async () => {
    apiClient.post.mockResolvedValueOnce({ data: { success: true, sesEnabled: true } });
    const otpRes = await authService.sendSignupOtp('esakkidurai5600+new@gmail.com');
    expect(otpRes.success).toBe(true);
    expect(apiClient.post).toHaveBeenCalledWith('/auth/signup/send-otp', {
      email: 'esakkidurai5600+new@gmail.com',
    });

    apiClient.post.mockResolvedValueOnce({
      data: {
        token: 'jwt_verified_123',
        user: { id: 9, email: 'esakkidurai5600+new@gmail.com', role: 'USER', emailVerified: true },
      },
    });
    const regRes = await authService.register({
      fullName: 'New User',
      email: 'esakkidurai5600+new@gmail.com',
      password: 'Password@123',
      otp: '123456',
    });
    expect(regRes.success).toBe(true);
    expect(regRes.user.emailVerified).toBe(true);
  });

  it('executes forgot password send-otp, verify-otp, and reset', async () => {
    apiClient.post.mockResolvedValueOnce({ data: { success: true } });
    await authService.sendForgotPasswordOtp('esakkidurai5600+user1@gmail.com');
    expect(apiClient.post).toHaveBeenCalledWith('/auth/forgot-password/send-otp', {
      email: 'esakkidurai5600+user1@gmail.com',
    });

    apiClient.post.mockResolvedValueOnce({ data: { success: true } });
    await authService.verifyForgotPasswordOtp('esakkidurai5600+user1@gmail.com', '654321');
    expect(apiClient.post).toHaveBeenCalledWith('/auth/forgot-password/verify-otp', {
      email: 'esakkidurai5600+user1@gmail.com',
      otp: '654321',
    });

    apiClient.post.mockResolvedValueOnce({ data: { success: true } });
    await authService.resetPassword({
      email: 'esakkidurai5600+user1@gmail.com',
      otp: '654321',
      newPassword: 'NewStrongPassword@1',
    });
    expect(apiClient.post).toHaveBeenCalledWith('/auth/forgot-password/reset', {
      email: 'esakkidurai5600+user1@gmail.com',
      otp: '654321',
      newPassword: 'NewStrongPassword@1',
    });
  });

  it('manages multiple delivery addresses and edits/default selection', async () => {
    apiClient.get.mockResolvedValueOnce({ data: [{ id: 1, label: 'Home', default: true }] });
    const list = await addressService.getAddresses();
    expect(list.length).toBe(1);

    apiClient.put.mockResolvedValueOnce({ data: { id: 1, label: 'Office', city: 'Chennai' } });
    const updated = await addressService.updateAddress(1, { label: 'Office', city: 'Chennai' });
    expect(updated.label).toBe('Office');

    apiClient.patch.mockResolvedValueOnce({ data: { id: 1, default: true } });
    await addressService.setDefaultAddress(1);
    expect(apiClient.patch).toHaveBeenCalledWith('/addresses/1/default');
  });

  it('fetches Razorpay public config and verifies Razorpay order', async () => {
    apiClient.get.mockResolvedValueOnce({ data: { enabled: true, testMode: true, keyId: 'rzp_test_123' } });
    const cfg = await paymentService.getConfig();
    expect(cfg.enabled).toBe(true);
    expect(cfg.testMode).toBe(true);

    apiClient.post.mockResolvedValueOnce({ data: { razorpayOrderId: 'order_abc', amountPaise: 50000 } });
    const rzpOrder = await paymentService.createRazorpayOrder({ items: [{ productId: 1, quantity: 1 }] });
    expect(rzpOrder.razorpayOrderId).toBe('order_abc');
  });
});

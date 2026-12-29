import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Provider } from 'react-redux';
import apiClient from '../services/apiClient';
import { authService, addressService, paymentService, productService, wishlistService } from '../services/ecommerceServices';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { CartProvider, useCart } from '../context/CartContext';
import { ToastProvider } from '../components/ui/Toast';
import { edkartApi } from '../store/edkartApi';
import { store } from '../store/store';
import { ReduxSessionReset } from '../store/ReduxSessionReset';
import { LoginPage } from '../features/auth/LoginPage';
import { RegisterPage } from '../features/auth/RegisterPage';
import { OrdersPage } from '../features/orders/OrdersPage';
import { AdminDashboardPage } from '../features/admin/AdminDashboardPage';
import { SellerProductsPage } from '../features/seller/SellerProductsPage';
import { ProductDetailPage } from '../features/product/ProductDetailPage';
import { CheckoutPage } from '../features/checkout/CheckoutPage';
import { ShopPage } from '../features/shop/ShopPage';
import { WishlistPage } from '../features/wishlist/WishlistPage';
import { SignedOutPage } from '../features/auth/SignedOutPage';
import { SAMPLE_EMAIL_PLACEHOLDERS, getRandomEmailPlaceholder } from '../utils/constants';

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
    store.dispatch(edkartApi.util.resetApiState());
  });

  it('requests Amazon SES signup OTP and completes OTP-verified registration', async () => {
    apiClient.post.mockResolvedValueOnce({ data: { success: true, sesEnabled: true } });
    const otpRes = await authService.sendSignupOtp('newbuyer@example.com');
    expect(otpRes.success).toBe(true);
    expect(apiClient.post).toHaveBeenCalledWith('/auth/signup/send-otp', {
      email: 'newbuyer@example.com',
    });

    apiClient.post.mockResolvedValueOnce({
      data: {
        token: 'jwt_verified_123',
        user: { id: 9, email: 'newbuyer@example.com', role: 'USER', emailVerified: true },
      },
    });
    const regRes = await authService.register({
      fullName: 'New User',
      email: 'newbuyer@example.com',
      password: 'TestUserPass#987',
      otp: '123456',
    });
    expect(regRes.success).toBe(true);
    expect(regRes.user.emailVerified).toBe(true);
  });

  it('executes forgot password send-otp, verify-otp, and reset', async () => {
    apiClient.post.mockResolvedValueOnce({ data: { success: true } });
    await authService.sendForgotPasswordOtp('user1@example.com');
    expect(apiClient.post).toHaveBeenCalledWith('/auth/forgot-password/send-otp', {
      email: 'user1@example.com',
    });

    apiClient.post.mockResolvedValueOnce({ data: { success: true } });
    await authService.verifyForgotPasswordOtp('user1@example.com', '654321');
    expect(apiClient.post).toHaveBeenCalledWith('/auth/forgot-password/verify-otp', {
      email: 'user1@example.com',
      otp: '654321',
    });

    apiClient.post.mockResolvedValueOnce({ data: { success: true } });
    await authService.resetPassword({
      email: 'user1@example.com',
      otp: '654321',
      newPassword: 'NewStrongPassword@1',
    });
    expect(apiClient.post).toHaveBeenCalledWith('/auth/forgot-password/reset', {
      email: 'user1@example.com',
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

  it('uses random non-personal email placeholders on sign in and sign up', () => {
    const sample = getRandomEmailPlaceholder();
    expect(SAMPLE_EMAIL_PLACEHOLDERS).toContain(sample);
    expect(sample.toLowerCase()).not.toContain('@gmail.com');

    const { unmount } = render(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>
    );
    const loginEmailInput = screen.getByLabelText(/email address/i);
    expect(loginEmailInput.getAttribute('placeholder')).toMatch(/@example\.com$/);
    expect(loginEmailInput.getAttribute('placeholder').toLowerCase()).not.toContain('@gmail.com');
    unmount();

    render(
      <MemoryRouter>
        <AuthProvider>
          <RegisterPage />
        </AuthProvider>
      </MemoryRouter>
    );
    const regEmailInput = screen.getByLabelText(/email address/i);
    expect(regEmailInput.getAttribute('placeholder')).toMatch(/@example\.com$/);
    expect(regEmailInput.getAttribute('placeholder').toLowerCase()).not.toContain('@gmail.com');
  });

  it('clears User 1 orders and cart state immediately upon sign out', async () => {
    localStorage.setItem('edkart_auth_token', 'jwt-user-1');
    localStorage.setItem('edkart_user', JSON.stringify({ id: 101, fullName: 'User 1', email: 'user1@example.com', role: 'USER' }));
    localStorage.setItem('edkart_cart', JSON.stringify([{ productId: 1, name: 'Laptop', price: 50000, quantity: 1 }]));

    apiClient.get.mockImplementation((path) => Promise.resolve({
      data: path === '/cart'
        ? {
          items: [
            {
              id: 801,
              productId: 1,
              name: 'Laptop',
              price: 50000,
              quantity: 1,
              stock: 10,
              seller: 'EdKart Verified',
            },
          ],
          totalItems: 1,
          subtotal: 50000,
        }
        : path === '/orders/my-orders'
          ? [
          {
            id: 701,
            orderNumber: 'ORD-USER1-701',
            totalAmount: 50000,
            orderStatus: 'PROCESSING',
            orderDate: '2026-12-09T10:00:00Z',
            orderItems: [],
          },
          ]
        : [],
    }));
    apiClient.post.mockResolvedValue({
      data: {
        items: [
          {
            id: 801,
            productId: 1,
            name: 'Laptop',
            price: 50000,
            quantity: 1,
            stock: 10,
            seller: 'EdKart Verified',
          },
        ],
        totalItems: 1,
        subtotal: 50000,
      },
    });

    const LogoutTester = () => {
      const { logout, isAuthenticated } = useAuth();
      const { totalItems } = useCart();
      return (
        <div>
          <span data-testid="auth-state">{isAuthenticated ? 'in' : 'out'}</span>
          <span data-testid="cart-count">{totalItems}</span>
          <button onClick={logout}>Trigger Sign Out</button>
          <OrdersPage />
        </div>
      );
    };

    render(
      <Provider store={store}>
        <ReduxSessionReset />
        <MemoryRouter>
          <AuthProvider>
            <CartProvider>
              <LogoutTester />
            </CartProvider>
          </AuthProvider>
        </MemoryRouter>
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByText('ORD-USER1-701')).toBeInTheDocument();
    });
    expect(screen.getByTestId('cart-count').textContent).toBe('1');

    fireEvent.click(screen.getByText('Trigger Sign Out'));

    await waitFor(() => {
      expect(screen.getByTestId('auth-state').textContent).toBe('out');
    });
    expect(screen.getByTestId('cart-count').textContent).toBe('0');
    expect(screen.queryByText('ORD-USER1-701')).not.toBeInTheDocument();
    expect(screen.getByText(/sign in to view your orders/i)).toBeInTheDocument();
    expect(Object.keys(store.getState().edkartApi.queries)).toHaveLength(0);
  });

  it('renders the admin performance snapshot in a responsive card layout', async () => {
    localStorage.setItem('edkart_auth_token', 'admin-token');
    localStorage.setItem('edkart_user', JSON.stringify({ id: 1, fullName: 'Store Admin', role: 'ADMIN' }));
    apiClient.get.mockImplementation((path) => {
      if (path === '/admin/analytics') {
        return Promise.resolve({
          data: {
            salesRevenue: 12000,
            completedRefunds: 500,
            grossProfit: null,
            totalStock: 400,
            inventoryValue: null,
          },
        });
      }
      if (path === '/orders') {
        return Promise.resolve({
          data: [{
            id: 1,
            orderNumber: 'EDK-ADMIN-001',
            orderStatus: 'PROCESSING',
            totalAmount: 12000,
            orderDate: '2026-12-09T10:00:00Z',
            customerName: 'Test Customer',
            orderItems: [],
          }],
        });
      }
      return Promise.resolve({ data: [] });
    });

    render(
      <Provider store={store}>
        <MemoryRouter>
          <AuthProvider>
            <AdminDashboardPage />
          </AuthProvider>
        </MemoryRouter>
      </Provider>
    );

    expect(await screen.findByRole('heading', { name: 'Store overview' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Store performance' })).toBeInTheDocument();
    expect(await screen.findByText('EDK-ADMIN-001')).toBeInTheDocument();
    expect(screen.getByText('Completed refunds')).toBeInTheDocument();
    expect(screen.getByText('Restock recommendations')).toBeInTheDocument();
    expect(screen.queryByText('Cost data incomplete')).not.toBeInTheDocument();
  });

  it('blocks checkout when signed out and shows Sign In / Sign Up options on SignedOutPage', () => {
    const { unmount } = render(
      <Provider store={store}>
        <MemoryRouter>
          <AuthProvider>
            <CartProvider>
              <CheckoutPage />
            </CartProvider>
          </AuthProvider>
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByText(/sign in required to buy/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create account/i })).toBeInTheDocument();
    expect(screen.queryByText(/place order/i)).not.toBeInTheDocument();
    unmount();

    render(
      <MemoryRouter>
        <SignedOutPage />
      </MemoryRouter>
    );
    expect(screen.getByText(/you have signed out/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign up/i })).toBeInTheDocument();
  });

  it('does not call /api/cart for SELLER accounts and avoids admin inventory console spam on public catalog', async () => {
    localStorage.setItem('edkart_auth_token', 'seller-token');
    localStorage.setItem('edkart_user', JSON.stringify({ id: 2, fullName: 'Apple Seller', role: 'SELLER' }));

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    apiClient.get.mockResolvedValue({ data: { products: [{ id: 1, name: 'Out item', category: 'Audio', price: 1000, stock: 0, images: [] }] } });

    render(
      <Provider store={store}>
        <MemoryRouter>
          <AuthProvider>
            <CartProvider>
              <div>Seller Session</div>
            </CartProvider>
          </AuthProvider>
        </MemoryRouter>
      </Provider>
    );

    await productService.getProducts();
    expect(apiClient.get).not.toHaveBeenCalledWith('/cart');
    expect(warnSpy).not.toHaveBeenCalledWith(expect.stringContaining('Admin Inventory Alert'), expect.anything(), expect.anything());
    warnSpy.mockRestore();
  });

  it('supports uploading and linking 2 to 5 images with long description on SellerProductsPage', async () => {
    apiClient.get.mockResolvedValueOnce({ data: [] });
    apiClient.post.mockImplementation((url) => {
      if (url === '/seller/uploads/image') {
        return Promise.resolve({ data: { url: '/uploads/seller-2-test.png' } });
      }
      if (url === '/seller/products') {
        return Promise.resolve({
          data: {
            id: 901,
            name: 'Apple iPhone 18 Pro',
            category: 'Smartphones',
            price: 164000,
            costPrice: 150000,
            stock: 3,
            images: [{ url: '/uploads/seller-2-test.png' }, { url: 'https://example.com/2.jpg' }],
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    render(
      <MemoryRouter>
        <SellerProductsPage />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole('button', { name: /add product/i }));
    expect(screen.getByText(/Product Images \(Minimum 2, Maximum 5\)/i)).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Apple iPhone 18 Pro/i), { target: { value: 'Apple iPhone 18 Pro' } });
    fireEvent.change(screen.getByPlaceholderText(/Selling price/i), { target: { value: '164000' } });
    fireEvent.change(screen.getByPlaceholderText(/Your unit cost/i), { target: { value: '150000' } });
    fireEvent.change(screen.getByPlaceholderText(/Opening stock/i), { target: { value: '3' } });
    const longDesc = 'A'.repeat(300);
    fireEvent.change(screen.getByPlaceholderText(/Full product description/i), { target: { value: longDesc } });

    // Upload 1 file
    const fileInput = screen.getByTestId('seller-image-file-input');
    const pngFile = new File(['png'], 'front.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [pngFile] } });
    await waitFor(() => {
      expect(screen.getByTestId('image-count-badge').textContent).toBe('1/5 Images');
    });

    // Validation blocks submit when only 1 image added
    fireEvent.click(screen.getByRole('button', { name: /list product/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/at least 2 product images/i);

    // Add 2nd image via URL
    fireEvent.change(screen.getByLabelText('Add image URL'), { target: { value: 'https://example.com/2.jpg' } });
    fireEvent.click(screen.getByRole('button', { name: /add image url/i }));
    expect(screen.getByTestId('image-count-badge').textContent).toBe('2/5 Images');

    fireEvent.click(screen.getByRole('button', { name: /list product/i }));
    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith(
        '/seller/products',
        expect.objectContaining({
          name: 'Apple iPhone 18 Pro',
          description: longDesc,
          images: [{ url: '/uploads/seller-2-test.png' }, { url: 'https://example.com/2.jpg' }],
        })
      );
    });
  });

  it('navigates product images and opens zoom modal on ProductDetailPage', async () => {
    apiClient.get.mockImplementation((path) => {
      if (path === '/products/77') {
        return Promise.resolve({
          data: {
            id: 77,
            name: 'Gallery Test Phone',
            category: 'Smartphones',
            price: 75000,
            stock: 5,
            rating: 4.9,
            numOfReviews: 0,
            description: 'Gallery product test',
            images: [
              { url: 'https://example.com/front.jpg' },
              { url: 'https://example.com/side.jpg' },
              { url: 'https://example.com/back.jpg' },
            ],
            reviews: [],
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/product/77']}>
          <AuthProvider>
            <CartProvider>
              <Routes>
                <Route path="/product/:id" element={<ProductDetailPage />} />
              </Routes>
            </CartProvider>
          </AuthProvider>
        </MemoryRouter>
      </Provider>
    );

    expect(await screen.findByText('Gallery Test Phone')).toBeInTheDocument();
    expect(screen.getByText(/1\/3/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next image' }));
    expect(screen.getByText(/2\/3/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Enlarge product image' }));
    expect(await screen.findByText(/Gallery Test Phone \(2\/3\)/i)).toBeInTheDocument();
  });

  it('sends clean category/inStock/sortBy params in productService.getProducts and filters in ShopPage', async () => {
    apiClient.get.mockImplementation((path) => {
      if (String(path).startsWith('/products/search')) {
        return Promise.resolve({
          data: {
            products: [
              {
                id: 101,
                name: 'Google Pixel 9 Pro',
                category: 'Smartphones',
                price: 89999,
                stock: 6,
                rating: 4.8,
                numOfReviews: 12,
                seller: 'EdKart Direct',
                images: [{ url: 'https://example.com/pixel.jpg' }],
              },
            ],
            totalItems: 1,
            totalPages: 1,
          },
        });
      }
      return Promise.resolve({ data: { products: [] } });
    });

    await productService.getProducts({ category: 'Smartphones', rating: 0, inStock: true, sortBy: 'price_asc' });
    const searchCall = apiClient.get.mock.calls.find(([p]) => p === '/products/search');
    expect(searchCall?.[1]?.params).toEqual(
      expect.objectContaining({
        category: 'Smartphones',
        inStock: true,
        sortBy: 'price_asc',
      })
    );
    expect(searchCall?.[1]?.params?.ratings).toBeUndefined();

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/shop?category=Smartphones']}>
          <AuthProvider>
            <CartProvider>
              <ShopPage />
            </CartProvider>
          </AuthProvider>
        </MemoryRouter>
      </Provider>
    );

    expect(await screen.findByText('Google Pixel 9 Pro')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /add to cart/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /buy now/i })).toBeInTheDocument();
  });

  it('toggles wishlist items and checks delivery PIN code on ProductDetailPage', async () => {
    apiClient.get.mockImplementation((path) => {
      if (path === '/products/88') {
        return Promise.resolve({
          data: {
            id: 88,
            name: 'MacBook Pro 16 M4',
            category: 'Laptops',
            price: 249900,
            stock: 4,
            rating: 4.9,
            numOfReviews: 8,
            seller: 'Apple Official',
            description: 'Workstation laptop',
            images: [{ url: 'https://example.com/mbp.jpg' }],
            reviews: [],
          },
        });
      }
      if (String(path).startsWith('/products/search')) {
        return Promise.resolve({ data: { products: [] } });
      }
      return Promise.resolve({ data: {} });
    });

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/product/88']}>
          <AuthProvider>
            <CartProvider>
              <Routes>
                <Route path="/product/:id" element={<ProductDetailPage />} />
              </Routes>
            </CartProvider>
          </AuthProvider>
        </MemoryRouter>
      </Provider>
    );

    expect(await screen.findByText('MacBook Pro 16 M4')).toBeInTheDocument();

    const saveBtn = screen.getByRole('button', { name: /add to wishlist/i });
    fireEvent.click(saveBtn);
    expect(wishlistService.isSaved(88)).toBe(true);

    const pinInput = screen.getByLabelText(/check delivery & cod availability/i);
    fireEvent.change(pinInput, { target: { value: '560001' } });
    fireEvent.click(screen.getByRole('button', { name: /^check$/i }));
    expect(await screen.findByText(/free express delivery by/i)).toBeInTheDocument();
  });

  it('warns on large Checkout totals exceeding Razorpay ₹5,00,000 limit and lets user switch to COD', async () => {
    localStorage.setItem('edkart_auth_token', 'buyer-token');
    localStorage.setItem('edkart_user', JSON.stringify({ id: 5, fullName: 'Buyer One', role: 'USER' }));
    apiClient.get.mockImplementation((path) => {
      if (path === '/cart') {
        return Promise.resolve({
          data: {
            items: [
              {
                id: 900,
                productId: 90,
                name: 'Pro Workstation Rig',
                price: 300000,
                quantity: 2,
                category: 'Laptops',
                stock: 5,
                images: [{ url: 'https://example.com/rig.jpg' }],
              },
            ],
            subtotal: 600000,
            totalItems: 2,
          },
        });
      }
      if (path === '/addresses') {
        return Promise.resolve({
          data: [
            {
              id: 11,
              label: 'Home',
              fullName: 'Buyer One',
              phone: '9876543210',
              street: '10 MG Road',
              city: 'Bengaluru',
              state: 'Karnataka',
              pincode: '560001',
              default: true,
            },
          ],
        });
      }
      if (path === '/payments/config') {
        return Promise.resolve({
          data: { enabled: true, testMode: true, keyId: 'rzp_test_abc', maxOrderAmountInr: 500000, upiMaxAmountInr: 100000 },
        });
      }
      return Promise.resolve({ data: [] });
    });

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/checkout']}>
          <AuthProvider>
            <CartProvider>
              <CheckoutPage />
            </CartProvider>
          </AuthProvider>
        </MemoryRouter>
      </Provider>
    );

    expect(await screen.findByText(/exceeds single razorpay transaction limit/i)).toBeInTheDocument();
    const switchBtn = screen.getByRole('button', { name: /switch to cash on delivery/i });
    fireEvent.click(switchBtn);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /place order/i })).toBeInTheDocument();
    });
  });

  it('renders saved wishlist items and removes them on WishlistPage', async () => {
    wishlistService.toggleItem({ id: 55, name: 'Sony WH-1000XM5', category: 'Audio', price: 29990, stock: 8 });
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/wishlist']}>
          <ToastProvider>
            <AuthProvider>
              <CartProvider>
                <WishlistPage />
              </CartProvider>
            </AuthProvider>
          </ToastProvider>
        </MemoryRouter>
      </Provider>
    );
    expect(await screen.findByText('Sony WH-1000XM5')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /clear wishlist/i }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^cancel$/i }));
    fireEvent.click(screen.getByRole('button', { name: /remove sony wh-1000xm5 from wishlist/i }));
    expect(await screen.findByText(/your wishlist is empty/i)).toBeInTheDocument();
  });
});

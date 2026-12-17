import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import apiClient from '../services/apiClient';
import { AuthProvider } from '../context/AuthContext';
import { CartProvider, useCart } from '../context/CartContext';
import { edkartApi } from '../store/edkartApi';
import { store } from '../store/store';
import { SellerDiscountsPage } from '../features/seller/SellerDiscountsPage';
import { AdminCouponsPage } from '../features/admin/AdminCouponsPage';
import { AiAssistantDrawer } from '../components/ai/AiAssistantDrawer';
import { OrdersPage } from '../features/orders/OrdersPage';
import { ReduxSessionReset } from '../store/ReduxSessionReset';
import { emitLiveSync, SYNC_TOPICS } from '../utils/liveSync';
import { sellerService } from '../services/sellerService';
import { adminService } from '../services/ecommerceServices';
import { aiService } from '../services/aiService';

vi.mock('../services/apiClient', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('../services/sellerService', () => ({
  sellerService: {
    getDiscounts: vi.fn(),
    getProducts: vi.fn(),
    createDiscount: vi.fn(),
    updateDiscount: vi.fn(),
    deactivateDiscount: vi.fn(),
  },
}));

vi.mock('../services/ecommerceServices', async () => {
  const actual = await vi.importActual('../services/ecommerceServices');
  return {
    ...actual,
    adminService: {
      ...actual.adminService,
      getCoupons: vi.fn(),
      createCoupon: vi.fn(),
      updateCoupon: vi.fn(),
      deleteCoupon: vi.fn(),
    },
  };
});

vi.mock('../services/aiService', () => ({
  aiService: {
    chat: vi.fn(),
    getConversations: vi.fn(async () => []),
    getConversation: vi.fn(),
    deleteConversation: vi.fn(),
  },
}));

const SelectiveCartHarness = () => {
  const {
    cartItems,
    selectedItemCount,
    selectedSubtotal,
    toggleItemSelection,
    selectAllItems,
    removePurchasedItems,
  } = useCart();

  return (
    <div>
      <span data-testid="total-rows">{cartItems.length}</span>
      <span data-testid="selected-count">{selectedItemCount}</span>
      <span data-testid="selected-subtotal">{selectedSubtotal}</span>
      <span data-testid="remaining-names">{cartItems.map((i) => i.name).join(', ')}</span>
      <button onClick={() => toggleItemSelection(2)}>Toggle Item 2</button>
      <button onClick={() => selectAllItems(false)}>Deselect All</button>
      <button onClick={() => selectAllItems(true)}>Select All</button>
      <button onClick={() => removePurchasedItems([1])}>Complete Selected Checkout</button>
    </div>
  );
};

describe('Selective Cart, Seller Discounts & Admin Coupons', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    store.dispatch(edkartApi.util.resetApiState());
  });

  it('tracks selective item selection, subtotal, and preserves unselected items after checkout', async () => {
    localStorage.setItem('edkart_auth_token', 'jwt-user-selective');
    localStorage.setItem(
      'edkart_user',
      JSON.stringify({ id: 202, email: 'buyer@example.com', role: 'USER' })
    );
    const serverItems = [
      { id: 11, productId: 1, name: 'MacBook Air M3', price: 99990, quantity: 1, selected: true, stock: 5 },
      { id: 12, productId: 2, name: 'Sony WH-1000XM5', price: 24990, quantity: 2, selected: false, stock: 10 },
    ];
    apiClient.get.mockResolvedValue({ data: { items: serverItems, totalItems: 3, subtotal: 99990 } });
    apiClient.patch
      .mockResolvedValueOnce({
        data: {
          items: [
            serverItems[0],
            { ...serverItems[1], selected: true },
          ],
          totalItems: 3,
          subtotal: 149970,
        },
      })
      .mockResolvedValueOnce({
        data: {
          items: serverItems.map((i) => ({ ...i, selected: false })),
          totalItems: 3,
          subtotal: 0,
        },
      })
      .mockResolvedValueOnce({
        data: {
          items: serverItems.map((i) => ({ ...i, selected: true })),
          totalItems: 3,
          subtotal: 149970,
        },
      })
      .mockResolvedValueOnce({
        data: {
          items: [
            serverItems[0],
            { ...serverItems[1], selected: false },
          ],
          totalItems: 3,
          subtotal: 99990,
        },
      });

    render(
      <Provider store={store}>
        <AuthProvider>
          <CartProvider>
            <SelectiveCartHarness />
          </CartProvider>
        </AuthProvider>
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('total-rows').textContent).toBe('2');
    });
    expect(screen.getByTestId('selected-count').textContent).toBe('1');
    expect(screen.getByTestId('selected-subtotal').textContent).toBe('99990');

    // Toggle second item on -> selected subtotal updates to 99990 + 2 * 24990 = 149970
    fireEvent.click(screen.getByText('Toggle Item 2'));
    await waitFor(() => {
      expect(screen.getByTestId('selected-count').textContent).toBe('3');
      expect(screen.getByTestId('selected-subtotal').textContent).toBe('149970');
    });

    // Deselect all -> 0 selected
    fireEvent.click(screen.getByText('Deselect All'));
    await waitFor(() => {
      expect(screen.getByTestId('selected-count').textContent).toBe('0');
      expect(screen.getByTestId('selected-subtotal').textContent).toBe('0');
    });

    // Re-select all, toggle item 2 off, then remove purchased item 1
    fireEvent.click(screen.getByText('Select All'));
    fireEvent.click(screen.getByText('Toggle Item 2'));
    fireEvent.click(screen.getByText('Complete Selected Checkout'));

    await waitFor(() => {
      expect(screen.getByTestId('total-rows').textContent).toBe('1');
      expect(screen.getByTestId('remaining-names').textContent).toBe('Sony WH-1000XM5');
    });
  });

  it('renders and creates seller promotions on SellerDiscountsPage', async () => {
    sellerService.getDiscounts.mockResolvedValueOnce([
      {
        id: 11,
        name: 'Monsoon Flash Sale',
        productId: 5,
        productName: 'Nothing Phone (2a)',
        discountType: 'PERCENTAGE',
        discountValue: 15,
        status: 'ACTIVE',
        startDate: '2026-01-01T00:00:00',
        endDate: '2027-01-01T00:00:00',
      },
    ]);
    sellerService.getProducts.mockResolvedValueOnce([
      { id: 5, name: 'Nothing Phone (2a)', price: 23999 },
    ]);
    sellerService.createDiscount.mockResolvedValueOnce([{ id: 12 }]);
    sellerService.getDiscounts.mockResolvedValueOnce([]);
    sellerService.getProducts.mockResolvedValueOnce([]);

    render(
      <MemoryRouter>
        <SellerDiscountsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Monsoon Flash Sale')).toBeTruthy();
    });

    fireEvent.click(screen.getByText('Create Promotion'));
    fireEvent.change(screen.getByPlaceholderText(/Weekend Tech Deal/i), {
      target: { value: 'Weekend Deal' },
    });
    fireEvent.click(screen.getByLabelText(/Nothing Phone \(2a\)/i));
    fireEvent.click(screen.getByText('Publish Promotion'));

    await waitFor(() => {
      expect(sellerService.createDiscount).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Weekend Deal',
          discountType: 'PERCENTAGE',
          productIds: [5],
        })
      );
    });
  });

  it('renders and creates platform coupons on AdminCouponsPage', async () => {
    adminService.getCoupons.mockResolvedValueOnce([
      {
        id: 1,
        code: 'EDKART10',
        description: '10% welcome discount',
        discountType: 'PERCENTAGE',
        discountValue: 10,
        minOrderAmount: 0,
        usedCount: 3,
        active: true,
      },
    ]);
    adminService.createCoupon.mockResolvedValueOnce({ id: 2, code: 'FESTIVE500' });
    adminService.getCoupons.mockResolvedValueOnce([]);

    render(
      <MemoryRouter>
        <AdminCouponsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('EDKART10')).toBeTruthy();
    });

    fireEvent.click(screen.getByText('Create Coupon'));
    fireEvent.change(screen.getByPlaceholderText(/FESTIVE15/i), {
      target: { value: 'festive500' },
    });
    fireEvent.click(screen.getByText('Create'));

    await waitFor(() => {
      expect(adminService.createCoupon).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'FESTIVE500',
        })
      );
    });
  });

  it('live-syncs cart from AI assistant and redirects to payment page (/checkout) with selected item', async () => {
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
    localStorage.setItem('edkart_auth_token', 'jwt-user-live');
    localStorage.setItem(
      'edkart_user',
      JSON.stringify({ id: 303, email: 'live@example.com', role: 'USER', fullName: 'Live Buyer' })
    );

    const updatedCart = {
      items: [
        { id: 91, productId: 9, name: 'Sony WH-1000XM5', price: 25491.5, quantity: 1, selected: true, stock: 12 },
      ],
      totalItems: 1,
      subtotal: 25491.5,
    };

    apiClient.get.mockImplementation((url) => {
      if (url === '/cart') {
        return Promise.resolve({ data: { items: [], totalItems: 0, subtotal: 0 } });
      }
      return Promise.resolve({ data: [] });
    });

    aiService.chat
      .mockResolvedValueOnce({
        conversation_id: 'conv_live',
        response: 'Added Sony WH-1000XM5 to your cart.',
        intent: 'CART_ADD',
        tool_executed: 'customer_tools.add_item_to_my_cart',
        data: { cart: updatedCart },
        suggested_queries: ['Proceed to payment'],
      })
      .mockResolvedValueOnce({
        conversation_id: 'conv_live',
        response: 'Redirecting you to payment for Sony WH-1000XM5.',
        intent: 'CHECKOUT_REDIRECT',
        tool_executed: 'customer_tools.select_cart_items',
        data: {
          cart: updatedCart,
          action: 'REDIRECT_CHECKOUT',
          redirect_url: '/checkout',
          selected_items: updatedCart.items,
        },
        suggested_queries: [],
      });

    const onClose = vi.fn();

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/cart']}>
          <AuthProvider>
            <CartProvider>
              <SelectiveCartHarness />
              <Routes>
                <Route path="/cart" element={<span data-testid="route-flag">ON_CART</span>} />
                <Route path="/checkout" element={<span data-testid="route-flag">ON_CHECKOUT</span>} />
              </Routes>
              <AiAssistantDrawer isOpen={true} onClose={onClose} />
            </CartProvider>
          </AuthProvider>
        </MemoryRouter>
      </Provider>
    );

    const input = screen.getByPlaceholderText(/Ask about products, your cart, or track orders/i);
    fireEvent.change(input, { target: { value: 'Add Sony WH-1000XM5 to my cart' } });
    fireEvent.submit(input.closest('form'));

    // Cart updates live without page refresh
    await waitFor(() => {
      expect(screen.getByTestId('total-rows').textContent).toBe('1');
      expect(screen.getByTestId('remaining-names').textContent).toBe('Sony WH-1000XM5');
    });

    fireEvent.change(input, { target: { value: 'Proceed to payment with Sony WH-1000XM5' } });
    fireEvent.submit(input.closest('form'));

    await waitFor(
      () => {
        expect(screen.getByTestId('route-flag').textContent).toBe('ON_CHECKOUT');
      },
      { timeout: 2500 }
    );
    expect(onClose).toHaveBeenCalled();
  });

  it('live-syncs OrdersPage without manual refresh when cancellation/order event is emitted', async () => {
    localStorage.setItem('edkart_auth_token', 'jwt-user-orders');
    localStorage.setItem(
      'edkart_user',
      JSON.stringify({ id: 404, email: 'orders@example.com', role: 'USER', fullName: 'Order Buyer' })
    );

    let callCount = 0;
    apiClient.get.mockImplementation((url) => {
      if (url === '/orders/my-orders') {
        callCount += 1;
        return Promise.resolve({
          data: [
            {
              orderNo: 'EDK-SYNC1',
              status: callCount > 1 ? 'CANCEL_REQUESTED' : 'PROCESSING',
              paymentStatus: 'PAID',
              paymentMethod: 'Razorpay Online',
              totalAmount: 51291,
              createdAt: '2026-12-17T10:00:00',
              orderItem: [
                {
                  id: 1,
                  name: 'Lenovo ThinkPad E14',
                  quantity: 1,
                  price: 51291,
                  fulfillmentStatus: callCount > 1 ? 'CANCEL_REQUESTED' : 'PROCESSING',
                },
              ],
            },
          ],
        });
      }
      if (url === '/after-sales/cases/my') {
        return Promise.resolve({
          data: callCount > 1
            ? [{ id: 88, caseNumber: 'AS-88', orderNo: 'EDK-SYNC1', caseType: 'CANCELLATION', status: 'REQUESTED', items: [] }]
            : [],
        });
      }
      if (url === '/cart') {
        return Promise.resolve({ data: { items: [], totalItems: 0, subtotal: 0 } });
      }
      return Promise.resolve({ data: [] });
    });

    render(
      <Provider store={store}>
        <ReduxSessionReset />
        <MemoryRouter initialEntries={['/orders']}>
          <AuthProvider>
            <CartProvider>
              <OrdersPage />
            </CartProvider>
          </AuthProvider>
        </MemoryRouter>
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByText('EDK-SYNC1')).toBeTruthy();
    });
    expect(screen.queryByText('REQUESTED')).toBeNull();

    // Simulate cancellation performed via AI Assistant or Seller in another tab
    emitLiveSync([SYNC_TOPICS.ORDERS]);

    await waitFor(() => {
      expect(screen.getByText('REQUESTED')).toBeTruthy();
      expect(callCount).toBeGreaterThan(1);
    });
  });
});

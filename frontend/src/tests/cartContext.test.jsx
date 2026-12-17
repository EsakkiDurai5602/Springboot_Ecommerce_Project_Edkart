import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import apiClient from '../services/apiClient';
import { AuthProvider } from '../context/AuthContext';
import { CartProvider, useCart } from '../context/CartContext';
import { edkartApi } from '../store/edkartApi';
import { store } from '../store/store';

vi.mock('../services/apiClient', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const CartSummary = () => {
  const { cartItems, totalItems, addToCart, updateQuantity, removeFromCart, clearCart } = useCart();
  return (
    <div>
      <span data-testid="cart-count">{totalItems}</span>
      <span data-testid="cart-names">{cartItems.map((item) => item.name).join(', ')}</span>
      <button onClick={() => addToCart({ id: 9, name: 'Sony PlayStation 5 Slim 1TB', price: 54990 }, 1)}>
        Add PS5
      </button>
      <button onClick={() => updateQuantity(9, (cartItems[0]?.quantity || 0) + 1)}>
        Increase PS5
      </button>
      <button onClick={() => removeFromCart(9)}>Remove PS5</button>
      <button onClick={clearCart}>Clear cart</button>
    </div>
  );
};

const renderCart = () => render(
  <Provider store={store}>
    <AuthProvider>
      <CartProvider>
        <CartSummary />
      </CartProvider>
    </AuthProvider>
  </Provider>
);

describe('Authenticated cart synchronization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    store.dispatch(edkartApi.util.resetApiState());
    localStorage.setItem('edkart_auth_token', 'jwt-user-1');
    localStorage.setItem(
      'edkart_user',
      JSON.stringify({ id: 101, email: 'user1@example.com', role: 'USER' })
    );
  });

  it('migrates saved local products into the backend cart', async () => {
    localStorage.setItem(
      'edkart_cart_user_101',
      JSON.stringify([
        {
          productId: 3,
          name: 'Google Pixel 9 Pro 5G',
          price: 109999,
          quantity: 1,
          category: 'Smartphones',
        },
      ])
    );
    apiClient.get
      .mockResolvedValueOnce({ data: { items: [], totalItems: 0, subtotal: 0 } })
      .mockResolvedValueOnce({
        data: {
          items: [
            {
              id: 51,
              productId: 3,
              name: 'Google Pixel 9 Pro 5G',
              price: 109999,
              quantity: 1,
              stock: 50,
              seller: 'Google Authorized Store',
            },
          ],
          totalItems: 1,
          subtotal: 109999,
        },
      });
    apiClient.post.mockResolvedValue({
      data: {
        items: [
          {
            id: 51,
            productId: 3,
            name: 'Google Pixel 9 Pro 5G',
            price: 109999,
            quantity: 1,
            stock: 50,
            seller: 'Google Authorized Store',
          },
        ],
        totalItems: 1,
        subtotal: 109999,
      },
    });

    renderCart();

    await waitFor(() => {
      expect(screen.getByTestId('cart-count')).toHaveTextContent('1');
      expect(apiClient.post).toHaveBeenCalledWith('/cart/items', { productId: 3, quantity: 1 });
    });
    await waitFor(() => expect(
      Object.values(store.getState().edkartApi.queries)
        .find((query) => query.endpointName === 'getCustomerCart')?.data?.totalItems
    ).toBe(1));
    expect(screen.getByTestId('cart-names')).toHaveTextContent('Google Pixel 9 Pro 5G');
  });

  it('loads items already stored in the account cart', async () => {
    apiClient.get.mockResolvedValue({
      data: {
        items: [
          {
            id: 52,
            productId: 9,
            name: 'Sony PlayStation 5 Slim 1TB',
            price: 54990,
            quantity: 1,
            stock: 65,
            seller: 'Sony Official Store',
          },
        ],
        totalItems: 1,
        subtotal: 54990,
      },
    });

    renderCart();

    await waitFor(() => {
      expect(screen.getByTestId('cart-names')).toHaveTextContent('Sony PlayStation 5 Slim 1TB');
    });
    expect(screen.getByTestId('cart-count')).toHaveTextContent('1');
    const cartQuery = () => Object.values(store.getState().edkartApi.queries)
      .find((query) => query.endpointName === 'getCustomerCart');
    expect(cartQuery().data.items[0].name).toBe('Sony PlayStation 5 Slim 1TB');

    store.dispatch(edkartApi.util.updateQueryData('getCustomerCart', 101, (draft) => {
      draft.items[0].quantity = 2;
      draft.totalItems = 2;
      draft.subtotal = 109980;
    }));
    await waitFor(() => expect(screen.getByTestId('cart-count')).toHaveTextContent('2'));
  });

  it('persists cart additions, quantity changes, removals, and clearing', async () => {
    const emptyCart = { items: [], totalItems: 0, subtotal: 0 };
    const oneItemCart = {
      items: [{ id: 71, productId: 9, name: 'Sony PlayStation 5 Slim 1TB', price: 54990, quantity: 1 }],
      totalItems: 1,
      subtotal: 54990,
    };
    const twoItemCart = {
      items: [{ ...oneItemCart.items[0], quantity: 2 }],
      totalItems: 2,
      subtotal: 109980,
    };
    apiClient.get.mockResolvedValue({ data: emptyCart });
    apiClient.post.mockResolvedValue({ data: oneItemCart });
    apiClient.put.mockResolvedValue({ data: twoItemCart });
    apiClient.delete.mockImplementation((path) => Promise.resolve({
      data: path === '/cart/items/71' ? emptyCart : undefined,
    }));

    renderCart();
    await waitFor(() => expect(apiClient.get).toHaveBeenCalledWith('/cart'));

    fireEvent.click(screen.getByRole('button', { name: 'Add PS5' }));
    await waitFor(() => expect(screen.getByTestId('cart-count')).toHaveTextContent('1'));
    expect(apiClient.post).toHaveBeenCalledWith('/cart/items', { productId: 9, quantity: 1 });
    await waitFor(() => expect(
      Object.values(store.getState().edkartApi.queries)
        .find((query) => query.endpointName === 'getCustomerCart')?.data?.totalItems
    ).toBe(1));

    fireEvent.click(screen.getByRole('button', { name: 'Increase PS5' }));
    await waitFor(() => expect(screen.getByTestId('cart-count')).toHaveTextContent('2'));
    expect(apiClient.put).toHaveBeenCalledWith('/cart/items/71', { quantity: 2 });
    await waitFor(() => expect(
      Object.values(store.getState().edkartApi.queries)
        .find((query) => query.endpointName === 'getCustomerCart')?.data?.totalItems
    ).toBe(2));

    fireEvent.click(screen.getByRole('button', { name: 'Remove PS5' }));
    await waitFor(() => expect(screen.getByTestId('cart-count')).toHaveTextContent('0'));
    expect(apiClient.delete).toHaveBeenCalledWith('/cart/items/71');
    await waitFor(() => expect(
      Object.values(store.getState().edkartApi.queries)
        .find((query) => query.endpointName === 'getCustomerCart')?.data?.totalItems
    ).toBe(0));

    fireEvent.click(screen.getByRole('button', { name: 'Clear cart' }));
    expect(apiClient.delete).toHaveBeenCalledWith('/cart');
    await waitFor(() => expect(apiClient.get).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(
      Object.values(store.getState().edkartApi.queries)
        .find((query) => query.endpointName === 'getCustomerCart')?.data?.totalItems
    ).toBe(0));
  });
});

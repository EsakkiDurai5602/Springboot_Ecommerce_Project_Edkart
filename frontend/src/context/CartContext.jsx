import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { COUPONS } from '../utils/constants';
import { useAuth } from './AuthContext';
import { cartService } from '../services/cartService';
import { useGetCustomerCartQuery, edkartApi } from '../store/edkartApi';
import { useDispatch } from 'react-redux';

const CartContext = createContext(null);

const mergeServerCart = (serverCart, currentItems) => {
  const currentByProductId = new Map(currentItems.map((item) => [String(item.productId), item]));
  return (serverCart.items || []).map((item) => {
    const current = currentByProductId.get(String(item.productId)) || {};
    return {
      ...current,
      productId: item.productId,
      name: item.name,
      category: item.category || current.category,
      description: item.description || current.description,
      price: item.price,
      quantity: item.quantity,
      imageUrl: item.imageUrl || current.imageUrl,
      stock: item.stock,
      seller: item.seller || current.seller,
      cartItemId: item.id,
    };
  });
};

const syncCartToBackend = async (localItems, initialServerCart) => {
  let serverCart = initialServerCart;
  const serverItems = serverCart.items || [];

  for (const localItem of localItems) {
    const serverItem = serverItems.find(
      (item) => String(item.productId) === String(localItem.productId)
    );
    if (!serverItem) {
      await cartService.addItem(localItem.productId, localItem.quantity);
    } else if (localItem.quantity > serverItem.quantity) {
      await cartService.updateItem(serverItem.id, localItem.quantity);
    }
  }

  if (localItems.length > 0) {
    serverCart = await cartService.getCart();
  }
  return serverCart;
};

const getActiveCartKey = () => {
  try {
    const token = localStorage.getItem('edkart_auth_token');
    const rawUser = localStorage.getItem('edkart_user');
    if (!token || !rawUser) return null;
    const parsed = JSON.parse(rawUser);
    const identity = parsed?.id ?? parsed?.email;
    return identity ? `edkart_cart_user_${identity}` : null;
  } catch (e) {
    return null;
  }
};

const readCartForActiveUser = () => {
  try {
    const key = getActiveCartKey();
    if (!key) {
      localStorage.removeItem('edkart_cart');
      return [];
    }
    const saved = localStorage.getItem(key);
    if (saved) {
      localStorage.removeItem('edkart_cart');
      return JSON.parse(saved);
    }

    const legacyCart = localStorage.getItem('edkart_cart');
    if (!legacyCart) return [];
    localStorage.setItem(key, legacyCart);
    localStorage.removeItem('edkart_cart');
    return JSON.parse(legacyCart);
  } catch (e) {
    return [];
  }
};

export const CartProvider = ({ children }) => {
  const { isAuthenticated, user, loading: authLoading } = useAuth();
  const isCustomerCartEligible = !authLoading && isAuthenticated && !!user?.id && (user?.role === 'USER' || user?.role === 'ADMIN');
  const dispatch = useDispatch();
  const cartQuery = useGetCustomerCartQuery(user?.id, {
    skip: !isCustomerCartEligible,
  });
  const [cartItems, setCartItems] = useState(() => readCartForActiveUser());
  const [cartError, setCartError] = useState(null);
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);
  const syncPromiseRef = useRef(null);
  const syncedUserRef = useRef(null);

  const showCartError = useCallback((error) => {
    const status = error?.status || error?.response?.status;
    if (status === 401 || status === 403) {
      syncedUserRef.current = user?.id || 'blocked';
      setCartError(status === 401
        ? 'Your session has expired. Please sign in again.'
        : 'Shopping cart sync is available for customer accounts only.');
      return;
    }
    console.error('Cart synchronization failed', error);
    setCartError(error?.data?.message || error?.message || 'Your cart could not be synchronized with your account. Please try again.');
  }, [user?.id]);
  const cacheServerCart = useCallback((serverCart) => {
    if (user?.id && serverCart) {
      dispatch(edkartApi.util.upsertQueryData('getCustomerCart', user.id, serverCart));
    }
  }, [dispatch, user?.id]);

  useEffect(() => {
    if (!isCustomerCartEligible) {
      syncedUserRef.current = null;
      if (!authLoading && isAuthenticated && user?.role === 'SELLER') {
        setCartItems([]);
        setCartError(null);
      }
      return undefined;
    }
    if (!cartQuery.data || syncedUserRef.current === user.id) return undefined;

    let active = true;
    const existingSync = syncPromiseRef.current;
    const syncPromise = existingSync?.userId === user.id
      ? existingSync.promise
      : syncCartToBackend(readCartForActiveUser(), cartQuery.data);

    if (existingSync?.userId !== user.id) {
      syncPromiseRef.current = { userId: user.id, promise: syncPromise };
    }

    syncPromise
      .then((serverCart) => {
        if (active) {
          setCartItems((current) => mergeServerCart(serverCart, current));
          cacheServerCart(serverCart);
          setCartError(null);
          syncedUserRef.current = user.id;
        }
      })
      .catch((error) => {
        if (active) showCartError(error);
      })
      .finally(() => {
        if (syncPromiseRef.current?.promise === syncPromise) {
          syncPromiseRef.current = null;
        }
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated, user?.id, cartQuery.data, cacheServerCart, showCartError]);

  useEffect(() => {
    if (!isCustomerCartEligible || !cartQuery.data || syncedUserRef.current !== user.id) return;
    setCartItems((current) => mergeServerCart(cartQuery.data, current));
  }, [isCustomerCartEligible, user?.id, cartQuery.data]);

  useEffect(() => {
    if (isCustomerCartEligible && cartQuery.error) showCartError(cartQuery.error);
  }, [isCustomerCartEligible, cartQuery.error, showCartError]);

  useEffect(() => {
    const key = getActiveCartKey();
    if (key) {
      localStorage.setItem(key, JSON.stringify(cartItems));
    } else {
      localStorage.removeItem('edkart_cart');
    }
  }, [cartItems]);

  useEffect(() => {
    const handleLoginSync = () => {
      syncedUserRef.current = null;
      setCartItems(readCartForActiveUser());
      setAppliedCoupon(null);
      setCartError(null);
    };
    const handleLogoutReset = () => {
      syncedUserRef.current = null;
      const key = getActiveCartKey();
      if (key) localStorage.removeItem(key);
      localStorage.removeItem('edkart_cart');
      setCartItems([]);
      setAppliedCoupon(null);
      setIsCartDrawerOpen(false);
      setCartError(null);
    };
    window.addEventListener('edkart:login', handleLoginSync);
    window.addEventListener('edkart:logout', handleLogoutReset);
    return () => {
      window.removeEventListener('edkart:login', handleLoginSync);
      window.removeEventListener('edkart:logout', handleLogoutReset);
    };
  }, []);

  const addToCart = useCallback((product, quantity = 1) => {
    setCartItems((prev) => {
      const existing = prev.find((item) => String(item.productId) === String(product.id));
      if (existing) {
        return prev.map((item) =>
          String(item.productId) === String(product.id)
            ? { ...item, quantity: item.quantity + quantity }
            : item
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          price: product.price,
          originalPrice: product.originalPrice || product.price * 1.15,
          imageUrl: product.images?.[0]?.url || 'https://images.unsplash.com/photo-1526738549149-8e07eca6c147?w=800&auto=format&fit=crop&q=80',
          category: product.category,
          stock: product.stock,
          seller: product.seller,
          quantity: quantity,
        },
      ];
    });
    setCartError(null);
    if (isCustomerCartEligible) {
      cartService.addItem(product.id, quantity)
        .then((serverCart) => {
          cacheServerCart(serverCart);
          setCartItems((current) => mergeServerCart(serverCart, current));
        })
        .catch(showCartError);
    }
  }, [isCustomerCartEligible, cacheServerCart, showCartError]);

  const updateQuantity = useCallback((productId, quantity) => {
    const item = cartItems.find((cartItem) => String(cartItem.productId) === String(productId));
    setCartError(null);
    if (quantity <= 0) {
      setCartItems((prev) => prev.filter((cartItem) => String(cartItem.productId) !== String(productId)));
      if (isCustomerCartEligible && item?.cartItemId) {
        cartService.removeItem(item.cartItemId)
          .then((serverCart) => {
            cacheServerCart(serverCart);
            setCartItems((current) => mergeServerCart(serverCart, current));
          })
          .catch(showCartError);
      }
      return;
    }
    setCartItems((prev) =>
      prev.map((item) =>
        String(item.productId) === String(productId) ? { ...item, quantity } : item
      )
    );
    if (isCustomerCartEligible && item?.cartItemId) {
      cartService.updateItem(item.cartItemId, quantity)
        .then((serverCart) => {
          cacheServerCart(serverCart);
          setCartItems((current) => mergeServerCart(serverCart, current));
        })
        .catch(showCartError);
    }
  }, [cartItems, isCustomerCartEligible, cacheServerCart, showCartError]);

  const removeFromCart = useCallback((productId) => {
    const item = cartItems.find((cartItem) => String(cartItem.productId) === String(productId));
    setCartError(null);
    setCartItems((prev) => prev.filter((cartItem) => String(cartItem.productId) !== String(productId)));
    if (isCustomerCartEligible && item?.cartItemId) {
      cartService.removeItem(item.cartItemId)
        .then((serverCart) => {
          cacheServerCart(serverCart);
          setCartItems((current) => mergeServerCart(serverCart, current));
        })
        .catch(showCartError);
    }
  }, [cartItems, isCustomerCartEligible, cacheServerCart, showCartError]);

  const clearCart = useCallback(() => {
    setCartItems([]);
    setAppliedCoupon(null);
    setCartError(null);
    if (isCustomerCartEligible) {
      cartService.clearCart()
        .then(() => cartService.getCart())
        .then((serverCart) => cacheServerCart(serverCart))
        .catch(showCartError);
    }
  }, [isCustomerCartEligible, cacheServerCart, showCartError]);

  const applyCoupon = useCallback((code) => {
    const upper = code.trim().toUpperCase();
    if (COUPONS[upper]) {
      setAppliedCoupon(COUPONS[upper]);
      return { success: true, message: `${COUPONS[upper].discountPercent}% discount applied!` };
    }
    return { success: false, message: 'Invalid coupon code.' };
  }, []);

  const removeCoupon = useCallback(() => {
    setAppliedCoupon(null);
  }, []);

  const totalItems = cartItems.reduce((acc, item) => acc + item.quantity, 0);
  const subtotal = cartItems.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const discountAmount = appliedCoupon ? (subtotal * appliedCoupon.discountPercent) / 100 : 0;
  const shippingFee = subtotal > 1000 || subtotal === 0 ? 0 : 99.0;
  const totalAmount = Math.max(0, subtotal - discountAmount + shippingFee);

  const value = {
    cartItems,
    cartError,
    clearCartError: () => setCartError(null),
    addToCart,
    updateQuantity,
    removeFromCart,
    clearCart,
    totalItems,
    subtotal,
    discountAmount,
    shippingFee,
    totalAmount,
    appliedCoupon,
    applyCoupon,
    removeCoupon,
    isCartDrawerOpen,
    setIsCartDrawerOpen,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used within CartProvider');
  return context;
};

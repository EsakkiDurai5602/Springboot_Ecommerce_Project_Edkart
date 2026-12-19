import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { COUPONS } from '../utils/constants';
import { getProductImageUrl } from '../utils/formatters';
import { useAuth } from './AuthContext';
import { cartService } from '../services/cartService';
import apiClient from '../services/apiClient';
import { useGetCustomerCartQuery, edkartApi } from '../store/edkartApi';
import { useDispatch } from 'react-redux';
import { subscribeLiveSync, SYNC_TOPICS } from '../utils/liveSync';

const CartContext = createContext(null);

const CART_SYNC_CHANNEL = 'edkart_cart_sync';

const mergeServerCart = (serverCart, currentItems) => {
  if (!serverCart || !Array.isArray(serverCart.items)) {
    return currentItems;
  }
  const currentByProductId = new Map(currentItems.map((item) => [String(item.productId), item]));
  return serverCart.items.map((item) => {
    const current = currentByProductId.get(String(item.productId)) || {};
    return {
      ...current,
      productId: item.productId,
      name: item.name,
      category: item.category || current.category,
      description: item.description || current.description,
      price: item.price,
      originalPrice: item.originalPrice ?? current.originalPrice ?? item.price,
      discountPercent: item.discountPercent ?? current.discountPercent ?? 0,
      quantity: item.quantity,
      selected: item.selected !== undefined ? Boolean(item.selected) : (current.selected !== false),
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
  } catch {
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
      return JSON.parse(saved).map((it) => ({ ...it, selected: it.selected !== false }));
    }

    const legacyCart = localStorage.getItem('edkart_cart');
    if (!legacyCart) return [];
    localStorage.setItem(key, legacyCart);
    localStorage.removeItem('edkart_cart');
    return JSON.parse(legacyCart).map((it) => ({ ...it, selected: it.selected !== false }));
  } catch {
    return [];
  }
};

export const CartProvider = ({ children }) => {
  const { isAuthenticated, user, loading: authLoading } = useAuth();
  const isCartSyncEligible = !authLoading && isAuthenticated && !!user?.id && user?.role === 'USER';
  const dispatch = useDispatch();
  const cartQuery = useGetCustomerCartQuery(user?.id, {
    skip: !isCartSyncEligible,
  });
  const [cartItems, setCartItems] = useState(() => readCartForActiveUser());
  const [cartError, setCartError] = useState(null);
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);
  const syncPromiseRef = useRef(null);
  const syncedUserRef = useRef(null);
  const pendingAddRef = useRef(new Map());

  const showCartError = useCallback((error) => {
    const status = error?.status || error?.response?.status;
    if (status === 401 || status === 403) {
      syncedUserRef.current = user?.id || 'blocked';
      setCartError(
        status === 401
          ? 'Your session has expired. Please sign in again.'
          : 'You do not have permission to modify this cart.'
      );
      return;
    }
    setCartError(error?.data?.message || error?.message || 'Your cart could not be synchronized with your account.');
  }, [user?.id]);

  const cacheServerCart = useCallback((serverCart) => {
    if (user?.id && serverCart && Array.isArray(serverCart.items)) {
      dispatch(edkartApi.util.upsertQueryData('getCustomerCart', user.id, serverCart));
    }
  }, [dispatch, user?.id]);

  const notifyCartSync = useCallback((serverCart) => {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(CART_SYNC_CHANNEL);
        ch.postMessage({
          type: 'CART_UPDATED',
          userId: user?.id || null,
          serverCart: serverCart && Array.isArray(serverCart.items) ? serverCart : null,
          timestamp: Date.now(),
        });
        ch.close();
      }
      window.dispatchEvent(new CustomEvent('edkart:cart-updated', { detail: { userId: user?.id || null } }));
    } catch {
      // Ignore BroadcastChannel unavailability in restricted environments
    }
  }, [user?.id]);

  const syncServerCart = useCallback((serverCart) => {
    if (!serverCart || !Array.isArray(serverCart.items)) return;
    if (user?.id) {
      syncedUserRef.current = user.id;
    }
    cacheServerCart(serverCart);
    setCartItems((current) => mergeServerCart(serverCart, current));
    setCartError(null);
    notifyCartSync(serverCart);
  }, [user?.id, cacheServerCart, notifyCartSync]);

  const refreshCart = useCallback(async () => {
    if (!isCartSyncEligible) return null;
    try {
      const serverCart = await cartService.getCart();
      if (serverCart && Array.isArray(serverCart.items)) {
        cacheServerCart(serverCart);
        setCartItems((current) => mergeServerCart(serverCart, current));
        setCartError(null);
        return serverCart;
      }
    } catch {
      // Silent background sync fallback
    }
    return null;
  }, [isCartSyncEligible, cacheServerCart]);

  useEffect(() => {
    if (!isCartSyncEligible) {
      syncedUserRef.current = null;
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
  }, [isCartSyncEligible, authLoading, isAuthenticated, user?.id, cartQuery.data, cacheServerCart, showCartError]);

  useEffect(() => {
    if (!isCartSyncEligible || !cartQuery.data || syncedUserRef.current !== user.id) return;
    setCartItems((current) => mergeServerCart(cartQuery.data, current));
  }, [isCartSyncEligible, user?.id, cartQuery.data]);

  useEffect(() => {
    if (isCartSyncEligible && cartQuery.error) showCartError(cartQuery.error);
  }, [isCartSyncEligible, cartQuery.error, showCartError]);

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

  // Cross-tab & window-focus live cart synchronization
  useEffect(() => {
    if (!isCartSyncEligible) return undefined;

    let channel = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(CART_SYNC_CHANNEL);
        channel.onmessage = (event) => {
          const msg = event?.data;
          if (!msg || msg.type !== 'CART_UPDATED') return;
          if (msg.userId && user?.id && String(msg.userId) !== String(user.id)) return;
          if (msg.serverCart && Array.isArray(msg.serverCart.items)) {
            cacheServerCart(msg.serverCart);
            setCartItems((current) => mergeServerCart(msg.serverCart, current));
          } else {
            refreshCart();
          }
        };
      } catch {
        channel = null;
      }
    }

    const handleStorage = (e) => {
      const key = getActiveCartKey();
      if (key && e.key === key && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) {
            setCartItems(parsed.map((it) => ({ ...it, selected: it.selected !== false })));
          }
        } catch {
          // Ignore invalid JSON
        }
      }
    };

    const handleFocus = () => {
      refreshCart();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshCart();
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    const unsubLiveSync = subscribeLiveSync([SYNC_TOPICS.CART], () => {
      refreshCart();
    });

    return () => {
      unsubLiveSync();
      if (channel) channel.close();
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isCartSyncEligible, user?.id, cacheServerCart, refreshCart]);

  const addToCart = useCallback((product, quantity = 1) => {
    setCartItems((prev) => {
      const existing = prev.find((item) => String(item.productId) === String(product.id));
      if (existing) {
        return prev.map((item) =>
          String(item.productId) === String(product.id)
            ? { ...item, quantity: item.quantity + quantity, selected: true }
            : item
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          price: product.price,
          originalPrice: product.originalPrice || product.price,
          discountPercent: product.discountPercent || 0,
          imageUrl: getProductImageUrl(product, 0),
          category: product.category,
          stock: product.stock,
          seller: product.seller,
          quantity,
          selected: true,
        },
      ];
    });
    setCartError(null);

    if (isCartSyncEligible) {
      const req = cartService.addItem(product.id, quantity)
        .then((serverCart) => {
          cacheServerCart(serverCart);
          setCartItems((current) => mergeServerCart(serverCart, current));
          notifyCartSync(serverCart);
          return serverCart;
        })
        .catch((err) => {
          showCartError(err);
          return null;
        });
      pendingAddRef.current.set(String(product.id), req);
    }
  }, [isCartSyncEligible, cacheServerCart, showCartError, notifyCartSync]);

  const resolveCartItemId = useCallback(async (productId, currentCartItemId) => {
    if (currentCartItemId) return currentCartItemId;
    const pending = pendingAddRef.current.get(String(productId));
    if (pending) {
      const serverCart = await pending;
      const matched = serverCart?.items?.find((i) => String(i.productId) === String(productId));
      if (matched?.id) return matched.id;
    }
    const freshCart = await cartService.getCart();
    const matched = freshCart?.items?.find((i) => String(i.productId) === String(productId));
    return matched?.id || null;
  }, []);

  const updateQuantity = useCallback((productId, quantity) => {
    const item = cartItems.find((cartItem) => String(cartItem.productId) === String(productId));
    setCartError(null);
    if (quantity <= 0) {
      setCartItems((prev) => prev.filter((cartItem) => String(cartItem.productId) !== String(productId)));
      if (isCartSyncEligible) {
        resolveCartItemId(productId, item?.cartItemId)
          .then((resolvedId) => (resolvedId ? cartService.removeItem(resolvedId) : null))
          .then((serverCart) => {
            if (serverCart) {
              cacheServerCart(serverCart);
              setCartItems((current) => mergeServerCart(serverCart, current));
            }
          })
          .catch(showCartError);
      }
      return;
    }

    setCartItems((prev) =>
      prev.map((cartItem) =>
        String(cartItem.productId) === String(productId) ? { ...cartItem, quantity } : cartItem
      )
    );
    if (isCartSyncEligible) {
      resolveCartItemId(productId, item?.cartItemId)
        .then((resolvedId) => (resolvedId ? cartService.updateItem(resolvedId, quantity) : null))
        .then((serverCart) => {
          if (serverCart) {
            cacheServerCart(serverCart);
            setCartItems((current) => mergeServerCart(serverCart, current));
          }
        })
        .catch(showCartError);
    }
  }, [cartItems, isCartSyncEligible, resolveCartItemId, cacheServerCart, showCartError]);

  const toggleItemSelection = useCallback((productId, nextSelected = null) => {
    const item = cartItems.find((cartItem) => String(cartItem.productId) === String(productId));
    if (!item) return;
    const selected = nextSelected !== null ? Boolean(nextSelected) : item.selected === false;
    setCartError(null);
    setCartItems((prev) =>
      prev.map((cartItem) =>
        String(cartItem.productId) === String(productId) ? { ...cartItem, selected } : cartItem
      )
    );
    if (isCartSyncEligible) {
      resolveCartItemId(productId, item?.cartItemId)
        .then((resolvedId) => (resolvedId ? cartService.toggleSelection(resolvedId, selected) : null))
        .then((serverCart) => {
          if (serverCart) {
            cacheServerCart(serverCart);
            setCartItems((current) => mergeServerCart(serverCart, current));
          }
        })
        .catch(showCartError);
    }
  }, [cartItems, isCartSyncEligible, resolveCartItemId, cacheServerCart, showCartError]);

  const selectAllItems = useCallback((selected) => {
    const next = Boolean(selected);
    setCartError(null);
    setCartItems((prev) => prev.map((item) => ({ ...item, selected: next })));
    if (isCartSyncEligible) {
      cartService.selectAll(next)
        .then((serverCart) => {
          cacheServerCart(serverCart);
          setCartItems((current) => mergeServerCart(serverCart, current));
        })
        .catch(showCartError);
    }
  }, [isCartSyncEligible, cacheServerCart, showCartError]);

  const removeFromCart = useCallback((productId) => {
    const item = cartItems.find((cartItem) => String(cartItem.productId) === String(productId));
    setCartError(null);
    setCartItems((prev) => prev.filter((cartItem) => String(cartItem.productId) !== String(productId)));
    if (isCartSyncEligible) {
      resolveCartItemId(productId, item?.cartItemId)
        .then((resolvedId) => (resolvedId ? cartService.removeItem(resolvedId) : null))
        .then((serverCart) => {
          if (serverCart) {
            cacheServerCart(serverCart);
            setCartItems((current) => mergeServerCart(serverCart, current));
          }
        })
        .catch(showCartError);
    }
  }, [cartItems, isCartSyncEligible, resolveCartItemId, cacheServerCart, showCartError]);

  const removePurchasedItems = useCallback((purchasedProductIds) => {
    const idSet = new Set((purchasedProductIds || []).map((id) => String(id)));
    setCartItems((prev) => prev.filter((item) => !idSet.has(String(item.productId))));
    setAppliedCoupon(null);
    setCartError(null);
    if (isCartSyncEligible) {
      cartService.getCart()
        .then((serverCart) => {
          cacheServerCart(serverCart);
          setCartItems((current) => mergeServerCart(serverCart, current));
        })
        .catch(() => {});
    }
  }, [isCartSyncEligible, cacheServerCart]);

  const clearCart = useCallback(() => {
    setCartItems([]);
    setAppliedCoupon(null);
    setCartError(null);
    if (isCartSyncEligible) {
      cartService.clearCart()
        .then(() => cartService.getCart())
        .then((serverCart) => cacheServerCart(serverCart))
        .catch(showCartError);
    }
  }, [isCartSyncEligible, cacheServerCart, showCartError]);

  const round2 = (n) => Math.round(n * 100) / 100;
  const selectedItems = cartItems.filter((item) => item.selected !== false);
  const allSelected = cartItems.length > 0 && selectedItems.length === cartItems.length;
  const totalItems = cartItems.reduce((acc, item) => acc + item.quantity, 0);
  const selectedItemCount = selectedItems.reduce((acc, item) => acc + item.quantity, 0);

  const subtotal = round2(selectedItems.reduce((acc, item) => acc + item.price * item.quantity, 0));
  const selectedProductSavings = round2(
    selectedItems.reduce((acc, item) => {
      const orig = item.originalPrice && item.originalPrice > item.price ? item.originalPrice : item.price;
      return acc + (orig - item.price) * item.quantity;
    }, 0)
  );
  const tax = round2(subtotal * 0.05);
  const computeCouponDiscount = (coupon, baseSubtotal) => {
    if (!coupon || baseSubtotal <= 0) return 0;
    if (coupon.discountType === 'FIXED') {
      return round2(Math.min(baseSubtotal, Number(coupon.discountValue || 0)));
    }
    const pct = Number(coupon.discountPercent ?? coupon.discountValue ?? 0);
    return round2((baseSubtotal * pct) / 100);
  };
  const discountAmount = computeCouponDiscount(appliedCoupon, subtotal);
  const shippingFee = subtotal > 1000 || subtotal === 0 ? 0 : 99.0;
  const totalAmount = round2(Math.max(0, subtotal + tax + shippingFee - discountAmount));

  const applyCoupon = useCallback((code) => {
    const upper = (code || '').trim().toUpperCase();
    if (!upper) {
      return { success: false, message: 'Enter a promo code.' };
    }
    if (COUPONS[upper]) {
      setAppliedCoupon(COUPONS[upper]);
      return { success: true, message: `${COUPONS[upper].discountPercent}% discount applied!` };
    }
    // Attempt backend coupon validation asynchronously for custom admin coupons
    apiClient.post('/coupons/validate', { code: upper, subtotal })
      .then((res) => {
        if (res.data?.valid) {
          setAppliedCoupon({
            code: res.data.code,
            discountType: res.data.discountType,
            discountValue: res.data.discountValue,
            discountPercent: res.data.discountType === 'PERCENTAGE' ? res.data.discountValue : null,
            description: res.data.description,
          });
        }
      })
      .catch(() => {});
    return { success: false, message: 'Invalid coupon code. Try EDKART10 or SUPER20.' };
  }, [subtotal]);

  const validateAndApplyCouponAsync = useCallback(async (code, subtotalOverride = null) => {
    const upper = (code || '').trim().toUpperCase();
    if (!upper) return { success: false, message: 'Enter a promo code.' };
    const effectiveSubtotal =
      subtotalOverride !== null && subtotalOverride !== undefined ? Number(subtotalOverride) : subtotal;
    try {
      const res = await apiClient.post('/coupons/validate', { code: upper, subtotal: effectiveSubtotal });
      if (res.data?.valid) {
        const couponObj = {
          code: res.data.code,
          discountType: res.data.discountType,
          discountValue: res.data.discountValue,
          discountPercent: res.data.discountType === 'PERCENTAGE' ? res.data.discountValue : null,
          description: res.data.description,
        };
        setAppliedCoupon(couponObj);
        return {
          success: true,
          message: res.data.discountType === 'FIXED'
            ? `Coupon ${res.data.code} applied (₹${res.data.discountValue} off)!`
            : `${res.data.discountValue}% discount applied!`,
        };
      }
    } catch (err) {
      if (err?.status === 400 || err?.response?.status === 400) {
        return { success: false, message: err?.message || err?.response?.data?.message || 'Invalid coupon code.' };
      }
    }
    return applyCoupon(upper);
  }, [subtotal, applyCoupon]);

  const removeCoupon = useCallback(() => {
    setAppliedCoupon(null);
  }, []);

  const value = {
    cartItems,
    selectedItems,
    allSelected,
    cartError,
    clearCartError: () => setCartError(null),
    addToCart,
    updateQuantity,
    toggleItemSelection,
    selectAllItems,
    removeFromCart,
    removePurchasedItems,
    clearCart,
    syncServerCart,
    refreshCart,
    totalItems,
    selectedItemCount,
    subtotal,
    selectedSubtotal: subtotal,
    selectedProductSavings,
    tax,
    discountAmount,
    shippingFee,
    totalAmount,
    appliedCoupon,
    applyCoupon,
    validateAndApplyCouponAsync,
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

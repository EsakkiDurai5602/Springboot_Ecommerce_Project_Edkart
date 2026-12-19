import { create } from 'zustand';
import { AppNotification, CartResponse, CouponValidationResult, WishlistResponse } from '../types';
import { cartService } from '../services/cartService';
import { wishlistService } from '../services/wishlistService';
import { clearCartSnapshot, getCachedCartSnapshot } from '../database/offlineDb';

interface StoreState {
  cart: CartResponse;
  wishlist: WishlistResponse;
  appliedCoupon: CouponValidationResult | null;
  notifications: AppNotification[];
  setCart: (cart: CartResponse) => void;
  setWishlist: (wishlist: WishlistResponse) => void;
  setAppliedCoupon: (coupon: CouponValidationResult | null) => void;
  addNotification: (n: Omit<AppNotification, 'id' | 'read'>) => void;
  markAllRead: () => void;
  refreshCart: () => Promise<void>;
  refreshWishlist: () => Promise<void>;
  hydrateOfflineCart: () => Promise<void>;
  resetSession: () => Promise<void>;
}

const EMPTY_CART: CartResponse = {
  items: [],
  totalItems: 0,
  subtotal: 0,
  selectedItemCount: 0,
  selectedSubtotal: 0,
};

const EMPTY_WISHLIST: WishlistResponse = {
  items: [],
  totalItems: 0,
};

export const useStore = create<StoreState>((set) => ({
  cart: EMPTY_CART,
  wishlist: EMPTY_WISHLIST,
  appliedCoupon: null,
  notifications: [],

  setCart: (cart) => set({ cart }),
  setWishlist: (wishlist) => set({ wishlist }),
  setAppliedCoupon: (appliedCoupon) => set({ appliedCoupon }),

  addNotification: (n) =>
    set((s) => ({
      notifications: [{ ...n, id: `${Date.now()}_${Math.random()}`, read: false }, ...s.notifications].slice(0, 40),
    })),

  markAllRead: () =>
    set((s) => ({
      notifications: s.notifications.map((it) => ({ ...it, read: true })),
    })),

  refreshCart: async () => {
    try {
      const cart = await cartService.getCart();
      set({ cart });
    } catch {
      // Keep current cart state if offline
    }
  },

  refreshWishlist: async () => {
    try {
      const wishlist = await wishlistService.getWishlist();
      set({ wishlist });
    } catch {
      // Keep current wishlist if offline
    }
  },

  hydrateOfflineCart: async () => {
    const cached = await getCachedCartSnapshot();
    if (cached) {
      set({ cart: cached });
    }
  },

  resetSession: async () => {
    await clearCartSnapshot();
    set({ cart: EMPTY_CART, wishlist: EMPTY_WISHLIST, appliedCoupon: null, notifications: [] });
  },
}));

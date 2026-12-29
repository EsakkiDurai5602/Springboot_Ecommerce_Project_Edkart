import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Heart, ShoppingBag, Copy, Trash2, ArrowRight } from 'lucide-react';
import { wishlistService } from '../../services/ecommerceServices';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { emitLiveSync, subscribeLiveSync, SYNC_TOPICS } from '../../utils/liveSync';
import { formatCurrency, getProductImageUrl, CATEGORY_FALLBACK_IMAGES, getCategorySvgFallback } from '../../utils/formatters';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import { StarRating } from '../../components/ui/StarRating';

export const WishlistPage = () => {
  const { addToast } = useToast();
  const [items, setItems] = useState(() => wishlistService.getItems());
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const { addToCart, syncServerCart, setIsCartDrawerOpen } = useCart();
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const syncLocal = () => setItems(wishlistService.getItems());
    const syncRemote = () => {
      if (isAuthenticated) {
        wishlistService.syncFromServer().then((list) => setItems(list)).catch(() => {});
      } else {
        syncLocal();
      }
    };
    syncRemote();
    const unsubLive = subscribeLiveSync([SYNC_TOPICS.WISHLIST], syncRemote, { syncOnFocus: true });
    window.addEventListener('edkart:wishlist_updated', syncLocal);
    window.addEventListener('edkart:login', syncRemote);
    window.addEventListener('edkart:logout', syncLocal);
    return () => {
      unsubLive();
      window.removeEventListener('edkart:wishlist_updated', syncLocal);
      window.removeEventListener('edkart:login', syncRemote);
      window.removeEventListener('edkart:logout', syncLocal);
    };
  }, [isAuthenticated]);

  const handleMoveToCart = async (product) => {
    if (!isAuthenticated) {
      navigate('/login', {
        state: {
          from: location,
          authNotice: 'Please sign in or create an account to add wishlist items to your cart.',
        },
      });
      return;
    }
    try {
      const res = await wishlistService.moveToCart(product.id, 1);
      if (res?.cart) {
        syncServerCart(res.cart);
      } else {
        addToCart(product, 1);
      }
    } catch {
      addToCart(product, 1);
      wishlistService.removeItem(product.id);
    }
    emitLiveSync([SYNC_TOPICS.CART, SYNC_TOPICS.WISHLIST]);
    setIsCartDrawerOpen(true);
  };

  const handleCopyToCart = async (product) => {
    if (!isAuthenticated) {
      navigate('/login', {
        state: {
          from: location,
          authNotice: 'Please sign in or create an account to copy wishlist items to your cart.',
        },
      });
      return;
    }
    try {
      const res = await wishlistService.copyToCart(product.id, 1);
      if (res?.cart) {
        syncServerCart(res.cart);
      } else {
        addToCart(product, 1);
      }
    } catch {
      addToCart(product, 1);
    }
    emitLiveSync([SYNC_TOPICS.CART, SYNC_TOPICS.WISHLIST]);
    setIsCartDrawerOpen(true);
  };

  if (items.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-500 flex items-center justify-center mx-auto">
          <Heart className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-black text-slate-900 dark:text-white">Your Wishlist is Empty</h1>
        <p className="text-xs sm:text-sm text-slate-500">
          Tap the heart icon on any product in the catalog or product page to save items for later.
        </p>
        <Link to="/shop">
          <Button variant="primary" size="lg" rightIcon={<ArrowRight className="w-4 h-4" />}>
            Explore Electronics Catalog
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Saved Wishlist ({items.length})
          </h1>
          <p className="text-xs text-slate-500 mt-1">Move your shortlisted products directly to cart or purchase anytime</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="destructiveSoft"
            size="sm"
            leftIcon={<Trash2 className="w-3.5 h-3.5" />}
            onClick={() => setConfirmClearOpen(true)}
          >
            Clear Wishlist
          </Button>
          <Link to="/shop">
            <Button variant="secondary" size="sm">Continue Shopping</Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {items.map((product) => (
          <div
            key={product.id}
            className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between shadow-sm hover:shadow-xl transition-all"
          >
            <div>
              <Link to={`/product/${product.id}`} className="relative block h-48 bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <img
                  src={getProductImageUrl(product, 0)}
                  alt={product.name}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = CATEGORY_FALLBACK_IMAGES[product.category] || getCategorySvgFallback(product.category, product.name);
                  }}
                  className="w-full h-full object-cover"
                />
              </Link>
              <div className="p-4 space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-brand-600 dark:text-amber-400">
                  {product.category}
                </span>
                <Link to={`/product/${product.id}`}>
                  <h2 className="font-bold text-sm text-slate-900 dark:text-white line-clamp-2 hover:text-brand-600">
                    {product.name}
                  </h2>
                </Link>
                <div className="flex items-center gap-1.5 text-xs">
                  <StarRating rating={product.rating || 0} size="sm" />
                  <span className="font-bold text-slate-700 dark:text-slate-300">{product.rating || 0}</span>
                </div>
                <p className="text-base font-black text-slate-900 dark:text-white pt-1">
                  {formatCurrency(product.price)}
                </p>
              </div>
            </div>

            <div className="p-4 pt-0 flex gap-2">
              <Button
                variant="primary"
                size="sm"
                fullWidth
                disabled={(product.stock ?? 1) <= 0}
                onClick={() => handleMoveToCart(product)}
                leftIcon={<ShoppingBag className="w-3.5 h-3.5" />}
              >
                {(product.stock ?? 1) <= 0 ? 'Out of Stock' : 'Move to Cart'}
              </Button>
              <button
                type="button"
                aria-label={`Copy ${product.name} to cart`}
                disabled={(product.stock ?? 1) <= 0}
                onClick={() => handleCopyToCart(product)}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-brand-600 hover:border-brand-300 disabled:opacity-40 transition-colors"
                title="Copy to Cart (keep in Wishlist)"
              >
                <Copy className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label={`Remove ${product.name} from wishlist`}
                onClick={() => wishlistService.removeItem(product.id)}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500 hover:border-rose-300 transition-colors"
                title="Remove from Wishlist"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <ConfirmDialog
        isOpen={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        variant="danger"
        title="Clear Wishlist"
        message={`Remove all ${items.length} saved item${items.length === 1 ? '' : 's'} from your wishlist? You can always add them back later.`}
        confirmText="Clear Wishlist"
        isLoading={clearing}
        onConfirm={async () => {
          setClearing(true);
          try {
            await wishlistService.clearWishlist();
            emitLiveSync([SYNC_TOPICS.WISHLIST]);
            addToast('Your wishlist has been cleared.', 'success');
            setConfirmClearOpen(false);
          } catch {
            addToast('Could not clear wishlist. Please try again.', 'error');
          } finally {
            setClearing(false);
          }
        }}
      />
    </div>
  );
};
